import { compileDistrict, createSpaceStream } from '../../../src/world/index.ts';
import { data, image } from './controls.js';
import { batchMenu } from './scene-assets.js';

const prefix = 'layout/';
export async function mapLayouts(key, refresh) {
  const batches = await data('/scene-data/layouts');
  const [requested, room] = (key ?? '').replace(/^layout\//, '').split('/');
  const id = batchMenu(batches, requested, '街区布局批次', (k) => refresh(prefix + k + '/street'));
  if (!id) return [];
  const split = batches.find((b) => b.id === id).partitioned;
  const base = '/scene-data/spaces/' + id + '/';
  const record = await data(split ? base + 'manifest.json' : '/scene-data/layouts/' + id + '/index.json');
  const sources = split ? null : compileDistrict(record.spaces);
  const spaces = split ? record.spaces.map((key) => ({ id: key, label: record.labels[key] })) : record.spaces;
  const stream = createSpaceStream(async (key, signal) => {
    if (!split) return sources.find((s) => s.plan.id === key);
    const response = await fetch(base + 'space-' + key + '.json', { signal });
    if (!response.ok) throw Error('无法读取分区 ' + key);
    return response.json();
  });
  const open = async (key) => {
    const active = await stream.open(key);
    if (!active) return;
    return active.space;
  };
  const choose = key === 'layouts' || id === requested;
  return spaces.map((space) => ({
    id: 'map',
    value: 'layout-' + space.id,
    run: prefix + id + '/' + space.id,
    builtin: true,
    ok: true,
    name: space.label ? space.label + ' · ' + space.id : '街区总览',
    category: '室内外布局',
    layoutSpace: space,
    layoutBatch: record,
    open,
    releaseLayout: stream.dispose,
    openRequested: choose && space.id === (room || 'street'),
  }));
}
export async function layoutPlayer(row, ui, panel, show) {
  const item = await row.open(row.layoutSpace.id);
  if (!item) return;
  const record = row.layoutBatch;
  const base = '/scene-data/layouts/' + record.id,
    src = base + '/' + item.id + '.png';

  const tile = item.width / item.w;
  const pic = await image(src);
  const visit = (id) => show(prefix + record.id + '/' + id);
  if (item.id !== 'street') ui.button('返回街区', () => visit('street'));
  function toggle(title) {
    const b = ui.button(title, () =>
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')),
    );
    b.setAttribute('aria-pressed', 'false');
    return () => b.getAttribute('aria-pressed') === 'true';
  }
  const mask = toggle('通行图'),
    night = toggle('夜色');
  const zoom = ui.range('缩放', 25, 250, 100);
  function link(label, path, download) {
    const a = document.createElement('a');
    a.textContent = label;
    a.href = path;
    if (download) a.download = download;
    if (download?.endsWith('.png')) a.id = 'layoutPng';
    panel.append(a);
  }
  link('场景资产', '/scene#scene-batch/' + record.batch + '/assets');
  link('下载清单', base + '/index.json', 'index.json');
  link('下载 PNG', src, item.id + '.png');
  const ratio = () => (Math.min(525 / item.w, 325 / item.h) * Number(zoom.value)) / 100;
  return {
    source: '布局候选',
    summary:
      item.w +
      ' × ' +
      item.h +
      ' 格 · 可达 ' +
      item.walkable +
      ' 格 · ' +
      (item.id !== 'street' ? '点击金色入口返回街区' : '点击建筑进入室内') +
      ' · 绿 可走 · 红 阻挡',
    point(px, py) {
      const k = ratio(),
        x = Math.floor((px - 270) / k + item.w / 2),
        y = Math.floor((py - 170) / k + item.h / 2);
      const gate = item.destination({ x: (x + 0.5) * tile, y: (y + 0.5) * tile });
      if (gate) return visit(gate.space);
      const p = item.placed.find(
        (o) =>
          o.entry &&
          ((x === o.entry[0] && y === o.entry[1]) || (x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h)),
      );
      if (p) visit(p.id);
    },
    paint(ctx) {
      const k = ratio();
      ctx.translate(270 - (k * item.w) / 2, 170 - (k * item.h) / 2);
      ctx.scale(k, k);
      ctx.drawImage(pic, 0, 0, item.w, item.h);
      if (night()) {
        ctx.fillStyle = 'rgba(13,23,78,.52)';
        ctx.fillRect(0, 0, item.w, item.h);
      }
      item.rows.forEach((line, y) =>
        [...line].forEach((ch, x) => {
          if (mask()) {
            ctx.fillStyle =
              !item.reachable(x, y) || item.circleBlocked((x + 0.5) * tile, (y + 0.5) * tile, 5)
                ? '#db46637a'
                : '#50f7bf55';
            ctx.fillRect(x, y, 1, 1);
          }
          if (ch === 'D') {
            ctx.fillStyle = '#ffdd7a';
            ctx.strokeStyle = '#392540';
            ctx.lineWidth = 0.09;
            ctx.beginPath();
            ctx.moveTo(x + 0.5, y + 0.02);
            ctx.lineTo(x + 0.98, y + 0.5);
            ctx.lineTo(x + 0.5, y + 0.98);
            ctx.lineTo(x + 0.02, y + 0.5);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }),
      );
    },
  };
}
