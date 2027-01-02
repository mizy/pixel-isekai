import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { pose } from '../../pixel-character-factory/scripts/standard/stride.mjs';
import { audit, inspect, neckContact, validHands } from './standard-motion.mjs';

test('candidate gait has alternate support, flight, recovery, counterrotation and follow-through', () => {
  for (const ref of ['M0', 'F0']) {
    const rig = JSON.parse(
      readFileSync('art-source/characters/references/profiles/standards/candidate/' + ref + '/rig.json'),
    );
    const phase = (dir, t) => pose(rig, dir, 'run', t);
    const land = phase('right', 0),
      compression = phase('right', 0.14),
      recover = phase('right', 0.54),
      air = phase('right', 0.39);
    assert.equal(land.nearAnkle.b[1], land.nearAnkle.a[1]);
    assert(compression.pelvis.b[1] > land.pelvis.b[1] + 10);
    assert(compression.nearAnkle.b[0] < land.nearAnkle.b[0]);
    assert(recover.nearAnkle.b[1] < recover.nearAnkle.a[1] - 80);
    assert(recover.nearKnee.angle - recover.nearHip.angle > 1);
    for (const side of ['near', 'far']) assert(air[side + 'Ankle'].b[1] < air[side + 'Ankle'].a[1] - 10);
    const front = phase('down', 0);
    assert(front.body.angle * front.pelvis.angle < 0);
    assert(front.nearShoulder.angle * front.farShoulder.angle < 0);
    assert.notEqual(front.hair.angle, front.head.angle);
    assert.notEqual(front.hem.angle, front.pelvis.angle);
    assert.notEqual(front.scarf.angle, front.body.angle);
  }
});
test('detached boots, floor penetration and empty frames are rejected', () => {
  const g = createCanvas(48, 64).getContext('2d');
  const check = () => inspect(g.getImageData(0, 0, 48, 64).data, 48, 60).pass;
  assert.equal(check(), false);
  g.fillRect(12, 10, 20, 50);
  assert.equal(check(), true);
  g.clearRect(0, 49, 48, 3);
  assert.equal(check(), false);
  g.fillRect(12, 49, 20, 14);
  assert.equal(check(), false);
});
test('HD candidate clips stay connected through every key and intermediate frame', async () => {
  const { samples, failures, rows } = await audit();
  assert.equal(rows.length, 5 * 8 * 3);
  assert.equal(rows.filter((r) => r.hands).length, 5);
  assert.equal(rows.filter((r) => r.contacts).length, 6);
  assert(samples > rows.length);
  assert.deepEqual(failures.slice(0, 5), []);
});

test('back run alternates exposed and hidden hands at both peaks', () => {
  const ok = { back: 88, front: 0 };
  assert(validHands([ok, ok]));
  for (const bad of [
    { back: 88, front: 88 },
    { back: 0, front: 0 },
    { back: 0, front: 88 },
    { back: 88, front: -1 },
  ])
    assert(!validHands([ok, bad]));
  const combined = { back: 180, front: 60 };
  assert(validHands([combined, combined], true));
  assert(!validHands([combined, combined], false));
});

test('profile requires neck contact on both sides without hair or hat', () => {
  const mask = (...alpha) => alpha.flatMap((a) => [0, 0, 0, a]);
  const head = mask(255, 255, 0, 0),
    coat = mask(0, 0, 255, 255);
  assert(neckContact(head, mask(255, 255, 255, 255), coat).pass);
  for (const gap of [head, coat, mask(0, 0, 0, 0), mask(255, 127, 255, 255)])
    assert(!neckContact(head, gap, coat).pass);
});

test('three fitted candidates cover eight directions and three actions each', async () => {
  const { trials } = await import('../../pixel-character-factory/scripts/standard/outfits.mjs');
  const { rows, failures, samples } = await audit(trials);
  assert.deepEqual(trials.map(([, , ref]) => ref).sort(), ['C0', 'S0', 'T0']);
  assert.equal(rows.length, 72);
  assert.equal(samples, 3552);
  assert.deepEqual(failures, []);
});

