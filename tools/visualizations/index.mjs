import { inspectCollision, inspectReport } from '../inspector/index.mjs';
import { profile, profileFrame } from '../profiler/index.mjs';

const missing = '不可得';
const escape = value => String(value ?? missing).replaceAll('&', '&amp').replaceAll('<', '&lt')
  .replaceAll('>', '&gt').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const status = value => value === true ? '通过' : value === false ? '失败' : missing;

function table(headers, rows) {
  const cells = (values, tag) => values.map(v => {
    const text = typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(4)) : v;
    return '<' + tag + '>' + escape(text) + '</' + tag + '>';
  }).join('');
  return '<div><table><thead><tr>' + cells(headers, 'th') + '</tr></thead><tbody>' +
    rows.map(row => '<tr>' + cells(row, 'td') + '</tr>').join('') + '</tbody></table></div>';
}

function performancePanel(report) {
  const { title, headers, rows, chart, summary, fixed, status: ok } = profile(report);
  const max = rows.reduce((m, row) => Math.max(m, row[chart]), 0);
  const bars = rows.map((row, i) => row[chart] == null ? '' :
    `<rect x="${i * 40 + 2}" width="36" y="${100 - row[chart] / (max || 1) * 100}"
      height="${row[chart] / (max || 1) * 100}"><title>${row[chart]}</title></rect>`).join('');
  const info = summary ? '结果 ' + status(ok) + table(summary.map(s => s[0]), [summary.map(s => s[1])])
    : '基准规模 ' + (fixed ? '匹配' : '不匹配');
  return `<section><h2>${title}</h2>${info}<p>${headers[chart]} · 按表格行序</p>
    ${bars ? `<svg viewBox="0 0 ${rows.length * 40} 100" height="110">${bars}</svg>` : missing}
    ${table(headers, rows)}</section>`;
}

function viewport(points, patches) {
  const bounds = points.concat(patches, patches.map(g => ({ x: g.x + g.width, y: g.y + g.height })));
  if (!bounds.length) return null;
  const range = axis => bounds.reduce(([a, b], p) => [Math.min(a, p[axis]), Math.max(b, p[axis])],
    [Infinity, -Infinity]);
  const [x, right] = range('x'), [y, bottom] = range('y');
  const span = Math.max(1, right - x, bottom - y);
  const r = span / 60;
  const box = [x - r * 2, y - r * 2, right - x + r * 4, bottom - y + r * 4];
  return box.every(Number.isFinite) ? { r, viewBox: box.join(' ') } : null;
}

function map(scene) {
  const points = scene.entities.filter(p => p.x !== null && p.y !== null);
  const patches = scene.ground ?? [];
  const view = viewport(points, patches);
  if (!view) return missing;
  const { r, viewBox } = view;
  return `<svg height="180" viewBox="${viewBox}">
    ${patches.map(g => `<rect fill="#183543" stroke="#649599" stroke-width="${r / 4}"
      x="${g.x}" y="${g.y}" width="${g.width}" height="${g.height}"/>`).join('')}
    ${points.map(p => `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${p.id === 'player' ? '#ffd580' : '#6be0c9'}">
      <title>${escape(p.id)}</title></circle>`).join('')}</svg>`;
}

function collisionMap({ cellSize, cells, candidates }) {
  if (!cells.length && !candidates.length) return '<p>本帧无网格桶和候选记录。</p>';
  const view = viewport(candidates, cells.map(({ x, y }) => ({ x, y, width: cellSize, height: cellSize })));
  if (!view) throw Error('碰撞坐标范围溢出');
  const buckets = cells.map(({ x, y, count }) =>
    `<g transform="translate(${x} ${y})"><rect width="${cellSize}" height="${cellSize}"
      fill="#183543" stroke="#649599" stroke-width="${cellSize / 60}">
      <title>桶 (${x}, ${y}) · 占用 ${count}</title></rect>
      <text x="${cellSize * .06}" y="${cellSize * .25}" font-size="${cellSize * .22}">${count}</text></g>`);
  const dots = candidates.map(({ x, y, id }) =>
    `<circle cx="${x}" cy="${y}" r="${view.r / 2}" fill="#ffd580"><title>候选 #${id} (${x}, ${y})</title></circle>`);
  return `<svg width="100%" height="360" viewBox="${view.viewBox}">${buckets.join('')}${dots.join('')}</svg>`;
}

function framePanel(frame) {
  const { headers, values, channels, counts } = profileFrame(frame);
  const collision = inspectCollision(frame.collision);
  return `<section><h2>帧诊断</h2>${table(headers, [values])}
    <h3>渲染通道</h3>${table(channels, [counts])}
    <h3>碰撞网格</h3><p>桶边长 ${collision.cellSize} · 网格桶 ${collision.cells.length} · 候选 ${collision.candidates.length}
    （世界坐标，桶内数字为占用数，黄点为候选）</p>${collisionMap(collision)}</section>`;
}

function scenePanel(report) {
  const scenes = inspectReport(report);
  const checks = Array.isArray(report.checks) ? report.checks : [];
  const result = checks.length ? '检查通过 ' + checks.filter(c => c?.ok === true).length + '/' + checks.length : '';
  const rows = scenes.map((s, i) => [
    i + 1, s.monstersAlive, s.target, s.cooldowns.map(([k, v]) => k + ' ' + v).join(' · ') || null,
  ]);
  return `<section><h2>场景快照</h2>${result} ${report.failed ? '运行失败' : ''}
    ${table(['序号', '存活怪物', '目标', '技能冷却'], rows)}
    ${scenes.map((s, i) => `<details ${i === scenes.length - 1 ? 'open' : ''}><summary>快照 ${i + 1} · 地形区块 ${s.ground?.length ?? missing}</summary>
      ${map(s)}${table(['实体', '类型', 'X', 'Y', 'HP', 'MP'], s.entities.map(e =>
        [e.id, e.type, e.x, e.y, e.hp, e.mp]))}</details>`).join('')}</section>`;
}

export function renderHtml(reports) {
  const panels = reports.map(report => {
    if (Object.hasOwn(report, 'frame') && Object.keys(report).length === 1) return framePanel(report.frame);
    if (Array.isArray(report.steps) || report.player || Array.isArray(report.actors) ||
        Array.isArray(report.ground)) return scenePanel(report);
    if (Array.isArray(report.batches) || Array.isArray(report.results) || Array.isArray(report.rows) ||
        (Number.isInteger(report.shots) && Number.isInteger(report.actors))) return performancePanel(report);
    throw Error('未知诊断格式');
  });
  if (!panels.length) throw Error('缺少诊断报告');
  return `<!doctype html><html lang="zh"><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
    <title>Pixel Isekai · 离线诊断</title><style>
    body{background:#101924;color:#e6edf5;font:15px/1.6 system-ui;max-width:1150px;margin:auto;padding:3vw}
    h2,summary{color:#6be0c9}section{background:#172635;padding:1em;margin:1em 0;border-radius:10px}
    div{overflow:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
    th,td{padding:.5em;text-align:left;border-bottom:1px solid #344556;white-space:nowrap}
    svg{fill:#6be0c9;max-width:100%;display:block;margin:1em auto}summary{cursor:pointer;padding:1em 0}
    </style><h1>Pixel Isekai · 离线诊断</h1>
    <p>仅帧报告包含订阅数、怪物与弹道峰值、在途任务、碰撞网格、候选位置和渲染通道计数。
    稳定性报告按批次统计 CPU 帧耗时。队列耗时包含等待。传输量仅来自对应计算基准。</p>
    ${panels.join('')}</html>`;
}
