import { gaitFor } from '../../../../../art-source/animation/locomotion/gaits.mjs';
import {
  axis,
  directions,
} from '../../../../../art-source/characters/references/profiles/standards/registry.mjs';
const rad = Math.PI / 180;
const wave = (t) => Math.sin(2 * Math.PI * t);
const wrap = (t) => t - Math.floor(t);
const round = (n) => Math.round(n * 1000) / 1000;
export const actions = ['run', 'walk', 'idle'];
// One leg from heel strike through compression, push-off, recovery and next reach.
// Forward ankle displacement, lift, foot pitch. Units are relative to the M0 rig.
const keys = {
  run: [
    [0, 108, 0, 0],
    [0.14, 4, 0, 0],
    [0.28, -100, 0, 0],
    [0.39, -152, 58, 23],
    [0.52, -139, 121, 44],
    [0.64, -41, 131, 29],
    [0.78, 104, 89, 7],
    [0.9, 151, 43, -8],
    [1, 108, 0, 0],
  ],
  walk: [
    [0, 73, 0, 0],
    [0.5, -73, 0, 0],
    [0.63, -86, 22, 17],
    [0.77, 0, 40, 10],
    [0.91, 67, 20, -4],
    [1, 73, 0, 0],
  ],
};
function ankle(action, q) {
  if (action === 'idle') return [0, 0, 0];
  const seq = keys[action],
    j = seq.findIndex((row) => row[0] > q),
    a = seq[j - 1],
    b = seq[j];
  const t = (q - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, i) => v + (b[i + 1] - v) * t);
}
function point(a, b, angle = 0, sy = 1, sx = 1) {
  return { a, b, angle, sy, sx };
}
function move({ a, b, angle, sx, sy }, v) {
  const x = (v[0] - a[0]) * sx,
    y = (v[1] - a[1]) * sy;
  return [b[0] + x * Math.cos(angle) - y * Math.sin(angle), b[1] + y * Math.cos(angle) + x * Math.sin(angle)];
}
function link(a, b, u, v) {
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const angle = (a, b) => Math.atan2(a[0] - b[0], b[1] - a[1]);
  return point(a, u, angle(u, v) - angle(a, b), len(u, v) / len(a, b));
}
export function pose(rig, dir, action, t, fitted = false) {
  const bones = rig.views[dir].bones,
    at = (k) => bones[k].xy;
  const theta = (directions.indexOf(dir) * Math.PI) / 4,
    s = Math.sin(theta),
    c = Math.cos(theta);
  const gait = gaitFor(rig.spec.id),
    run = action === 'run',
    idle = action === 'idle';
  const diagonal = dir === 'se' && gait.diagonalReach;
  const weight = idle ? 0 : run ? 1 : 0.53,
    speed = run ? 1 : 0,
    stride = gait.stride[speed];
  const delay = gait.delay * (run ? 0.6 : 1);
  const breath = wave(t) - gait.settle * 8 * wave(2 * t);
  const phase = wave(t + 0.25),
    sway = weight * wave(t + 0.06),
    bounce = wave(2 * t - 0.06);
  const sink = idle ? 0 : run ? 17 + gait.rise[1] * bounce : 9 - gait.rise[0] * bounce;
  const shift = idle ? 0 : gait.transfer * c * sway;
  const root = at('root'),
    neck = at('neck');
  const anchor = [axis + shift, root[1] + sink];
  const pelvis = point(root, anchor, -c * weight * phase * gait.roll);
  const waist = at('waist');
  const body = point(
    waist,
    move(pelvis, waist),
    s * weight * gait.lean +
      c * (idle ? gait.settle * breath : weight * wave(t + 0.25 - delay) * gait.counter),
    idle ? 1 + gait.breath * breath : 1,
  );
  // At rest, counterbalance the shifting shoulders to keep the gaze steady.
  const nod = idle ? 0.014 * wave(t - 0.12) : body.angle * 0.33 + 0.014 * wave(2 * t - 0.12 - delay);
  const head = point(neck, move(body, neck), nod);
  const hair = point(
    neck,
    head.b,
    head.angle + (idle ? gait.settle * 0.6 : 0.025 * weight) * wave((idle ? 1 : 2) * t - 0.22 - delay),
  );
  const scarf = point(
    at('chest'),
    move(body, at('chest')),
    body.angle + (0.04 + 0.13 * weight) * wave((idle ? 1 : 2) * t - 0.19),
  );
  const hem = point(
    waist,
    body.b,
    pelvis.angle * 0.48 + s * weight * 0.135 + (0.012 + 0.054 * weight) * wave((idle ? 1 : 2) * t - 0.24),
  );
  const result = { pelvis, body, head, hair, back: hair, hat: head, scarf, hem };
  for (const side of ['near', 'far']) {
    const sign = side === 'near' ? 1 : -1;
    const q = wrap(t + (sign === 1 ? 0 : 0.5));
    const [advance, lift, pitch] = ankle(action, q);
    const hip = at(side + 'Hip'),
      knee = at(side + 'Knee'),
      foot = at(side + 'Ankle');
    const h = move(pelvis, hip);
    const scale = (foot[1] - hip[1]) / 295;
    const dx = advance * stride * scale;
    const a = [foot[0] + s * dx + c * sign * weight * 4 * wave(q), foot[1] - lift * scale * stride];
    // Solve flexion in the sagittal plane, then project the knee into each view.
    const dy = a[1] - h[1],
      dist = Math.hypot(dx, dy),
      l1 = knee[1] - hip[1],
      l2 = foot[1] - knee[1];
    const along = (dist * dist + l1 * l1 - l2 * l2) / (2 * dist);
    const bend = idle ? 0 : Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const k = [
      h[0] +
        ((a[0] - h[0]) * along) / dist +
        (s * bend * dy) / dist +
        (knee[0] - hip[0] - ((foot[0] - hip[0]) * l1) / (l1 + l2)),
      h[1] + (dy * along - dx * bend) / dist,
    ];
    result[side + 'Hip'] = link(hip, knee, h, k);
    result[side + 'Knee'] = link(knee, foot, k, a);
    result[side + 'Ankle'] = point(foot, a, s * pitch * rad);
    const shoulder = at(side + 'Shoulder'),
      elbow = at(side + 'Elbow'),
      wrist = at(side + 'Wrist');
    const hand = move(body, shoulder);
    const swing = sign * wave(t + 0.18) * weight;
    const wristSwing = sign * wave(t + 0.18 - delay) * weight;
    // Keep the far sleeve seated. Project the forward reach from the
    // elbow; the frontal inward swing otherwise cancels its flexion.
    hand[0] -= s * (diagonal ? 5 : 13) * swing;
    if (diagonal && sign < 0) hand[0] -= 14;
    const outward = Math.sign(shoulder[0] - axis) || sign;
    // A forward forearm is foreshortened in the frontal projection.
    const reach = Math.max(0, -swing) * Math.max(0, c);
    // In back projection the reaching hand passes in front of the chest, out of sight.
    const away = dir === 'up' ? Math.max(0, -swing) : 0;
    // Broader rigs start farther from the torso relative to their arm length.
    const inward = Math.max(0, Math.abs(shoulder[0] - axis) / (wrist[1] - shoulder[1]) - 0.5);
    const forward = diagonal && side === 'far' ? Math.max(0,-swing) : 0;
    const upper = point(
      shoulder,
      hand,
      s * (swing * gait.arm[speed] + (diagonal ? 0.045 : 0.15) * weight) -
        outward * Math.abs(c) * weight * 0.11 +
        0.016 * wave(t) + 0.15 * forward +
        outward * (reach * 0.075 + away * (0.36 + 2 * inward)),
      1 - 0.19 * reach - 0.21 * away,
    );
    const forearm = point(
      elbow,
      move(upper, elbow),
      s * (wristSwing * 0.57 * gait.carriage - gait.bend[speed] * weight) +
        outward * (diagonal ? 0.27 : 1) * (Math.abs(c) * (0.36 * weight - 0.49 * wristSwing) * gait.carriage +
        reach * 0.51 + away * 0.5) - (diagonal ? 0.24 * weight : 0) - 0.64 * forward,
      1 - 0.3 * Math.abs(c) * weight + 0.05 * reach,
    );
    // Keep the hand behind the back until the delayed wrist clears the waist.
    forearm.behind = dir === 'up' && (swing < 0 || (gait.wristOcclusion && wristSwing < 0));
    result[side + 'Shoulder'] = upper;
    result[side + 'Elbow'] = forearm;
    result[side + 'Wrist'] = point(
      wrist,
      move(forearm, wrist),
      forearm.angle * 0.8 + gait.follow * sign * s * weight * wave(t - delay),
    );
  }
  if ((fitted || diagonal) && !idle) {
    // Let the leading knee carry the hem forward while the top stays on the belt.
    const ahead = Math.max(0, result.nearKnee.b[0] - body.b[0], result.farKnee.b[0] - body.b[0]);
    const runUp = Math.max(0, ahead - rig.spec.widths.hips * 0.34);
    const lift = Math.min(0.48, Math.atan2(runUp, at('nearKnee')[1] - waist[1]));
    hem.angle = hem.angle * 0.35 - s * lift * (diagonal ? 0.5 : 1);
    if (diagonal && !fitted) {
      // The shorter skirt clears the leading knee with a modest flare.
      hem.sx = 1 + Math.min(0.19, lift * 0.65);
    } else hem.sx = 1 + lift * 0.62;
  }
  return result;
}
export function row(id, part, transform) {
  const { a, b, angle, sx, sy } = transform;
  const factor = 1.31;
  return [
    id,
    576 + (b[0] - axis) * factor,
    1320 + (b[1] - 980) * factor,
    angle / rad,
    (sx * factor) / 2,
    (sy * factor) / 2,
    a[0] - part.x,
    a[1] - part.y,
    1,
  ].map((v, i) => (i ? round(v) : v));
}
