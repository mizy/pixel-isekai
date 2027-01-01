// 基础动作数据与八向采样：双手刀剑统一斜架，共用动作按角色比例重定向。
import { REFERENCE_HEIGHT, resolveAssetTemplate } from '../../../weapons/swords/two-handed.mjs';
import { blendPose, scaleMods, seamWeight } from './jump-seam.mjs';
import { solveTwoHandedPose } from './rig.mjs';

const DEPTH = 0.34;
const TAU = Math.PI * 2;
const JUMP_APEX_RATIO = 0.42;

const FORWARD_TABLE = Object.freeze({
  s: [0, 1],
  se: [Math.SQRT1_2, Math.SQRT1_2],
  e: [1, 0],
  ne: [Math.SQRT1_2, -Math.SQRT1_2],
  n: [0, -1],
  nw: [-Math.SQRT1_2, -Math.SQRT1_2],
  w: [-1, 0],
  sw: [-Math.SQRT1_2, Math.SQRT1_2],
});

export const DIRECTIONS = Object.freeze(Object.keys(FORWARD_TABLE));

const DIRECTION_META = Object.freeze(
  Object.fromEntries(
    DIRECTIONS.map((id) => {
      const [fx, fz] = FORWARD_TABLE[id];
      const forward = Object.freeze({ x: fx, z: fz });
      const right = Object.freeze({ x: -fz, z: fx });
      const view = fz > 0.5 ? 'front' : fz < -0.5 ? 'back' : 'side';
      const mirror = fx < -1e-6;
      const mainNear = right.z >= 0;
      const weaponPass = view === 'back' || (view === 'side' && right.z < -0.25)
        ? 'behind-torso'
        : 'front-torso';
      const mainSide = right.x < -0.25 ? 'left' : right.x > 0.25 ? 'right' : 'depth';
      return [
        id,
        Object.freeze({
          id,
          forward,
          right,
          view,
          mirror,
          mainNear,
          mainDepth: right.z,
          mainSide,
          weaponPass,
          occlusion: Object.freeze({
            weaponPass,
            mainHand: mainNear ? 'near' : 'far',
            offHand: mainNear ? 'far' : 'near',
            mainSide,
            layerOrder: 'asset-source-order',
          }),
        }),
      ];
    }),
  ),
);

export function getDirection(directionId) {
  const meta = DIRECTION_META[directionId];
  if (!meta) throw new RangeError(`unknown direction: ${String(directionId)}`);
  return meta;
}

export function listDirections() {
  return Object.freeze(DIRECTIONS.map((id) => DIRECTION_META[id]));
}

export const DEFAULT_PROPORTIONS = Object.freeze({
  hipHeight: 0.46,
  shoulderHeight: 0.72,
  headHeight: 0.93,
  shoulderHalfWidth: 0.125,
  hipHalfWidth: 0.085,
  upperArm: 0.21,
  foreArm: 0.20,
  footLead: Object.freeze({ r: -0.10, f: 0.15 }),
  footRear: Object.freeze({ r: 0.11, f: -0.11 }),
});

export const BASE_ACTIONS = Object.freeze({
  idle: Object.freeze({ duration: 1.6, loop: true }),
  guard: Object.freeze({ duration: 1.8, loop: true }),
  run: Object.freeze({ duration: 0.64, loop: true }),
  sprint: Object.freeze({ duration: 0.50, loop: true }),
  turn: Object.freeze({ duration: 0.72, loop: false }),
  jumpStart: Object.freeze({ duration: 0.24, loop: false }),
  airborne: Object.freeze({ duration: 0.56, loop: false }),
  land: Object.freeze({ duration: 0.28, loop: false }),
  recover: Object.freeze({ duration: 0.36, loop: false }),
});

export const ACTION_NAMES = Object.freeze(Object.keys(BASE_ACTIONS));

function jumpPhaseFor(action, phase) {
  if (action === 'jumpStart') return 0;
  if (action === 'airborne') return phase;
  if (action === 'land') return 1;
  return undefined;
}

