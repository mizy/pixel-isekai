import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { diagnostics, options, plan, status } from './character-plan.mjs';
import { briefs, maskDelta, replaceLayer } from './character-layers.mjs';
const root = 'art-source/characters/references';
const read = (path) => readFileSync(join(root, path), 'utf8');
import {
  registry,
  targets,
} from '../../../../art-source/characters/references/profiles/standards/registry.mjs';
const types = registry();
const csv = targets(types),
  { rows } = JSON.parse(read('profiles/snapshot.json'));
const spec = JSON.parse(read('mira/v1/manifest.json'));
test('named runs reject traversal, unknown profiles and repeated candidate options', () => {
  assert.equal(options(['abc']).profile, 'quick');
  for (const args of [
    [],
    ['../abc'],
    ['abc', 'bad'],
    ['abc', 'refs', '--body=a', '--body=b'],
    ['abc', 'refs', '--layer=coat'],
  ])
    assert.throws(() => options(args));
});
test('front assembly approval does not propagate to other specimens, views or motion', () => {
  const tasks = plan(csv, rows);
  assert.equal(
    tasks.length,
    types.reduce((n, p) => n + 5 * (1 + p.variants.length), 0),
  );
  assert.equal(tasks.filter((t) => t.anatomy === 'review').length, 5 * types.length);
  assert.deepEqual(
    tasks.filter((t) => t.assembly === 'reference').map((t) => [t.id, t.view]),
    [['F0', 'down']],
  );
  assert(tasks.every((t) => t.motion === 'pending'));
  assert.throws(() => plan(csv.replace('M1', 'M0'), rows));
  assert.throws(() => plan(csv.replace('C1,shorter,proposed,,', 'C1,shorter,proposed,3.5,'), rows));
  assert.throws(() => plan(csv, rows.slice(1)));
});
test('diagnostics group visibility samples only within the same host and item', () => {
  const report = {
    failed: [{ id: 'ATM-007', target: 'test' }],
    zeroReadability: ['male', 'male', 'child'].map((body) => ({ body, id: 'coat/a' })),
  };
  const queue = diagnostics(report);
  assert.equal(queue.length, 3);
  assert.equal(queue[1].samples.length, 2);
  assert.equal(queue[2].host, 'child');
});
test('pending cannot turn into pass by averaging; missing data blocks', () => {
  const clean = { checks: { FAIL: 0 }, assetStatuses: { FAIL: 0 }, pairHardFailures: 0 };
  assert.equal(status(null, [], false), 'REFERENCE_ONLY');
  assert.equal(status(clean, [], false), 'PENDING');
  assert.equal(status(clean, [], true), 'FAIL');
  assert.equal(status(clean, ['missing'], false), 'FAIL');
  assert.equal(status({ ...clean, pairHardFailures: 1 }, [], false), 'FAIL');
});
test('mask comparison keeps raw offsets, catches empty masks and canvas edge contact', () => {
  const a = new Uint8ClampedArray(36);
  a[19] = 255;
  const b = new Uint8ClampedArray(36);
  b[23] = 255;
  assert.throws(() => maskDelta(a, new Uint8ClampedArray(36), 3, 3));
  assert.equal(maskDelta(a, b, 3, 3).iou, 0);
  assert.equal(maskDelta(a, b, 3, 3).edgeContact, true);
  assert.equal(maskDelta(a, a, 3, 3).iou, 1);
});
test('one layer replay is pixel-identical and shifting the torso is measurable', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mira-v3-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const mira = join(root, 'mira/v1'),
    body = join(mira, 'body.png');
  const tasks = briefs(spec, mira);
  assert.equal(tasks.length, 15);
  assert.deepEqual(tasks.find((t) => t.id === 'body').bounds, [209, 385, 180, 198]);
  const ref = await replaceLayer(mira, spec, 'body=' + body, dir);
  assert.equal(ref.changed, 0);
  const c = createCanvas(600, 1024);
  c.getContext('2d').drawImage(await loadImage(body), 0, 12);
  const shifted = join(dir, 'shift.png');
  writeFileSync(shifted, c.toBuffer('image/png'));
  const trial = await replaceLayer(mira, spec, 'body=' + shifted, dir);
  assert.deepEqual(trial.delta, [0, 12, 0, 0]);
  assert(trial.changed > 0 && trial.iou < 1);
  await assert.rejects(replaceLayer(mira, spec, 'unknown=' + body, dir), /Unknown layer/);
});

import { lineup, pointChanges } from './character-plan.mjs';
test('lineup flags reversed height while preserving other comparisons', () => {
  const changed = structuredClone(rows);
  changed.find((r) => r.body === 'child').views[0].height = 999;
  assert.equal(lineup(changed).filter((c) => !c.ordered).length, 3);
});
test('point changes preserve signs and do not create evidence without a candidate', () => {
  assert.deepEqual(pointChanges('body'), []);
  const changes = pointChanges('face', { points: { mouth: [0, 0], eyeL: [-3, 4] } });
  assert.deepEqual(changes, [{ kind: 'face', name: 'eyeL', dx: -3, dy: 4, distance: 5 }]);
});
