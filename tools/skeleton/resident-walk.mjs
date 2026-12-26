import { makeBuf } from '../../scripts/pixel-buffer.mjs';
import { sampleAttachments } from './attachments.mjs';
import { description, residentLayers } from './resident-layers.mjs';
import { packFrames } from '../atlas/actor.mjs';

const point = (x, y) => ({ x, y });
const offset = (parent, x, y) => point(parent.x + x, parent.y + y);
const round = Math.round;

// Contact, load, pass, rise. Stance toes stay on the floor throughout.
// All joints are absolute in the cell. Each part inherits parent motion once.
function sample(dir, index, dress) {
  const side = dir === 'right';
  const up = dir === 'up';
  const stride = [1, .5, 0, -.5, -1, -.5, 0, .5][index];
  const bob = [0, 1, 0, -1][index % 4];
  const foot = point(48, 94);
  const pelvis = offset(foot, side ? 0 : round(stride), -27 + bob);
  const chest = offset(pelvis, side ? 1 : 0, -10);
  const head = offset(chest, 0, -14);
  const hem = offset(pelvis, round((dress ? 3 : 2) * [0, .7, 1, .7, 0, -.7, -1, -.7][index]), dress ? 22 : 10);
  const limbs = [-1, 1].map((sign, i) => {
    const step = (index + (i ? 4 : 0)) % 8;
    const swing = stride * -sign;
    const lift = [0, 0, 0, 0, 0, 2, 4, 2][step];
    const hip = offset(pelvis, side ? 0 : 5 * sign, 0);
    const toe = offset(foot, side ? round(swing * (dress ? 7 : 9)) : sign * 6,
      -lift - (side ? 0 : round(1 - swing * (up ? -1 : 1))));
    const knee = point(round((hip.x + toe.x) / 2) + (side ? lift : 0), hip.y + 13 - lift);
    const shoulder = offset(chest, side ? sign * 2 : sign * 9, 0);
    const hand = offset(shoulder, side ? -round(swing * 9) : sign * 4 + round(swing * 2),
      15 - (side ? round(3 * swing ** 2) : round(swing * (up ? -2 : 2))));
    return { hip, knee, toe, shoulder, hand };
  });
  const near = up ? 1 : 0;
  return { foot, pelvis, chest, head, hem, limbs, near };
}

// Warp each scanline between joint pairs with nearest-neighbour sampling.
// The head has only one joint and therefore never stretches.
function draw(image, part, joints, width = 1, shade = 1) {
  const [sx, sy, start] = joints[0];
  const [, endY, end] = joints.at(-1);
  const top = Math.max(0, start.y - sy);
  const bottom = Math.min(95, end.y + 95 - endY);
  for (let y = top; y <= bottom; y++) {
    const j = joints.findIndex(([, , p]) => p.y >= y);
    let sourceY = sy + y - start.y;
    let dx = start.x - sx;
    if (j === -1) {
      sourceY = endY + y - end.y;
      dx = end.x - joints.at(-1)[0];
    } else if (j > 0) {
      const [ax, ay, a] = joints[j - 1], [bx, by, b] = joints[j];
      const t = (y - a.y) / (b.y - a.y);
      sourceY = round(ay + (by - ay) * t);
      dx = round((a.x - ax) * (1 - t) + (b.x - bx) * t);
    }
    for (let x = 0; x < 96; x++) {
      const sourceX = sx + round((x - sx - dx) / width);
      if (sourceX < 0 || sourceX >= 96) continue;
      const i = (sourceY * 96 + sourceX) * 4;
      if (!part.data[i + 3]) continue;
      const k = (y * 96 + x) * 4;
      image.data.set(part.data.subarray(i, i + 4), k);
      if (shade !== 1) for (let c = 0; c < 3; c++) image.data[k + c] *= shade;
    }
  }
}

function render(parts, bones, side, dress) {
  const image = makeBuf(96, 96);
  const { head, chest, pelvis, hem, limbs, near } = bones;
  const far = 1 - near;
  function arm(i) {
    const { shoulder, hand } = limbs[i];
    draw(image, parts.arms[i], [
      [i ? 57 : 39, 57, shoulder], [i ? 61 : 35, 72, hand],
    ], 1, side && i === far ? .72 : 1);
  }
  for (const i of [far, near]) {
    const { hip, knee, toe } = limbs[i];
    const x = side || i ? 54 : 42;
    draw(image, parts.legs[i], [[x, 67, hip], [x, 80, knee], [x, 94, toe]],
      1, side && i === far ? .68 : 1);
  }
  if (side) arm(far);
  draw(image, parts.skirt, [[48, 67, pelvis], [48, dress ? 89 : 77, hem]], side ? .83 : 1);
  draw(image, parts.chest, [[48, 57, chest], [48, 67, pelvis]]);
  if (!side) arm(far);
  arm(near);
  draw(image, parts.head, [[48, 43, head]]);
  return image;
}

export function bakeResident(cell, sheets) {
  const { actorId, dress } = description(cell);
  const layers = residentLayers(cell, sheets);
  const layout = { cell: 96, columns: 8, foot: 94 };
  const frames = Object.entries(layers).flatMap(([dir, parts], row) =>
    Array.from({ length: 8 }, (_, index) => {
      const bones = sample(dir, index, dress);
      const { head, limbs, near } = bones;
      const nearHand = limbs[near].hand, farHand = limbs[1 - near].hand;
      const view = ['front', 'side', 'back'][row];
      const anchors = { nearHand, farHand, cast: offset(nearHand, dir === 'right' ? 4 : 0, -3) };
      const attachments = sampleAttachments({ dir }, anchors, layout, () => ({
        action: { view }, near: limbs[near], far: limbs[1 - near],
      }));
      const frameId = [actorId, dir, 'walk', index].join('/');
      const frame = {
        actorId, frameId, action: 'walk', dir, index, durationMs: 100, loop: true,
        width: 96, height: 96, ...attachments,
        protectedHead: { x: head.x - 28, y: head.y - 28, width: 56, height: 39 },
      };
      return { definition: { frameId }, frame, output: render(parts, bones, dir === 'right', dress) };
    }));
  const blank = makeBuf(96, 96);
  const { sheet, manifest } = packFrames(frames, null, layout,
    input => ({ ...input, mask: blank }), () => blank);
  return { sheet, manifest };
}
