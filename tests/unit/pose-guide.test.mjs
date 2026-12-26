import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fillBuf, makeBuf, px, rect } from '../../scripts/pixel-buffer.mjs';
import { applyPosePatch, buildPoseGuide } from '../../tools/art/pose-guide.mjs';

const frameId = 'traveler/right/strike/2';
const point = (x, y) => ({ x, y });
const pixel = (image, x, y) => {
  const start = (y * image.w + x) * 4;
  return [...image.data.subarray(start, start + 4)];
};

function sample() {
  const image = makeBuf(128, 128);
  const protectedHead = makeBuf(128, 128);
  const editable = makeBuf(128, 128);
  rect(image, 52, 16, 24, 64, [45, 80, 98, 255]);
  rect(image, 74, 44, 26, 9, [130, 40, 55, 255]);
  rect(protectedHead, 52, 16, 24, 30, [255, 188, 99, 255]);
  px(protectedHead, 76, 45, [33, 24, 18, 1]);
  rect(editable, 72, 44, 30, 9, [250, 90, 30, 255]);
  rect(editable, 52, 72, 24, 8, [30, 60, 90, 255]);
  const joints = {
    head: point(64, 30), chest: point(64, 48), hips: point(64, 70),
    farShoulder: point(54, 48), farElbow: point(40, 48), farHand: point(32, 59),
    nearShoulder: point(74, 48), nearElbow: point(86.7, 48.1), nearHand: point(98, 48),
    farHip: point(58, 70), farKnee: point(52, 90), farFoot: point(48, 112),
    nearHip: point(70, 70), nearKnee: point(76, 90), nearFoot: point(80, 112),
    tip: point(118, 28),
  };
  return { frameId, image, protectedHead, editable, joints };
}

test('pose distinguishes both arm and leg chains, rounded joints and optional weapon', () => {
  const input = sample();
  const { pose } = buildPoseGuide(input);
  const black = [0, 0, 0, 255];
  assert.deepEqual(pixel(pose, 0, 0), black);
  assert.deepEqual(pixel(pose, 87, 48), [255, 255, 255, 255]);
  const colors = [[47, 48], [80, 48], [55, 80], [73, 80], [64, 60], [108, 38]]
    .map(([x, y]) => pixel(pose, x, y).join());
  assert.equal(new Set([...colors, black.join()]).size, 7);
  delete input.joints.tip;
  assert.deepEqual(pixel(buildPoseGuide(input).pose, 108, 38), black);
});

test('mask follows sleeves and hem, clipping transparent margins and any head overlap', () => {
  const input = sample();
  const { mask, protectedMask } = buildPoseGuide(input);
  const white = [255, 255, 255, 255];
  const clear = [0, 0, 0, 0];
  assert.deepEqual(pixel(mask, 99, 48), white);
  assert.deepEqual(pixel(mask, 100, 48), clear);
  assert.deepEqual(pixel(mask, 64, 79), white);
  assert.deepEqual(pixel(mask, 64, 71), clear);
  for (const x of [74, 76]) {
    assert.deepEqual(pixel(protectedMask, x, 45), white);
    assert.deepEqual(pixel(mask, x, 45), clear);
  }
  assert.deepEqual(pixel(protectedMask, 77, 45), clear);
});

test('full-frame patch can erase a sleeve pixel but cannot overwrite other layers or background', () => {
  const input = sample();
  const before = structuredClone(input);
  const guide = buildPoseGuide(input);
  guide.mask.data.fill(255);
  const image = fillBuf(128, 128, '#ff00ff');
  image.data.fill(0, (48 * 128 + 90) * 4, (48 * 128 + 91) * 4);
  const output = applyPosePatch({ ...input, ...guide }, { frameId, image });
  const expected = structuredClone(input.image);
  for (let y = 44; y < 53; y++) {
    const start = y === 44 ? 76 : y === 45 ? 77 : 72;
    rect(expected, start, y, 100 - start, 1, [255, 0, 255, 255]);
  }
  rect(expected, 52, 72, 24, 8, [255, 0, 255, 255]);
  const offset = (48 * 128 + 90) * 4;
  expected.data.fill(0, offset, offset + 4);
  assert.deepEqual(output, expected);
  assert.deepEqual(input, before);
});

test('empty editable layer keeps a fresh, byte-identical original', () => {
  const input = sample();
  input.editable.data.fill(0);
  const output = applyPosePatch(input, { frameId, image: fillBuf(128, 128, '#abcdef') });
  assert.deepEqual(output, input.image);
  assert.notEqual(output.data.buffer, input.image.data.buffer);
});

test('rejects stale or absent identity, invalid source layers and malformed patch images', () => {
  const input = sample();
  const patch = { frameId, image: input.image };
  assert.throws(() => applyPosePatch(input, { ...patch, frameId: frameId + '0' }), /frameId/);
  assert.throws(() => applyPosePatch({ ...input, frameId: '' }, { ...patch, frameId: '' }), /frameId/);
  for (const image of [null, makeBuf(64, 256), makeBuf(128, 127),
    { w: 128, h: 128, data: new Uint8Array(65535) },
    { w: 128, h: 128, data: new Float32Array(65536) }]) {
    assert.throws(() => applyPosePatch(input, { frameId, image }), /RGBA/);
    for (const key of ['image', 'protectedHead', 'editable']) {
      const invalid = { ...input, [key]: image };
      assert.throws(() => buildPoseGuide(invalid), /RGBA/);
      assert.throws(() => applyPosePatch(invalid, patch), /RGBA/);
    }
  }
});

test('missing or unbounded joint fails before rasterization, off-frame blade clips at edge', () => {
  const input = sample();
  input.joints.tip = point(144, 48);
  assert.deepEqual(pixel(buildPoseGuide(input).pose, 127, 48), [255, 226, 74, 255]);
  for (const x of [Infinity, NaN, 1e12]) {
    input.joints.tip = point(x, 48);
    assert.throws(() => buildPoseGuide(input), /tip/);
  }
  delete input.joints.tip;
  delete input.joints.farKnee;
  assert.throws(() => buildPoseGuide(input), /farKnee/);
});
