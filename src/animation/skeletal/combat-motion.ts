import type { FramePose, sampleAction } from '../transitions/action';
import { WEAPON_BY_ID, weaponStage } from '../../data';

type Action = ReturnType<typeof sampleAction>;
type Key = readonly [
  phase: number,
  load: number,
  dip: number,
  shoulder: number,
  elbow: number,
  blade: number,
  brace: number,
];
const key = (...values: Key) => Object.freeze(values);

// Shoulder and elbow are local rotations, sword angles are absolute in the unmirrored view.
// Contact is always phase 0. The two keys on either side of it preserve tip velocity.
const cuts = Object.freeze([
  Object.freeze([
    key(-1, 0, 0, 0, 0, 2.2, 0),
    key(-0.52, -0.44, 1, -0.46, -1.83, -0.51, 0.13),
    key(-0.25, -0.17, 0, -1.52, -1.12, 0.43, 0.32),
    key(0, 0.86, 1, -1.42, -0.23, Math.PI / 2, 0.72),
    key(0.19, 1, 2, -0.75, -0.19, 2.55, 0.7),
    key(0.5, 0.46, 1, -0.3, -0.3, 2.78, 0.45),
    key(1, 0, 0, 0, 0, 2.2, 0),
  ]),
  Object.freeze([
    key(-1, 0, 0, 0, 0, 2.2, 0),
    key(-0.49, -0.6, 4, 0.57, -0.43, 3.14, 0.53),
    key(-0.23, -0.18, 3, -0.63, -0.48, 2.51, 0.3),
    key(0, 0.68, 0.2, -1.33, -0.33, Math.PI / 2, 0.66),
    key(0.24, 0.78, -2, -2.01, -0.74, 0.12, 0.77),
    key(0.54, 0.22, -1, -1.22, -1.45, -0.24, 0.38),
    key(1, 0, 0, 0, 0, 2.2, 0),
  ]),
  Object.freeze([
    key(-1, 0, 0, 0, 0, 2.2, 0),
    key(-0.64, -0.48, -2, -1.22, -1.75, -0.95, 0.15),
    key(-0.31, -0.84, -3, -2.12, -1.06, -0.84, 0.47),
    key(-0.15, -0.3, -2, -2.28, -0.64, 0.05, 0.66),
    key(0, 1.38, 2, -1.56, -0.32, Math.PI / 2, 1),
    key(0.16, 1.58, 5, -0.97, -0.18, 2.67, 1),
    key(0.46, 1.25, 5, -0.78, -0.12, 2.78, 0.86),
    key(1, 0, 0, 0, 0, 2.2, 0),
  ]),
]);

// Fictional long-reach attack: a brief retraction, straight extension at contact,
// then return. The sweeping finisher continues to use the existing third curve.
const thrust = Object.freeze([
  key(-1, 0, 0, 0, 0, 2.2, 0),
  key(-0.55, -0.5, 1, -0.5, -1.6, 1.47, 0.42),
  key(-0.2, -0.15, 0, -1.1, -0.8, 1.52, 0.68),
  key(0, 1.15, 0.5, -1.48, -0.08, Math.PI / 2, 0.9),
  key(0.19, 1.05, 1, -1.35, -0.14, Math.PI / 2, 0.85),
  key(0.58, 0.15, 0, -0.7, -0.85, 1.65, 0.32),
  key(1, 0, 0, 0, 0, 2.2, 0),
]);

function curve(keys: readonly Key[], t: number) {
  let index = 1;
  while (index < keys.length - 1 && t > keys[index][0]) index++;
  const a = keys[index - 1],
    b = keys[index];
  const f = (t - a[0]) / (b[0] - a[0]);
  // Ease into the wind-up, cross contact at speed, settle during recovery.
  const u = a[0] === 0 ? f * (2 - f) : b[0] === 0 ? f * f : f * f * (3 - 2 * f);
  return (i: number) => a[i] + (b[i] - a[i]) * u;
}

export function combatMotion(p: Readonly<FramePose>, a: Action) {
  const side = a.view === 'side',
    back = a.view === 'back';
  const rest = side ? 2.2 : 2.35;
  if (a.action === 'guard' || a.action === 'dodge') {
    const guard = a.action === 'guard';
    const progress = a.phaseOfDefense;
    const blend = guard ? progress * progress * (3 - 2 * progress) : Math.sin(progress * Math.PI) ** 2;
    return {
      load: (guard ? -0.25 : -1.32) * blend,
      dip: (guard ? 2 : 7) * blend,
      brace: blend,
      shoulder: (guard ? (side ? -0.7 : 0.44) : 0.65) * blend,
      elbow: (guard ? (side ? -1.68 : 1.6) : -0.96) * blend,
      blade: rest + ((guard ? (side ? 0.21 : -0.72) : 1.88) - rest) * blend,
      farArm: guard ? -1.14 * blend : 0.86 * blend,
      advance: guard ? 0 : -4 * blend,
      weight: blend,
    };
  }
  if (a.action !== 'strike') return null;
  const stage = p.stage === 2 ? 2 : p.stage === 1 ? 1 : 0;
  const t = Math.max(-1, Math.min(1, p.strike ?? 0));
  const isThrust = !!weaponStage(p.weapon ? WEAPON_BY_ID[p.weapon] : null, stage).thrustWidth;
  const channel = curve(isThrust ? thrust : cuts[stage], t);
  const weight = Math.min(1, (1 + t) * 2.4, (1 - t) * 2.4);
  const axis = back ? 0 : side ? Math.PI / 2 : Math.PI;
  const facing = a.mirror ? Math.PI : axis - Math.PI / 2;
  const delta = (p.aimAngle ?? facing) - facing;
  const aim = axis + (a.mirror ? -1 : 1) * Math.max(-0.78, Math.min(0.78, Math.atan2(Math.sin(delta), Math.cos(delta))));
  const follow = channel(5) - Math.PI / 2;
  const direction = stage === 1 && !isThrust ? -1 : 1;
  return {
    load: channel(1),
    dip: channel(2),
    brace: channel(6),
    weight,
    shoulder: side ? channel(3) : back ? channel(3) * 1.6 : channel(3) * 0.25 + direction * 0.52 * channel(1),
    elbow: side ? channel(4) : back ? channel(4) * 0.67 : channel(4) * 0.48,
    blade: channel(5) + (aim - Math.PI / 2) * weight + (rest - 2.2) * (1 - weight),
    farArm: stage === 2 || isThrust ? channel(3) * 0.78 : 0.64 * channel(1) - 0.24 * weight,
    advance: side ? channel(6) * (stage === 2 ? 10 : 6) : direction * Math.sin(follow) * weight * 3,
  };
}
