import { C, ellipse, fillBuf, line, makeBuf, px } from '../../scripts/pixel-buffer.mjs';
import { checkImage } from '../assets/rgba.mjs';

const size = 128;

function checkLayers({ frameId, image, protectedHead, editable }) {
  if (typeof frameId !== 'string' || !frameId.trim()) throw new TypeError('Invalid frameId');
  for (const layer of [image, protectedHead, editable]) checkImage(layer, size, size);
}

// Permit off-canvas weapons and limbs, but bound the work of the integer line walker.
function joint(joints, name) {
  const point = joints?.[name];
  const valid = n => Number.isFinite(n) && n >= -size && n <= 2 * size;
  if (!valid(point?.x) || !valid(point?.y)) throw new RangeError(`Invalid joint: ${name}`);
  return { x: Math.round(point.x), y: Math.round(point.y) };
}

function skeleton(joints) {
  const pose = fillBuf(size, size, '#000000');
  const nodes = new Map();
  function chain(hex, ...names) {
    const color = C(hex);
    let previous;
    for (const name of names) {
      const point = joint(joints, name);
      if (previous) line(pose, previous.x, previous.y, point.x, point.y, color);
      nodes.set(name, { ...point, color });
      previous = point;
    }
  }

  chain('#369cff', 'chest', 'farShoulder', 'farElbow', 'farHand');
  chain('#996aff', 'hips', 'farHip', 'farKnee', 'farFoot');
  if (joints.tip !== undefined) chain('#ffe24a', 'nearHand', 'tip');
  chain('#ff7045', 'chest', 'nearShoulder', 'nearElbow', 'nearHand');
  chain('#ff549e', 'hips', 'nearHip', 'nearKnee', 'nearFoot');
  chain('#43f0bd', 'hips', 'chest', 'head');

  for (const [name, { x, y, color }] of nodes) {
    const radius = name === 'head' ? 4 : 2;
    ellipse(pose, x, y, radius, radius, color);
    px(pose, x, y, C('#ffffff'));
  }
  return pose;
}

function allowed({ image, protectedHead, editable }, alpha) {
  return image.data[alpha] > 0 && editable.data[alpha] > 0 && protectedHead.data[alpha] === 0;
}

// Both masks are binary white on transparent. Even partial head coverage is protected.
export function buildPoseGuide(input) {
  checkLayers(input);
  const pose = skeleton(input.joints);
  const mask = makeBuf(size, size);
  const protectedMask = makeBuf(size, size);
  for (let i = 0; i < mask.data.length; i += 4) {
    if (input.protectedHead.data[i + 3]) protectedMask.data.fill(255, i, i + 4);
    if (allowed(input, i + 3)) mask.data.fill(255, i, i + 4);
  }
  return { pose, mask, protectedMask };
}

// Use the original layers as authority, never the exported mask or the patch's alpha.
export function applyPosePatch(input, patch) {
  checkLayers(input);
  if (patch?.frameId !== input.frameId) throw new RangeError('Pose patch frameId mismatch');
  checkImage(patch.image, size, size);
  const output = makeBuf(size, size);
  output.data.set(input.image.data);
  for (let i = 0; i < output.data.length; i += 4) {
    if (allowed(input, i + 3)) output.data.set(patch.image.data.subarray(i, i + 4), i);
  }
  return output;
}
