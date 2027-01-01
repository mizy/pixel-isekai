import {weaponPose} from '../../data';
import type { FramePose, sampleAction } from '../transitions/action';
import { ACTION_SAMPLING, WEAPON_BY_ID, weaponStage } from '../../data';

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
    key(-0.52, -0.62, 2, 0.36, -1.83, 0.88, 0.13),
    key(-0.25, -0.17, 1, -0.76, -1.12, 1.05, 0.32),
    key(0, 0.86, 1, -1.42, -0.23, Math.PI / 2, 0.72),
    key(0.19, 1, 2, -1.17, -0.19, 2.12, 0.7),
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
// then return. The finisher uses the broader sweep below.
const thrust = Object.freeze([
  key(-1, 0, 0, 0, 0, 2.2, 0),
  key(-0.55, -0.5, 1, -0.5, -1.6, 1.47, 0.42),
  key(-0.2, -0.15, 0, -1.1, -0.8, 1.52, 0.68),
  key(0, 1.15, 0.5, -1.48, -0.08, Math.PI / 2, 0.9),
  key(0.19, 1.05, 1, -1.35, -0.14, Math.PI / 2, 0.85),
  key(0.58, 0.15, 0, -0.7, -0.85, 1.65, 0.32),
  key(1, 0, 0, 0, 0, 2.2, 0),
]);