const SHARED_POSES = Object.freeze({
    idle: Object.freeze({ grip: { r: 0.14, f: 0.18, u: 0.51 }, blade: { r: 0.56, f: 0.66, u: 0.74 }, crouch: 0.005, lean: 0.008 }),
    guard: Object.freeze({ grip: { r: 0.14, f: 0.21, u: 0.53 }, blade: { r: 0.58, f: 0.69, u: 0.68 }, crouch: 0.018, lean: 0.015 }),
    run: Object.freeze({ grip: { r: 0.13, f: 0.10, u: 0.56 }, blade: { r: -0.16, f: -0.30, u: 0.94 }, crouch: 0.012, lean: 0.035 }),
    sprint: Object.freeze({ grip: { r: 0.14, f: 0.12, u: 0.53 }, blade: { r: -0.10, f: -0.48, u: 0.87 }, crouch: 0.02, lean: 0.06 }),
    turn: Object.freeze({ grip: { r: 0.11, f: 0.15, u: 0.60 }, blade: { r: -0.42, f: 0.34, u: 0.84 }, crouch: 0.015, lean: 0.01 }),
    jumpStart: Object.freeze({ grip: { r: 0.14, f: 0.18, u: 0.51 }, blade: { r: -0.34, f: 0.30, u: 0.89 }, crouch: 0.03, lean: 0.01 }),
    airborne: Object.freeze({ grip: { r: 0.10, f: 0.14, u: 0.62 }, blade: { r: -0.40, f: 0.32, u: 0.86 }, crouch: 0, lean: 0 }),
    land: Object.freeze({ grip: { r: 0.11, f: 0.16, u: 0.56 }, blade: { r: -0.40, f: 0.34, u: 0.85 }, crouch: 0.02, lean: 0.01 }),
    recover: Object.freeze({ grip: { r: 0.11, f: 0.16, u: 0.60 }, blade: { r: -0.44, f: 0.36, u: 0.82 }, crouch: 0.015, lean: 0.012 }),
});

export function retargetProportions(height = REFERENCE_HEIGHT, overrides = {}) {
  if (!Number.isFinite(height) || height <= 0) {
    throw new RangeError('height must be a positive finite number');
  }
  const merged = { ...DEFAULT_PROPORTIONS, ...overrides };
  for (const key of [
    'hipHeight',
    'shoulderHeight',
    'headHeight',
    'shoulderHalfWidth',
    'hipHalfWidth',
    'upperArm',
    'foreArm',
  ]) {
    if (!Number.isFinite(merged[key]) || merged[key] <= 0) {
      throw new RangeError(`invalid proportion: ${key}`);
    }
  }
  for (const foot of ['footLead', 'footRear']) {
    const entry = merged[foot];
    if (!entry || !Number.isFinite(entry.r) || !Number.isFinite(entry.f)) {
      throw new RangeError(`invalid proportion: ${foot}`);
    }
  }
  return { height, proportions: merged };
}

function yawLocal(point, yaw) {
  const u = point.u ?? 0;
  if (!yaw) return { r: point.r, f: point.f, u };
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    r: point.r * c - point.f * s,
    f: point.r * s + point.f * c,
    u,
  };
}

function projectLocal(direction, point, origin) {
  const X = point.r * direction.right.x + point.f * direction.forward.x;
  const Z = point.r * direction.right.z + point.f * direction.forward.z;
  return { x: origin.x + X, y: origin.y - (point.u ?? 0) + DEPTH * Z };
}

