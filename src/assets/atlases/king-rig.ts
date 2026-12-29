import { ACTION_FRAMES, type Dir } from '../../data';

export type Joint = Readonly<{ x: number; y: number }>;

function offset(parent: Joint, x: number, y: number): Joint {
  return { x: parent.x + x, y: parent.y + y };
}

// Signed vertical projections of the two arm bones, then the hammer relative
// to the fist. Short projections represent limbs pointing towards the camera.
type Bend = readonly [upper: number, lower: number];
function key(dip: number, lean: number, hammerArm: Bend, freeArm: Bend, hammerX: number, hammerY: number) {
  return { dip, lean, hammerArm, freeArm, hammerX, hammerY };
}

const attackKeys = Object.freeze([
  key(3, -1, [2, -5], [4, 2], 5, -18),
  key(1, -2, [-4, -8], [4, 1], 1, -18),
  key(4, 3, [4, 2], [2, -5], 1, 7),
  key(2, 1, [4, 1], [3, 2], 4, -6),
]);
// The head clears the shoulder before the forearm unfolds. Keep the fist
// separate from the head of the mace, even when the shaft points at camera.
const downstroke = [
  key(1, -2, [-4, -6], [4, 1], 4, -16),
  key(2, -1, [-3, -3], [4, 0], 5, -12),
  key(2,  0, [ 0,  1], [3,-1], 4, -7),
  key(3,  2, [ 3,  2], [2,-3], 2, -3),
] as const;
const castKeys = Object.freeze([
  key(2, 0, [3, 0], [3, -4], 4, -14),
  key(0, 0, [3, -1], [1, -7], 4, -15),
  key(-1, 0, [3, -2], [-2, -7], 4, -17),
  key(1, 0, [3, 0], [2, -4], 4, -15),
]);
const hurtKeys = Object.freeze([
  key(-1, -3, [3, -4], [4, -2], 7, -19),
  key(2, -1, [3, 1], [4, 2], 5, -13),
]);

function pose(column: number, warning: boolean, step: number) {
  const { walk, idle, attack, cast, hurt } = ACTION_FRAMES;
  const stride = column < idle ? [1, 0, -1, 0][column - walk] : 0;
  const passing = column < idle ? [0, 1, 0, -1][column - walk] : 0;
  const gait = { stride, passing, recoil: column === hurt, spell: 0 };
  if (step && column === attack+1) return {...gait, ...downstroke[step-1]};
  if (column >= hurt) return { ...gait, ...hurtKeys[column - hurt] };
  if (column >= cast) return { ...gait, ...castKeys[column - cast], spell: column - cast + 1 };
  if (column >= attack || warning) {
    return { ...gait, ...attackKeys[column >= attack ? column - attack : 1] };
  }
  const dip = column === idle + 1 || stride ? 1 : 0;
  return { ...gait, ...key(dip, 0, [3, 1 + stride * 2 - dip],
    [4, 2 - stride * 2 - passing - dip], 4, -16 + stride + passing) };
}

function arm(shoulder: Joint, bend: Bend, outward: number) {
  const elbow = offset(shoulder, outward, bend[0]);
  const hand = offset(elbow, -outward, bend[1]);
  return { shoulder, elbow, hand };
}

function leg(pelvis: Joint, sign: number, side: boolean, p: ReturnType<typeof pose>) {
  const step = sign * p.stride;
  const hip = offset(pelvis, sign * (side ? 4 : 7), 0);
  const knee = offset(hip, side ? step * 2 : 0, 3 + step);
  // Compensate for pelvic bob at the ankle so a planted boot stays grounded.
  const lift = p.passing === sign ? 2 : 0;
  const boot = offset(knee, side ? step : 0, 3 + step - lift - p.dip);
  return { hip, knee, boot };
}

function spine(column: number, warning: boolean, step: number) {
  const p = pose(column, warning, step);
  const pelvis = { x: 0, y: -14 + p.dip };
  const torso = offset(pelvis, p.lean, -20);
  return { p, pelvis, torso };
}

export function mantleJoint(column: number, warning: boolean, step = 0) {
  return spine(column, warning, step).torso;
}

export function kingRig(dir: Dir, column: number, warning: boolean, step = 0) {
  const side = dir === 'left' || dir === 'right';
  const { p, pelvis, torso } = spine(column, warning, step);
  const head = offset(torso, 0, -19);
  const armed = arm(offset(torso, 16, 8), p.hammerArm, 2);
  const free = arm(offset(torso, side ? -15 : -16, 7), p.freeArm, -2);
  return {
    side, back: dir === 'up', torso, head, crown: offset(head, -12, -10),
    legs: [leg(pelvis, -1, side, p), leg(pelvis, 1, side, p)],
    armed, free, hammer: offset(armed.hand, p.hammerX, p.hammerY),
    focus: offset(free.hand, side ? -3 : -2, -9), spell: p.spell, recoil: p.recoil,
  };
}

export type KingRig = ReturnType<typeof kingRig>;
