import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { renderHtml } from '../../tools/visualizations/index.mjs';

function sample() {
  return { frame: {
    tick: 91, subscriptions: 7, peaks: { monsters: 12, projectiles: 23 }, inFlight: 0,
    passes: { light: 6, ambient: 5, downsample: 4, horizontal: 3, vertical: 2, bloom: 0 },
    collision: {
      cellSize: 32,
      cells: [{ x: -32, y: 0, count: 2 }, { x: 0, y: 32, count: 0 }],
      candidates: [{ x: -11.5, y: 7, id: 42 }, { x: -8, y: 8, id: 43 }, { x: 66, y: -10, id: 44 }],
    },
  } };
}

test('frame reports preserve world coordinates, occupancy, channel ordering and zero counts', () => {
  const report = sample();
  const html = renderHtml([report]);
  assert.deepEqual(report, sample());
  assert.match(html, /91<\/td><td>7<\/td><td>0<\/td><td>12<\/td><td>23</);
  assert.match(html, /light.*ambient.*downsample.*horizontal.*vertical.*bloom.*6<\/td><td>5<\/td><td>4<\/td><td>3<\/td><td>2<\/td><td>0</);
  assert.match(html, /网格桶 2 · 候选 3/);
  assert.match(html, /translate\(-32 0\).*width="32" height="32"/);
  assert.match(html, /桶 \(0, 32\) · 占用 0/);
  assert.match(html, />2<\/text>/);
  assert.equal(html.match(/<circle /g).length, 3);
  for (const { x, y, id } of report.frame.collision.candidates) {
    assert.ok(html.includes(`cx="${x}" cy="${y}"`));
    assert.ok(html.includes(`候选 #${id} (${x}, ${y})`));
  }
  const [x, y, w, h] = html.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  assert.ok(x < -32 && y < -10 && x + w > 66 && y + h > 64);
});

test('empty, bucket-only and single candidate frames have independent bounds', () => {
  const report = sample();
  const collision = report.frame.collision;
  collision.candidates = [];
  assert.match(renderHtml([report]), /<rect/);
  collision.cells = [];
  assert.doesNotMatch(renderHtml([report]), /<svg|NaN|Infinity/);
  collision.candidates.push({ x: 0, y: 0, id: 0 });
  const html = renderHtml([report]);
  assert.match(html, /候选 #0/);
  assert.doesNotMatch(html, /<rect|NaN|Infinity/);
});

test('invalid counters, geometry, injection and unknown frame fields are rejected', () => {
  const attack = '"><script>alert(1)</script>';
  for (const change of [
    f => { f.tick = -1; }, f => { f.subscriptions = '7'; }, f => { f.inFlight = 0.1; },
    f => { f.peaks.monsters = Number.MAX_SAFE_INTEGER + 1; }, f => { delete f.passes.bloom; },
    f => { f.passes[attack] = 1; }, f => { f.passes.light = attack; },
    f => { f.collision.cellSize = 0; }, f => { f.collision.cells = null; },
    f => { f.collision.cells[0].count = -1; }, f => { f.collision.cells[0].x = Infinity; },
    f => { f.collision.candidates[0].id = attack; }, f => { f.collision.candidates[0].y = attack; },
    f => { f.collision.candidates[0].onclick = attack; },
    f => { f.collision.candidates[0].x = -1e308; f.collision.candidates[1].x = 1e308; },
  ]) {
    const report = sample();
    change(report.frame);
    assert.throws(() => renderHtml([report]), Error, String(change));
  }
});

test('existing stdin CLI combines frame JSON and legacy reports and fails closed on injection', () => {
  const run = report => spawnSync(process.execPath, ['tools/visualizations/cli.mjs', '-'], {
    input: JSON.stringify(report) + '\nCandidate parity {"results":[]}\n{"steps":[]}', encoding: 'utf8',
  });
  const report = sample();
  const ok = run(report);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /帧诊断.*碰撞候选.*场景快照/s);
  report.frame.collision.cells[0].y = '<script>';
  const failure = run(report);
  assert.equal(failure.status, 1);
  assert.equal(failure.stdout, '');
  assert.doesNotMatch(failure.stderr, /<script>/);
});

test('frame reports preserve optional clock drops and validate all forecast lease counters', () => {
  const report = sample();
  const frame = report.frame;
  assert.doesNotMatch(renderHtml([report]), /丢弃模拟步|全忙跳过次数/);
  frame.droppedSteps = 0;
  assert.match(renderHtml([report]), /丢弃模拟步/);
  frame.forecast = { capacity: 3, allocated: 0, occupied: 0, peak: 3, skippedBusy: 14 };
  assert.match(renderHtml([report]), /全忙跳过次数/);
  frame.forecast.allocated = frame.forecast.occupied = 2;
  frame.inFlight = 1;
  assert.match(renderHtml([report]), /3<\/td><td>2<\/td><td>2<\/td><td>3<\/td><td>14</);
  for (const invalid of [
    { capacity: 4 }, { allocated: 4 }, { occupied: 0 }, { occupied: 3 }, { peak: 1 },
    { peak: 4 }, { skippedBusy: -1 }, { skippedBusy: undefined }, { extra: 1 },
  ]) {
    assert.throws(() => renderHtml([{ frame: { ...frame, forecast: { ...frame.forecast, ...invalid } } }]));
  }
  for (const invalid of [
    { droppedSteps: 0.5 }, { droppedSteps: undefined }, { forecast: null }, { inFlight: 2 }, { extra: 1 },
  ]) assert.throws(() => renderHtml([{ frame: { ...frame, ...invalid } }]));
});