// Keep an identical rest key on both sides so a standalone clip can also be chained.
const restKey = (phase: number) => key(phase, 0, 0, 0, 0, 2.2, 0);
const track = (...middle: Key[]) => Object.freeze([restKey(-1), ...middle, restKey(1)]);
const forward = Math.PI / 2;
// The three passes meet the same attack axis. Their height, shoulder lead and
// velocities on either side of contact distinguish the cut, lift and drop.
const crescent = Object.freeze([
  track(
    key(-.64,-.73,3,.63,-1.85,-.25,.09),
    key(-.38,-.49,4,.31,-1.75,.14,.32),
    key(-.14,.45,2,-1.02,-.81,.85,.77),
    key(0,1.18,1,-1.72,-.19,forward,.94),
    key(.16,1.34,4,-1.04,-.19,2.48,1),
    key(.41,.89,5,-.35,-.49,3.08,.93),
    key(.78,.19,2,.03,-.39,2.74,.3),
  ),
  track(
    key(-.64,-.68,7,.52,-.65,3.52,.25),
    key(-.29,-.28,9,.12,-.54,3.12,.48),
    key(-.12,.21,8,-.6,-.38,2.45,.75),
    key(0,.79,4,-1.07,-.23,forward,.95),
    key(.14,.94,-3,-2.24,-.62,-.16,1),
    key(.35,.41,-4,-2.43,-.86,-.71,.93),
    key(.6,-.14,-1,-1.51,-1.39,-.4,.64),
    key(.82,-.1,0,-.45,-1.22,.88,.2),
  ),
  track(
    key(-.74,-.38,3,-.83,-1.67,.29,.11),
    key(-.5,-.93,-3,-2.17,-1.08,-1.14,.28),
    key(-.29,-1.03,-4,-2.38,-.91,-1.25,.41),
    key(-.12,-.17,-2,-2.48,-.46,-.14,.76),
    key(0,1.56,4,-1.65,-.38,forward,1),
    key(.09,1.8,8,-.88,-.13,2.74,1),
    key(.27,1.59,9,-.65,-.21,2.92,1),
    key(.56,.91,7,-.48,-.46,2.78,.88),
    key(.81,.17,1,-.18,-.54,2.38,.25),
  ),
]);
const spearReturn = track(
  key(-.62, -.64, 4, .16, -1.75, 2.14, .3),
  key(-.23, -.27, 3, -.46, -1.26, 1.88, .58),
  key(0, 1.32, -1, -1.83, .02, forward, 1),
  key(.2, .81, -2, -1.94, -.24, 1.22, .9),
  key(.65, -.26, 1, -.51, -1.3, 1.35, .32),
);
const spearSweep = track(
  key(-.6,-.74,2,.55,-1.45,2.6,.25),key(-.22,-.28,4,-.43,-1.06,2,.7),
  key(0,1.2,1,-1.55,-.1,forward,1),key(.24,1.12,-1,-1.9,-.27,.55,.85),
  key(.59,.28,1,-1.1,-1,.74,.48),
);
const pole = Object.freeze([
  track(key(-.54,-.7,3,.37,-1.14,3.25,.22),key(0,.95,2,-1.28,-.31,forward,.8),
    key(.27,1.05,-1,-1.98,-.4,.34,.86),key(.6,.28,-1,-1.22,-.65,.52,.5)),
  track(key(-.55,-.35,-1,-1.8,-1.1,-.64,.32),key(0,.75,3,-1.3,-.17,forward,.68),
    key(.25,.89,5,-.94,-.15,2.42,.8),key(.67,-.36,3,.06,-.75,3.36,.23)),
  track(key(-.65,-.95,4,.76,-.36,4.9,.5),key(-.28,-.45,6,.39,-.88,3.84,.8),
    key(0,1.37,3,-1.6,-.18,forward,1),key(.24,1.25,0,-2.34,-.21,-.85,.95),
    key(.5,.4,-2,-2.6,-.37,-1.4,.7),key(.77,-.2,2,-.98,-.77,1.03,.4)),
]);
const boxing = Object.freeze([
  track(key(-.54,-.21,1,-.25,-2.3,.38,.16),key(0,.84,0,-1.61,-.07,forward,.68),
    key(.16,.75,0,-1.49,-.17,1.6,.65),key(.52,-.11,2,-.34,-2.33,.51,.22)),
  track(key(-.53,-.65,3,.51,-1.76,2.84,.3),key(0,1,1,-1.12,-.89,forward,.86),
    key(.26,.89,-1,-1.75,-1.32,.64,.7),key(.64,.05,1,-.78,-1.95,.38,.31)),
  track(key(-.55,-.58,7,.26,-.57,2.77,.43),key(-.2,.25,6,-.44,-.57,2.21,.75),
    key(0,1.04,0,-1.22,-.95,forward,1),key(.18,.84,-5,-2.47,-.75,.22,.92),
    key(.47,.29,-3,-2.2,-1.15,.16,.74),key(.73,-.18,2,-.45,-2.14,.63,.32)),
]);
// The bow texture is upright. Turn the local shooting axis, not the long side of the bow.
const archery = Object.freeze([0,1,2].map(i=>track(
  key(-.68,-.17, i===1 ? 5 : 1,-1.08,-.42,1.3,.38),
  key(-.21,-.42-i*.11,i===1 ? 4 : -i,-1.46,-.1,forward,.72),
  key(0,.08,i===1 ? 3 : -i,-1.5,-.07,forward,.84),
  key(.22,-.26-i*.1,0,-1.74,-.11,1.4-i*.07,.76),
  key(.58,-.12,1,-1,-.41,1.72,.46),
)));
const channelSpell = track(
  key(-.56,-.5,3,-.42,-1.34,-.1,.24),
  key(-.21,-.32,-2,-1.48,-1.17,.1,.52),
  key(0,.92,1,-1.5,-.14,1.32,.92),
  key(.19,1.1,2,-1.36,-.1,1.54,1),
  key(.56,.23,-1,-1.1,-.8,.86,.52),
);

const icePlant = track(
  key(-.62,-.42,-2,-1.48,-.97,-.42,.35),
  key(-.3,-.4,-4,-2.16,-.47,.2,.54),
  key(0,.85,5,-.72,-.17,2.96,.93),
  key(.22,.98,6,-.59,-.14,3.06,1),
  key(.7,.11,1,-.96,-.21,2.34,.47),
);

