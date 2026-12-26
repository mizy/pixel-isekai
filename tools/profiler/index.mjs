import { matchesWorkload } from '../benchmarks/index.mjs';

const metric = value => Number.isFinite(value) && value >= 0 ? value : null;
const count = value => Number.isSafeInteger(value) ? metric(value) : null;
const fields = (source, names, read = count) => names.map(key => read(source?.[key]));
const resource = source => fields(source, ['created', 'destroyed', 'live', 'peak']);

export function profile(report) {
  if (Array.isArray(report.batches)) {
    const rows = report.batches.map((b, i) => [
      i + 1, count(b.frames), metric(b.cpuP95Ms), ...resource(b.buffers), ...resource(b.textures),
      count(b.waveDraws), count(b.sparks),
    ]);
    const aggregate = (index, reduce) => rows.length && rows.every(r => r[index] !== null)
      ? rows.map(r => r[index]).reduce(reduce) : null;
    const max = (a, b) => Math.max(a, b);
    return {
      title: '稳定性', rows, status: report.ok,
      summary: [
        ['总帧数', aggregate(1, (a, b) => a + b)], ['最慢批次 CPU P95 (ms)', aggregate(2, max)],
        ['缓冲峰值', aggregate(6, max)], ['纹理峰值', aggregate(10, max)],
      ],
      headers: ['批次', '帧数', 'CPU P95 (ms)', ...['缓冲', '纹理'].flatMap(name =>
        ['创建', '销毁', '存活', '峰值'].map(action => name + action)), '冲击波绘制', '火花绘制'],
      chart: 2,
    };
  }
  const fixed = matchesWorkload(report);
  if (Array.isArray(report.results)) return {
    title: '碰撞候选', fixed, chart: 2,
    headers: ['弹道', '目标', '接触数', '上传 B', '回读 B', '分配 B', '派发', 'CPU P95 ms', '常驻 P95 ms', '混合 P95 ms'],
    rows: report.results.map(r => [
      ...fields(r, ['count', 'targets', 'contacts', 'bytesUp', 'bytesDown', 'allocatedBytes', 'dispatches']),
      ...fields(r, ['cpuP95ms', 'residentP95ms', 'hybridP95ms'], metric),
    ]),
  };
  if (Array.isArray(report.rows)) return {
    title: '常驻计算', fixed, chart: 7,
    headers: ['负载', '规模', '采样', '初始上传 B', '上传 B/步', '回读 B/步', '校验回读 B', '常驻 B', '派发/步', 'CPU P95 ms', '队列 P95 ms'],
    rows: report.rows.map(r => [
      ['particles', 'timers'].includes(r.kind) ? r.kind : null,
      ...fields(r, ['count', 'samples', 'initialUpload', 'uploadPerStep', 'readbackPerStep',
        'validationReadback', 'residentBytes', 'dispatchesPerStep']),
      ...fields(r, ['cpuP95ms', 'queueP95ms'], metric),
    ]),
  };
  return {
    title: '碰撞预测', fixed, chart: 2,
    headers: ['弹道', '角色', '匹配', '接受'],
    rows: [fields(report, ['shots', 'actors', 'matches', 'accepted'])],
  };
}

function counters(record, keys) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      Object.keys(record).length !== keys.length || !keys.every(key => Object.hasOwn(record, key))) {
    throw Error('帧统计字段无效');
  }
  const values = fields(record, keys);
  if (values.includes(null)) throw Error('帧计数无效');
  return values;
}

export function profileFrame(frame) {
  const { peaks, passes, collision, droppedSteps, forecast, ...stats } = frame;
  const headers = ['Tick', '订阅数', '在途任务', '怪物峰值', '弹道峰值'];
  const values = [...counters(stats, ['tick', 'subscriptions', 'inFlight']),
    ...counters(peaks, ['monsters', 'projectiles'])];
  if (Object.hasOwn(frame, 'droppedSteps')) {
    headers.push('丢弃模拟步');
    values.push(...counters({ droppedSteps }, ['droppedSteps']));
  }
  if (Object.hasOwn(frame, 'forecast')) {
    const usage = counters(forecast, ['capacity', 'allocated', 'occupied', 'peak', 'skippedBusy']);
    const [capacity, allocated, occupied, peak] = usage;
    if (capacity !== 3 || allocated > capacity || occupied > allocated || peak > capacity ||
        peak < occupied || stats.inFlight !== Number(occupied > 0)) {
      throw Error('预测槽位统计不一致');
    }
    headers.push('预测槽上限', '已分配槽', '在途槽', '在途峰值', '全忙跳过次数');
    values.push(...usage);
  }
  const channels = ['light', 'ambient', 'downsample', 'horizontal', 'vertical', 'bloom'];
  return {
    headers, values,
    channels, counts: counters(passes, channels),
  };
}
