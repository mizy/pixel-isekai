// tools/workbench/live/two-handed/jump-seam.mjs
export const JUMP_SEAM = 0.3;

const clamp = (value) => Math.min(1, Math.max(0, value));
const smooth = (value) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const mix = (from, to, weight) => {
  if (weight <= 0) return from;
  if (weight >= 1) return to;
  return from + (to - from) * weight;
};

export function seamWeight(action, phase) {
  if (action === 'jumpStart') return smooth((phase - (1 - JUMP_SEAM)) / JUMP_SEAM);
  if (action === 'land') return smooth(phase / JUMP_SEAM);
  return 1;
}

export function blendPose(from, to, weight) {
  if (weight <= 0) return from;
  if (weight >= 1) return to;
  const vector = (a, b) => ({
    r: mix(a.r, b.r, weight),
    f: mix(a.f, b.f, weight),
    u: mix(a.u, b.u, weight),
  });
  return {
    grip: vector(from.grip, to.grip),
    blade: vector(from.blade, to.blade),
    crouch: mix(from.crouch, to.crouch, weight),
    lean: mix(from.lean, to.lean, weight),
  };
}

export function scaleMods(mods, factor, support) {
  if (factor === 1) return support === mods.support ? mods : { ...mods, support };
  const vector = (v) => ({ r: v.r * factor, f: v.f * factor, u: v.u * factor });
  return {
    ...mods,
    bodyRise: mods.bodyRise * factor,
    crouch: mods.crouch * factor,
    lean: mods.lean * factor,
    twist: mods.twist * factor,
    hipTwist: mods.hipTwist * factor,
    grip: vector(mods.grip),
    blade: vector(mods.blade),
    bladeYaw: mods.bladeYaw * factor,
    feet: {
      left: vector(mods.feet.left),
      right: vector(mods.feet.right),
    },
    support,
  };
}