function actionMods(action, p, H, jumpPhase) {
  const mods = {
    bodyRise: 0,
    crouch: 0,
    lean: 0,
    twist: 0,
    hipTwist: 0,
    grip: { r: 0, f: 0, u: 0 },
    blade: { r: 0, f: 0, u: 0 },
    bladeYaw: 0,
    feet: { left: { r: 0, f: 0, u: 0 }, right: { r: 0, f: 0, u: 0 } },
    support: 'both',
  };
  const jumpRise = jumpPhase === undefined || jumpPhase === 1
    ? 0
    : JUMP_APEX_RATIO * H * Math.sin(Math.PI * jumpPhase);
  switch (action) {
    case 'idle': {
      const b = Math.sin(p * TAU);
      mods.grip.u = 0.006 * H * b;
      mods.lean = 0.004 * H * Math.sin(p * TAU + 0.5);
      mods.crouch = 0.003 * H * (0.5 - 0.5 * Math.cos(p * TAU));
      break;
    }
    case 'guard': {
      const b = Math.sin(p * TAU);
      mods.grip.u = 0.004 * H * b;
      mods.crouch = 0.003 * H * (0.5 - 0.5 * Math.cos(p * TAU));
      mods.blade.u = 0.02 * b;
      break;
    }
    case 'run':
    case 'sprint': {
      const fast = action === 'sprint';
      const s = Math.sin(p * TAU);
      const swingPhase = p < 0.5 ? 'right' : 'left';
      const u = p < 0.5 ? p * 2 : (p - 0.5) * 2;
      const arc = Math.sin(Math.PI * u);
      mods.twist = (fast ? 0.36 : 0.28) * s;
      mods.hipTwist = -(fast ? 0.32 : 0.25) * s;
      mods.crouch = (fast ? 0.014 : 0.010) * H * Math.abs(s);
      mods.lean = (fast ? 0.045 : 0.022) * H;
      mods.grip.u = -(fast ? 0.010 : 0.006) * H * Math.abs(s);
      mods.bladeYaw = (fast ? 0.14 : 0.10) * s;
      mods.feet[swingPhase].u = (fast ? 0.11 : 0.075) * H * arc;
      mods.feet[swingPhase].f = (fast ? 0.13 : 0.085) * H * arc;
      mods.support = p < 0.5 ? 'left' : 'right';
      break;
    }
    case 'turn': {
      const s = Math.sin(Math.PI * p);
      mods.twist = 0.62 * s;
      mods.hipTwist = -0.30 * s;
      mods.crouch = 0.012 * H * s;
      mods.lean = 0.010 * H * s;
      mods.grip.u = -0.010 * H * s;
      mods.bladeYaw = -0.30 * Math.sin(Math.PI * Math.min(1, p + 0.18)) + 0.15 * s;
      mods.feet.right.u = 0.065 * H * s * s;
      mods.feet.right.f = 0.040 * H * s;
      mods.feet.right.r = -0.020 * H * s;
      mods.support = 'left';
      break;
    }
    case 'jumpStart': {
      const s = Math.sin(Math.PI * p);
      mods.crouch = 0.070 * H * s;
      mods.bodyRise = jumpRise;
      mods.grip.u = -0.012 * H * s;
      mods.blade.u = 0.06 * s;
      mods.support = p < 0.65 ? 'both' : 'none';
      break;
    }
    case 'airborne': {
      const s = p === 1 ? 0 : Math.sin(Math.PI * p);
      mods.bodyRise = jumpRise;
      mods.crouch = 0.010 * H * s;
      mods.grip.u = -0.010 * H * s;
      mods.blade.u = 0.14 * s;
      const lift = mods.bodyRise + 0.055 * H * s;
      mods.feet.left.u = lift;
      mods.feet.right.u = lift;
      mods.feet.left.f = -0.025 * H * s;
      mods.feet.right.f = -0.035 * H * s;
      mods.support = 'none';
      break;
    }
    case 'land': {
      const impact = Math.pow(1 - p, 1.8);
      const s = Math.sin(Math.PI * p);
      mods.bodyRise = jumpRise;
      mods.crouch = 0.085 * H * impact;
      mods.lean = 0.018 * H * impact;
      mods.grip.u = -0.010 * H * impact;
      mods.blade.u = -0.16 * s;
      mods.blade.f = 0.05 * s;
      mods.support = 'both';
      break;
    }
    case 'recover': {
      const s = Math.sin(Math.PI * p);
      const rem = 1 - p;
      mods.crouch = 0.020 * H * s * rem;
      mods.lean = 0.008 * H * s;
      mods.grip.u = -0.006 * H * s;
      mods.blade.u = -0.06 * Math.sin(TAU * p) * rem;
      mods.support = 'both';
      break;
    }
    default:
      throw new RangeError(`unknown base action: ${String(action)}`);
  }
  return mods;
}