test('T0 diagonal fringe leaves both irises clear throughout gait (SW mirrors SE)', async () => {
  const { layers, read } = await import('../../pixel-character-factory/scripts/standard/layers.mjs');
  const rig = read('art-source/characters/references/profiles/standards/candidate/T0/rig.json');
  const hair = (await layers(rig, 'se', 'fit')).find((p) => p.name === 'hair');
  const g = createCanvas(600, 320).getContext('2d');
  // Iris interiors in the unrotated SE face, in calibration pixels.
  function clear(action, t, shift = 0) {
    const p = pose(rig, 'se', action, t, true);
    const [x, y] = p.head.a;
    g.clearRect(0, 0, 600, 320);
    g.save();
    g.translate(x, y);
    g.rotate(p.hair.angle - p.head.angle);
    g.drawImage(hair.tile, hair.x - x + shift, hair.y - y);
    g.restore();
    return [
      [315, 209, 18, 20],
      [385, 209, 10, 20],
    ].every((box) => !g.getImageData(...box).data.some((v, k) => k % 4 === 3 && v >= 128));
  }
  assert(!clear('idle', 0, -20));
  for (const [action, n] of [
    ['idle', 40],
    ['walk', 20],
    ['run', 14],
  ])
    for (let i = 0; i < 2 * n; i++) assert(clear(action, i / (2 * n)), action + ' ' + i);
});

test('registration ignores hair height but rejects waist drift, missing anchors and wrong bare head ratio', async () => {
  const { alignment } = await import('./standard-alignment.mjs');
  const target = { top: 42, crown: 84, chin: 307, belt: 470, hem: 769, boots: 797, floor: 980 };
  const check = (change) => alignment({ ...target, ...change }, target, 4).errors;
  assert.deepEqual(check({ top: 12 }), []);
  assert(check({ belt: 476 }).some((e) => e.name === 'belt'));
  assert(check({ boots: undefined }).some((e) => e.name === 'boots'));
  assert(check({ chin: 270 }).some((e) => e.issue === 'head-ratio'));
});

test('historical fringe, posterior gaps and cropped preview fail on the rendered T0 pack', async () => {
  const { outfits } = await import('../../pixel-character-factory/scripts/standard/outfits.mjs');
  const { bake } = await import('../../pixel-character-factory/scripts/standard/build.mjs');
  const { visibilityProbe, previewClear, camera } = await import('./standard-visibility.mjs');
  const { loadImage } = await import('@napi-rs/canvas');
  const { runnerImport } = await import('vite');
  const { resolve } = await import('node:path');
  const { drawResident } = (
    await runnerImport(resolve('tools/workbench/live/resident-preview.js'), { configFile: false })
  ).module;
  const fit = outfits.T0.hairFit;
  let old;
  try {
    outfits.T0.hairFit = { ...fit, se: [-5, 0, 1.04, 1.02], right: [0, 0, 1, 1] };
    old = await bake('T0', 'fit', 'legacy-fringe');
  } finally {
    outfits.T0.hairFit = fit;
  }
  const { pack, texture } = old,
    img = await loadImage(texture);
  for (const dir of ['se', 'sw', 'right', 'left']) {
    const probe = visibilityProbe('T0', pack, img, dir, 'run');
    const issue = dir.length === 2 ? 'iris2' : 'scalp';
    const bad = Array.from({ length: 28 }, (_, i) => probe(i))
      .flat()
      .filter((v) => v.name === issue && !v.pass);
    assert(bad.length > 0, dir);
  }
  const g = createCanvas(400, 480).getContext('2d');
  g.translate(200, camera.ground);
  drawResident(g, pack, img, 'run', 3 / 14, 'right', 0.37);
  assert(!previewClear(g.getImageData(0, 0, 400, 480).data, 400, camera.margin));
});