function curve(keys: readonly Key[], t: number) {
  let index = 1;
  while (index < keys.length - 1 && t > keys[index][0]) index++;
  const a = keys[index - 1],
    b = keys[index];
  const f = (t - a[0]) / (b[0] - a[0]);
  // Monotone Hermite tangents preserve velocity through the contact key without
  // overshooting at a reversal or pausing at every intermediate key.
  function tangent(k: number, i: number) {
    if (k === 0 || k === keys.length - 1) return 0;
    const l=keys[k-1], m=keys[k], r=keys[k+1];
    const u=(m[i]-l[i])/(m[0]-l[0]), v=(r[i]-m[i])/(r[0]-m[0]);
    return u*v<=0 ? 0 : 2*u*v/(u+v);
  }
  return (i: number) => a[i]+(b[i]-a[i])*f*f*(3-2*f)
    +(b[0]-a[0])*f*(1-f)*((1-f)*tangent(index-1,i)-f*tangent(index,i));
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
      farBend: undefined,
      farArm: guard ? -1.14 * blend : 0.86 * blend,
      advance: guard ? 0 : -4 * blend,
      weight: blend,
    };
  }
  const casting = a.action === 'cast' && p.starStaff;
  if (a.action !== 'strike' && !casting) return null;
  const stage = p.stage === 2 ? 2 : p.stage === 1 ? 1 : 0;
  const split = ACTION_SAMPLING.castWindup;
  const t = casting ? (a.cast-split)/(a.cast<split?split:1-split) : Math.max(-1, Math.min(1, p.strike ?? 0));
  const family = casting ? undefined : p.weapon && WEAPON_BY_ID[p.weapon]?.family;
  const isThrust = !casting && !!weaponStage(p.weapon ? WEAPON_BY_ID[p.weapon] : null, stage).thrustWidth;
  const keys = casting ? (p.starStaff==="ice" ? icePlant : channelSpell) : family==='fist' ? boxing[stage] : family==='staff' ? pole[stage]
    : family==='bow' ? archery[stage] : isThrust ? (stage===1?spearReturn:thrust) : family==="spear" ? spearSweep
    : weaponPose(p.weapon).style==='crescent' && p.swordForm==='crescent' ? crescent[stage] : cuts[stage];
  const channel = curve(keys, t);
  const weight = Math.min(1, (1 + t) * 2.4, (1 - t) * 2.4);
  const axis = back ? 0 : side ? Math.PI / 2 : Math.PI;
  const facing = a.mirror ? Math.PI : axis - Math.PI / 2;
  const delta = (p.aimAngle ?? facing) - facing;
  const aim = axis + (a.mirror ? -1 : 1) * Math.max(-Math.PI / 2, Math.min(Math.PI / 2, Math.atan2(Math.sin(delta), Math.cos(delta))));
  const follow = channel(5) - Math.PI / 2;
  const direction = stage === 1 && !isThrust && !casting ? -1 : 1;
  const draw = family==='bow' ? Math.min(1, (t+1)*2, Math.max(0,1-t*4)) : 0;
  const foot = casting ? 10 : family==='bow' ? 6 : stage===2 ? 18 : 14;
  const dual = weaponPose(p.weapon).grip==='paired' && !casting;
  return {
    load: channel(1),
    dip: channel(2),
    brace: channel(6),
    weight,
    shoulder: side ? channel(3) : back ? channel(3) * 1.6 : channel(3) * 0.25 + direction * 0.52 * channel(1),
    elbow: side ? channel(4) : back ? channel(4) * 0.67 : channel(4) * 0.48,
    blade: channel(5) - (family==="bow" ? forward : 0) + (casting && p.starStaff==="ice" ? 0 : aim - Math.PI / 2) * weight + (rest - 2.2) * (1 - weight),
    farArm: dual ? (stage===1 ? -1.73 : -.82)*weight + .54*channel(1) : family==='bow' ? -1.45*weight+1.92*draw : family==='fist' ? -.34*weight :
      casting || family==='staff' || stage === 2 || isThrust ? channel(3) * 0.78 : 0.64 * channel(1) - 0.24 * weight,
    farBend: family==='bow' ? -2.36*draw : family==='fist' ? -2.28*weight : undefined,
    advance: side ? channel(6) * foot : direction * Math.sin(follow) * weight * 3,
  };
}
