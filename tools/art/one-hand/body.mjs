// Normalized strike phase. Columns: phase, pelvis advance, compression, torso,
// upper arm, forearm (absolute angles), counter-arm, scarf drag.
const cuts = [
  [
    [-1, 0, 0, 0, 3, -9, 3, 0],
    [-0.55, -53, 47, -16, 26, -105, -38, 8],
    [-0.25, -8, 41, -9, -48, -112, -5, 2],
    [0, 88, 31, 19, -79, -91, 40, -24],
    [0.18, 112, 51, 27, -57, -63, 55, -34],
    [0.48, 49, 16, 10, -19, -38, 39, -11],
    [0.78, 6, 2, 1, 9, -18, 5, 10],
    [1, 0, 0, 0, 3, -9, 3, 0],
  ],
  [
    [-1, 0, 0, 0, 3, -9, 3, 0],
    [-0.55, -47, 83, 13, 35, -23, -46, 11],
    [-0.22, 19, 71, 18, -21, -44, -21, 3],
    [0, 80, 20, 7, -65, -96, 26, -23],
    [0.22, 96, 0, -12, -110, -144, 51, -30],
    [0.42, 50, 4, -6, -94, -128, 46, -15],
    [0.72, 15, 10, 1, -27, -74, 15, 8],
    [1, 0, 0, 0, 3, -9, 3, 0],
  ],
  [
    [-1, 0, 0, 0, 3, -9, 3, 0],
    [-0.62, -61, 36, -15, -155, -239, -48, 16],
    [-0.32, -69, 2, -21, -174, -220, -87, 21],
    [-0.15, -9, 9, -12, -136, -153, -82, 12],
    [0, 107, 48, 23, -87, -92, -31, -35],
    [0.16, 145, 91, 35, -41, -48, 36, -51],
    [0.34, 133, 82, 31, -35, -43, 45, -26],
    [0.58, 70, 36, 14, -31, -42, 29, 4],
    [0.83, 13, 8, 2, 0, -26, 9, 13],
    [1, 0, 0, 0, 3, -9, 3, 0],
  ],
];
const rad = Math.PI / 180;
export function pose(keys, t) {
  const j = keys.findIndex((k) => k[0] >= t);
  if (j <= 0) return keys[j === 0 ? 0 : keys.length - 1];
  const a = keys[j - 1],
    b = keys[j],
    u = (t - a[0]) / (b[0] - a[0]);
  // Shared tangents carry velocity through contact and stop only at reversals.
  function slope(k, i) {
    if (!k || k === keys.length - 1) return 0;
    const l = keys[k - 1], m = keys[k], r = keys[k + 1];
    const x = (m[i] - l[i]) / (m[0] - l[0]), y = (r[i] - m[i]) / (r[0] - m[0]);
    return x * y <= 0 ? 0 : 2 * x * y / (x + y);
  }
  return a.map((v, i) => v + (b[i] - v) * u * u * (3 - 2 * u) +
    (b[0] - a[0]) * u * (1 - u) * ((1 - u) * slope(j - 1, i) - u * slope(j, i)));
}

// Distances in leg lengths, rotations in radians. No texture, rig or actor identifiers.
function sample(stage, t) {
  const keys = cuts[stage];
  const envelope = Math.sin(Math.PI * (t + 1) / 2);
  const [, x, y] = pose(keys, t + 0.085 * envelope);
  const [, , , pitch, upper, lower, off] = pose(keys, t);
  const drag = pose(keys, t - 0.09 * envelope)[7];
  const reach = Math.min(1, (1 + t) * 2.7, (1 - t) * 2);
  const step = Math.min(1, Math.max(0, (t + 0.53) / 0.46), Math.max(0, (1 - t) / 0.5));
  const plant = step * step * (3 - 2 * step);
  const sweep = (stage === 1 ? -1 : 1) * Math.sin(Math.PI * t) * reach;
  return {
    x: x / 336, y: y / 336, pitch: pitch * rad, drag: drag * rad,
    arm: (upper - 3 - pitch) * rad, elbow: (lower - upper + 12) * rad,
    off: (off - 3 - pitch) * rad, bend: -15 * reach * rad,
    stride: [0.53, 0.43, 0.67][stage] * plant, lift: 0.115 * Math.sin(plant * Math.PI),
    shift: (stage === 1 ? -1 : 1) * x / 650,
    roll: pitch * (stage === 1 ? -0.62 : 0.62) * rad,
    frontArm: (-35 * reach + 48 * sweep) * rad, frontElbow: (24 * reach + 24 * sweep) * rad,
    frontOff: (32 * reach - 20 * sweep) * rad, open: reach * (stage === 2 ? 13 : 8) * rad,
  };
}

export const swordBody = cuts.map((_, stage) =>
  Array.from({ length: 21 }, (_, i) => {
    const pose = sample(stage, (i - 10) / 10);
    return Object.fromEntries(Object.entries(pose).map(([k, v]) => [k, +v.toFixed(6)]));
  }),
);
