import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { compare, pixels, weights, score, projection } from './scene-metrics.mjs';
import { assemblyCheck, options } from './scenes.mjs';
import { motionDelta, spaceProbe, gateFixture } from './scene-probes.mjs';
import { gpuMetric } from './scene-gpu.mjs';

test('scene CLI isolates fresh runs, rejects traversal, duplicate inputs and unknown switches', () => {
  assert.equal(options(['abc', '--gate', '--p1']).p1, true);
  for (const a of [
    [],
    ['../bad'],
    ['run', '--batch=../data'],
    ['run', '--batch=dot-a', '--batch=dot-a'],
    ['run', '--skip'],
  ])
    assert.throws(() => options(a));
});
test('scene scoring separates partial coverage from certification and hard failures', () => {
  const all = Object.fromEntries(Object.keys(weights).map((k) => [k, { ok: true, value: 1 }]));
  assert.equal(score(all).total, 100);
  assert.equal(score(all).status, 'PASS');
  assert.equal(score(all, 2, ['missing collision']).status, 'FAIL');
  assert.equal(score({ ...all, performance: { value: 0.99, ok: false } }).status, 'FAIL');
  delete all.assembly;
  assert.equal(score(all).coverage, 88);
  assert.equal(score(all).status, 'PENDING');
  assert.equal(score(all).total, null);
  assert.throws(() => score({ ...all, space: { value: NaN, ok: true } }));
});
test('missing seams, unexpected overflow, tone changes and angular drift are measured', () => {
  const paint = (x, color) => {
    const c = createCanvas(32, 32),
      g = c.getContext('2d');
    g.fillStyle = color;
    g.fillRect(x, 5, 16, 22);
    return pixels(c);
  };
  const a = paint(5, '#fff'),
    b = paint(8, '#fff');
  const same = compare(a, a).metrics;
  assert.equal(same.iou, 1);
  assert.equal(same.ssim, 1);
  const moved = compare(a, b).metrics;
  assert.ok(moved.iou < 0.98 && moved.missing > 0 && moved.extra > 0 && moved.errorBounds);
  assert.ok(compare(a, paint(5, '#222')).metrics.ssim < 0.5);
  const layers = [
    { ref: 'roof', box: [0, 0, 10, 10] },
    { ref: 'post', box: [3, 3, 4, 5] },
  ];
  assert.ok(assemblyCheck(layers, layers, same).ok);
  assert.ok(!assemblyCheck(layers, layers, moved).ok);
  assert.ok(!assemblyCheck([...layers].reverse(), layers, same).ok);
  assert.throws(() => assemblyCheck(layers, [layers[0]], same));
  assert.ok(projection([[0, 0, 5, 1]], [[0, 0, 10, 2]]).ok);
  assert.ok(!projection([[0, 0, 5, 1]], [[0, 0, 5, 3]]).ok);
  assert.throws(() => projection([[0, 0, 0, 0]], [[0, 0, 1, 1]]));
});
test('real space rejects blocked gate, ghost collision and bad depth', async () => {
  assert.ok((await spaceProbe(gateFixture)).ok);
  const copy = structuredClone(gateFixture);
  copy.plan.rows[3] = '#######';
  await assert.rejects(() => spaceProbe(copy), /Blocked door/);
  copy.plan.rows[3] = '##.D###';
  assert.ok(!(await spaceProbe(copy)).ok);
  assert.ok(!(await spaceProbe({ ...gateFixture, sortY: 3 })).ok);
});
test('animation detects off-mask and alpha edits', () => {
  const a = new Uint8Array(8),
    b = a.slice(),
    mask = a.slice();
  mask[0] = 255;
  b[0] = 3;
  assert.deepEqual(motionDelta(a, b, [mask]), { alpha: 0, outside: 0, changed: 1 });
  b[4] = 5;
  b[7] = 1;
  assert.deepEqual(motionDelta(a, b, [mask]), { alpha: 1, outside: 1, changed: 2 });
});
test('GPU data must cover timer and actual uploads', () => {
  const row = { probe: { uploads: [1], bytes: 100 }, samples: [{ gpuPassMs: 1, draws: 2 }] };
  assert.ok(gpuMetric([row]).ok);
  assert.equal(gpuMetric([{ ...row, samples: [{ draws: 2 }] }]), null);
  assert.equal(gpuMetric([{ ...row, probe: { uploads: [0], bytes: 100 } }]), null);
  assert.ok(!gpuMetric([{ ...row, probe: { uploads: [2], bytes: 100 } }]).ok);
  assert.ok(!gpuMetric([{ ...row, samples: [{ gpuPassMs: 10, draws: 2 }] }]).ok);
});
test('cart sockets check facing, size, support, mandatory layers and surface limits', async () => {
  const { fits, resolveNodes } = await import('./scene-pilot.mjs');
  const mount = {
    id: 'cargo',
    acceptedIds: ['ore'],
    point: [16, 20],
    family: 'ore',
    support: 'box',
    facing: 'right',
    maxSize: [10, 10],
    maxFootprint: [6, 6],
    surface: 'bed',
  };
  const part = {
    id: 'ore',
    family: 'ore',
    support: 'box',
    facing: 'right',
    logicalSize: [8, 8],
    footprint: [5, 5],
    anchor: [4, 8],
    plug: [4, 8],
  };
  const recipe = {
    mounts: [mount],
    logicalSize: [32, 32],
    layers: [{ id: 'load', mount: 'cargo', z: 1, swap: true }],
    occlusion: [{ id: 'load', phase: 'behind' }],
    surfaces: [{ id: 'bed', support: 'box', rect: [0, 0, 6, 6] }],
  };
  const variant = { id: 'loaded', assignments: { cargo: 'ore' } };
  assert.deepEqual(resolveNodes(recipe, [part], variant)[0].box, [12, 12, 8, 8]);
  for (const change of [
    { id: 'wood' },
    { family: 'lamp' },
    { support: 'wall' },
    { facing: 'left' },
    { logicalSize: [11, 9] },
    { footprint: [6, 7] },
    { plug: [8, 8] },
  ])
    assert.equal(fits(mount, { ...part, ...change }), false);
  assert.throws(() => resolveNodes(recipe, [], variant), /socket/);
  assert.throws(() => resolveNodes({ ...recipe, surfaces: [] }, [part], variant), /unsupported/);
});
test('area sampling counts thin noncentral coverage without darkening the visible color', async () => {
  const { areaSample } = await import('./scene-metrics.mjs');
  const data = new Uint8ClampedArray(4 * 4 * 4);
  data.set([255, 180, 60, 255]);
  assert.deepEqual([...areaSample({ data, width: 4, height: 4 }).data], [255, 180, 60, 16]);
});
