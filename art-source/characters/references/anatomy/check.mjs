import assert from 'node:assert/strict';
import { load, measure, difference } from './measure.mjs';
const face = await load('face'),
  body = await load('body');
const f = measure('face', face.layers, face.points),
  b = measure('body', body.layers, body.points);
assert.equal(f.items.head.height, 234);
assert.equal(f.metrics.eyeSpan, 108.5);
assert.equal(b.metrics.ratioWithFixedHead, 3.5);
assert.equal(b.metrics.soleDelta, 0);
const eye = structuredClone(face.points);
eye.eyeR[1] += 8;
const eyeChange = difference(f, measure('face', face.layers, eye));
assert.equal(eyeChange.metrics.eyeTiltPx, 8);
assert.equal(eyeChange.items.head.width, 0);
const shoulder = structuredClone(body.points);
shoulder.nearArm[0] += 12;
const armChange = difference(b, measure('body', body.layers, shoulder));
assert.equal(armChange.metrics.shoulderSpan, 12);
assert.equal(armChange.metrics.ratioWithFixedHead, 0);
const short = new Uint8ClampedArray(body.layers.far.length);
short.set(body.layers.far.subarray(600 * 4 * 10));
const lifted = measure('body', { ...body.layers, far: short }, body.points);
assert.equal(lifted.metrics.soleDelta, 10);
assert.equal(lifted.metrics.ratioWithFixedHead, 3.5);
assert.throws(() => measure('face', face.layers, {}), /Invalid point/);
assert.throws(
  () => measure('face', { head: new Uint8ClampedArray(face.layers.head.length) }, face.points),
  /Empty mask/,
);
console.log('PASS: face, body, eye tilt, shoulder span, lifted foot, missing points, empty mask');
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
const ctx = createCanvas(600, 1024).getContext('2d');
const get = async (id) => loadImage(readFileSync(new URL(id + '.png', import.meta.url)));
for (const id of [...Object.keys(body.points), 'guide-head']) {
  ctx.drawImage(await get(id), 0, 0);
}
const original = createCanvas(600, 1024).getContext('2d');
original.drawImage(await get('figure'), 0, 0);
const raw = (c) => c.getImageData(0, 0, 600, 1024).data;
const expected = raw(original);
assert(
  raw(ctx).every((v, i) => v === expected[i]),
  'Body layers do not reproduce the guide',
);
assert(
  readFileSync(new URL('guide-head.png', import.meta.url)).equals(
    readFileSync(new URL('../mira/v1/head.png', import.meta.url)),
  ),
  'Guide must use Mira v1',
);
const front = createCanvas(600, 1024).getContext('2d');
front.drawImage(await get('../profiles/standards/candidate/F0/down-base'), 0, 0);
const standard = raw(front),
  actual = raw(ctx);
assert(
  actual.every((v, i) => v === standard[i]),
  'F0 differs from the eight body layers and Mira head',
);
