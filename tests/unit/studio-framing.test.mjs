import assert from 'node:assert/strict';
import test from 'node:test';
import { alphaBounds, frameScale, projectPoint, origin } from '../../tools/skeleton/studio/framing.mjs';

test('measurement respects transparent margins and partial alpha', () => {
  const pixels = new Uint8ClampedArray(4 * 5 * 4);
  pixels[4] = 255;
  assert.equal(alphaBounds(pixels, 4, 5), null);
  pixels[(1 * 4 + 1) * 4 + 3] = 1;
  pixels[(3 * 4 + 2) * 4 + 3] = 255;
  assert.deepEqual(alphaBounds(pixels, 4, 5), { left: 1, top: 1, right: 3, bottom: 4 });
});

test('one fit accounts for the transformed far corner across the entire clip', () => {
  const rect = { left: 0, top: 0, right: 20, bottom: 10 };
  const node = { x: 64, y: 80, rotation: 0 };
  const piece = { node, pivotX: 0, pivotY: 0, scaleX: 1, scaleY: 1 };
  const frame = { solved: new Map([['hand', node]]), pieces: [piece], joints: {} };
  assert.equal(
    frameScale([frame], () => rect),
    1,
  );
  const turned = { ...piece, node: { x: 64, y: 20, rotation: Math.PI / 2 }, scaleX: -2 };
  const high = { ...frame, pieces: [turned] };
  const scale = frameScale([frame, high], () => rect);
  assert.equal(scale, 102 / 123);
  assert.deepEqual(projectPoint(origin, scale), origin);
  assert.equal(projectPoint({ x: 64, y: -20 }, scale).y, 1);
  assert.equal(
    scale,
    frameScale([high, frame], () => rect),
  );
});

test('offscreen hand markers fit even if a bound layer is empty', () => {
  const base = { solved: new Map(), pieces: [], joints: { tip: { x: 190, y: 70 } } };
  assert.equal(frameScale([base]), 0.5);
  const below = { ...base, joints: { hand: { x: 64, y: 151 } } };
  assert.equal(frameScale([below]), 0.5);
  assert.throws(() => frameScale([{ ...base, joints: { head: { x: NaN, y: 0 } } }]), /无效/);
});