export function sampleBasicMotion(options = {}) {
  const { asset, template, templateId } = resolveAssetTemplate(options.assetId, options.templateId);
  const action = options.action ?? 'guard';
  const actionDef = BASE_ACTIONS[action];
  if (!actionDef) throw new RangeError(`unknown base action: ${String(action)}`);
  const directionId = options.direction ?? 's';
  const dir = getDirection(directionId);
  const height = options.characterHeight === undefined ? REFERENCE_HEIGHT : options.characterHeight;
  const { proportions: prop } = retargetProportions(height, options.proportions ?? {});
  const H = height;
  const origin = { x: options.origin?.x ?? 0, y: options.origin?.y ?? 0 };
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) {
    throw new RangeError('origin must be finite');
  }
  let rawPhase;
  if (options.phase !== undefined) {
    if (!Number.isFinite(options.phase)) throw new RangeError('phase must be finite');
    rawPhase = options.phase;
  } else {
    const t = options.time === undefined ? 0 : options.time;
    if (!Number.isFinite(t)) throw new RangeError('time must be finite');
    rawPhase = t / actionDef.duration;
  }
  const phase = actionDef.loop ? ((rawPhase % 1) + 1) % 1 : Math.min(1, Math.max(0, rawPhase));
  const time = phase * actionDef.duration;
  const jumpPhase = jumpPhaseFor(action, phase);
  const seam = seamWeight(action, phase);
  const sourcePose = SHARED_POSES[action];
  if (!sourcePose) throw new RangeError(`stance missing for ${templateId}/${action}`);
  const base = action === 'jumpStart'
    ? blendPose(sourcePose, SHARED_POSES.airborne, seam)
    : action === 'land'
      ? blendPose(SHARED_POSES.airborne, sourcePose, seam)
      : sourcePose;
  const rawMods = actionMods(action, phase, H, jumpPhase);
  const mods = action === 'jumpStart'
    ? scaleMods(rawMods, 1 - seam, rawMods.support)
    : action === 'land'
      ? scaleMods(rawMods, seam, phase === 0 ? 'none' : rawMods.support)
      : rawMods;
  const totalCrouch = base.crouch * H + mods.crouch;
  const lean = base.lean * H + mods.lean;
  const bodyRise = mods.bodyRise;
  const shoulderU = prop.shoulderHeight * H + bodyRise - totalCrouch;
  const hw = prop.shoulderHalfWidth * H;
  const hipHw = prop.hipHalfWidth * H;

  const mainShoulderLocal = { ...yawLocal({ r: hw, f: lean }, mods.twist), u: shoulderU };
  const offShoulderLocal = { ...yawLocal({ r: -hw, f: lean }, mods.twist), u: shoulderU };
  const rawMainShoulder = projectLocal(dir, mainShoulderLocal, origin);
  const rawOffShoulder = projectLocal(dir, offShoulderLocal, origin);

  const hipU = prop.hipHeight * H + bodyRise - totalCrouch * 0.85;
  const hipCenter = { ...yawLocal({ r: 0, f: lean * 0.35 }, mods.hipTwist), u: hipU };
  const hips = {
    left: projectLocal(dir, { ...yawLocal({ r: -hipHw, f: lean * 0.35 }, mods.hipTwist), u: hipU }, origin),
    right: projectLocal(dir, { ...yawLocal({ r: hipHw, f: lean * 0.35 }, mods.hipTwist), u: hipU }, origin),
    center: projectLocal(dir, hipCenter, origin),
  };
  const head = projectLocal(
    dir,
    { r: 0, f: lean * 0.9, u: prop.headHeight * H + bodyRise - totalCrouch },
    origin,
  );

  const footLocal = {
    left: {
      r: prop.footLead.r * H + mods.feet.left.r,
      f: prop.footLead.f * H + mods.feet.left.f,
      u: mods.feet.left.u,
    },
    right: {
      r: prop.footRear.r * H + mods.feet.right.r,
      f: prop.footRear.f * H + mods.feet.right.f,
      u: mods.feet.right.u,
    },
  };
  const feet = {
    left: projectLocal(dir, footLocal.left, origin),
    right: projectLocal(dir, footLocal.right, origin),
  };

  const gripBase = {
    r: base.grip.r * H,
    f: base.grip.f * H,
    u: base.grip.u * H + bodyRise - totalCrouch + mods.grip.u,
  };
  const gripLocal = yawLocal(gripBase, mods.twist);
  const gripWorld = projectLocal(dir, gripLocal, origin);
  const clearFace = directionId === 'se' && (action === 'guard' || action === 'idle');
  const frontGuard = directionId === "s" && (action === "guard" || action === "idle");
  if (frontGuard) gripWorld.x = 2*origin.x - gripWorld.x;
  if (clearFace) gripWorld.x += H * .08;

  const bladeRaw = {
    r: base.blade.r + mods.blade.r,
    f: base.blade.f + mods.blade.f,
    u: base.blade.u + mods.blade.u,
  };
  const bladeLocal = yawLocal(bladeRaw, mods.twist + mods.bladeYaw);
  let sx = bladeLocal.r * dir.right.x + bladeLocal.f * dir.forward.x;
  let sy = -bladeLocal.u + DEPTH * (bladeLocal.r * dir.right.z + bladeLocal.f * dir.forward.z);
  if (frontGuard) sx = -sx;
  if (clearFace) sx += .51;
  let slen = Math.hypot(sx, sy);
  if (slen < 1e-3) {
    sx = 0;
    sy = -1;
    slen = 1;
  }
  sx /= slen;
  sy /= slen;
  const angle = Math.atan2(sx, -sy);

  const rig = solveTwoHandedPose({
    asset,
    shoulders: { main: rawMainShoulder, off: rawOffShoulder },
    arm: { upper: prop.upperArm * H, fore: prop.foreArm * H },
    weapon: { x: gripWorld.x, y: gripWorld.y, angle },
    height: H,
    unit: options.unit ?? 1,
    torsoLimit: options.torsoLimit,
    sources: options.sources,
  });

  const planted = mods.support === 'both'
    ? ['left', 'right']
    : mods.support === 'none'
      ? []
      : [mods.support];

  const shadowLocal = {
    r: ((prop.footLead.r + prop.footRear.r) * 0.5) * H,
    f: ((prop.footLead.f + prop.footRear.f) * 0.5) * H,
    u: 0,
  };
  const ground = projectLocal(dir, shadowLocal, origin);
  const liftRatio = Math.min(1, Math.max(0, bodyRise / (JUMP_APEX_RATIO * H)));
  const shadow = {
    x: ground.x,
    y: ground.y,
    rx: 0.25 * H * (1 - 0.30 * liftRatio),
    ry: 0.10 * H * (1 - 0.30 * liftRatio),
    alpha: 0.24 - 0.10 * liftRatio,
  };

  return Object.freeze({
    assetId: asset.id,
    templateId,
    template,
    asset,
    action,
    direction: directionId,
    view: dir.view,
    mirror: dir.mirror,
    stance: 'diagonal',
    occlusion: dir.occlusion,
    phase,
    jumpPhase,
    time,
    duration: actionDef.duration,
    looping: actionDef.loop,
    height: H,
    origin: Object.freeze({ ...origin }),
    root: Object.freeze({ x: origin.x, y: origin.y, rise: bodyRise }),
    anchors: Object.freeze({
      shoulders: rig.shoulders,
      rawShoulders: Object.freeze({ main: rawMainShoulder, off: rawOffShoulder }),
      hips: Object.freeze(hips),
      head,
      feet: Object.freeze(feet),
      support: mods.support,
      planted: Object.freeze(planted),
    }),
    weaponTarget: Object.freeze({
      x: gripWorld.x,
      y: gripWorld.y,
      angle,
      localDir: Object.freeze(bladeLocal),
    }),
    rig,
    layers: rig.layers,
    joints: rig.joints,
    weapon: rig.weapon,
    hands: rig.hands,
    tip: rig.weapon.tip,
    errors: rig.errors,
    adjustments: rig.adjustments,
    gripError: rig.errors.maxGripError,
    shadow: Object.freeze(shadow),
    jumpApex: JUMP_APEX_RATIO * H,
  });
}

export function sampleEightDirections(options = {}) {
  return Object.freeze(
    DIRECTIONS.map((direction) => sampleBasicMotion({ ...options, direction })),
  );
}
