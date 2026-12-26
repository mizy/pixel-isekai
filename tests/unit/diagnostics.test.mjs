import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { inspectReport, inspectScene } from '../../tools/inspector/index.mjs';
import { profile } from '../../tools/profiler/index.mjs';
import { matchesWorkload } from '../../tools/benchmarks/index.mjs';
import { renderHtml } from '../../tools/visualizations/index.mjs';

test('public scene snapshot exposes actors and projectiles without inventing a target', async () => {
  const { module: scenes } = await runnerImport(resolve('src/scenes/index.ts'), { configFile: false });
  const snapshot = scenes.createSceneSnapshot({
    sceneId: 'world', tick: 2, time: 1, camera: { x: 0, y: 0 }, viewport: { width: 480, height: 270 },
    player: { x: 10, y: 15 }, npcs: [], monsters: [{ x: 30, y: 20, kind: 'slime' }],
    monsterId: () => 42, projectileId: () => 45,
    projectiles: [{ x: 15, y: 15, kind: 'fireball', owner: 'player', vx: 1, vy: 0 }],
  });
  const before = structuredClone(snapshot);
  const scene = inspectScene(snapshot);
  assert.deepEqual(scene.entities.map(e => e.id), ['player', 'monster:42', 'projectile:45']);
  assert.equal(scene.target, null);
  assert.deepEqual(scene.cooldowns, []);
  assert.match(renderHtml([snapshot]), /<circle/);
  assert.deepEqual(snapshot, before);
});

test('playtest preserves missing steps, explicit unlock, zero cooldown and redacts private fields', () => {
  const report = { base: 'private', steps: [
    { state: { lockName: '遗迹守卫', skillCd: { fire: 0, gust: 2, private: 3 }, slots: ['private'] } },
    { info: 'private' }, { state: { lockName: null } },
    { state: { lockName: '</td><script>alert(1)</script>', player: { x: 1, y: 1 } } },
  ] };
  const scenes = inspectReport(report);
  assert.deepEqual(scenes.map(s => s.target), ['遗迹守卫', null, '未锁定', null]);
  assert.deepEqual(scenes[0].cooldowns, [['fire', 0], ['gust', 2]]);
  const html = renderHtml([report, { ground: [{ x: 0, y: 0, width: 320, height: 320,
    texture: { source: 'private' } }] }]);
  assert.match(html, /<rect/);
  assert.doesNotMatch(html, /private|<script|alert/);
});

test('batch peaks and worst P95 remain separate from missing texture counters', () => {
  const batches = [2.4, 3.1].map((cpuP95Ms, i) => ({
    frames: 65, cpuP95Ms, buffers: { live: 21, peak: 22 + i },
  }));
  assert.deepEqual(profile({ batches }).summary.map(s => s[1]), [130, 3.1, 23, null]);
  assert.deepEqual(profile({ batches: [] }).summary.map(s => s[1]), [null, null, null, null]);
});

test('fixed workloads reject drift and retain zero step transfers independently of validation', () => {
  const rows = ['particles', 'timers'].flatMap(kind => [44, 4097, 100003].map(count => ({
    kind, count, samples: 24, readbackPerStep: 0, validationReadback: count * (kind === 'timers' ? 4 : 32),
  })));
  assert.equal(matchesWorkload({ rows }), true);
  assert.deepEqual(profile({ rows }).rows[0].slice(4, 7), [null, 0, 1408]);
  rows[0].samples--;
  assert.equal(matchesWorkload({ rows }), false);
  const results = [65, 1025, 8193].map(count => ({ count, targets: 67 }));
  assert.equal(matchesWorkload({ results }), true);
  assert.equal(matchesWorkload({ results: results.slice(1) }), false);
});

test('CLI parses mixed prefixed logs, masks agent and rejects malformed inputs', () => {
  const run = input => spawnSync(process.execPath, ['tools/visualizations/cli.mjs', '-'],
    { input, encoding: 'utf8' });
  const result = run('$ node test\nCandidate parity {"agent":"private","results":[{"bytesUp":1040,"bytesDown":780}]}\n' +
    'Forecast parity {"shots":700,"actors":800,"matches":637,"accepted":701}');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /1040<\/td><td>780/);
  assert.match(result.stdout, /碰撞预测/);
  assert.doesNotMatch(result.stdout, /private/);
  assert.equal(run('Candidate parity {bad').status, 1);
  assert.equal(run('{}').status, 1);
});
