import idle from '../../../art-source/animation/locomotion/hero/idle.json' with {type:'json'};
import { swordBody } from '../../../art-source/animation/combat/sword/body.mjs';
const rad = Math.PI / 180;
export function swordClip(dir, stage, poses = swordBody[stage]) {
  const tracks = {},
    diagonal = dir === 'se' ? 1 : dir === 'ne' ? -1 : 0,
    side = dir === 'right' || diagonal !== 0,
    back = dir === 'up';
  const rest = idle[side?'right':dir].tracks;
  for (let i = 0; i <= 20; i++) {
    const body = poses[i];
    const depth = diagonal ? Math.SQRT1_2 : 1;
    const x = (side ? body.x * depth : body.shift) * 336;
    const y = body.y * 336 * (side ? 1 : 0.65);
    const pitch = (side ? body.pitch : body.roll) / rad;
    const values = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v[0][1]]));
    values['hip.x'] = x;
    values['hip.y'] += y;
    values['chest.r'] = pitch;
    values['head.r'] = -pitch * 0.62;
    values['scarf.r'] += body.drag / rad * (back ? -1 : 1);
    for (const near of [true, false]) {
      const k = near ? 'near' : 'far',
        s = near ? 1 : -1;
      if (side) {
        // Keep rear foot at its start; lead foot opens during the weight transfer.
        const lift = 336 * (near ? body.lift : (body.rearLift ?? 0));
        const dx = 336 * (near ? body.stride : (body.rearStride ?? 0)) * depth - x;
        const dy = 336 - y - lift,
          knee = Math.acos(Math.min(1, (dx * dx + dy * dy - 155 ** 2 - 181 ** 2) / (2 * 155 * 181)));
        values[k + '.r'] =
          (-Math.atan2(dx, dy) - Math.atan2(181 * Math.sin(knee), 155 + 181 * Math.cos(knee))) / rad;
        values[k + 'Boot.r'] = knee / rad;
        // Match the lowest point on the boot sole, including toe roll on the rear foot.
        const thigh = values[k + '.r'] * rad,
          shin = thigh + knee;
        const sole =
          155 * Math.cos(thigh) + 174 * Math.cos(shin) + Math.max(74 * Math.sin(shin), -33 * Math.sin(shin));
        values[k + '.y'] = 329 - y - sole - lift;
        values[k + 'Arm.r'] += (near ? body.arm : body.off) / rad;
        values[k + 'Hand.r'] += (near ? body.elbow : body.bend) / rad;
        if (diagonal && near) {
          const follow = diagonal * Math.max(0, 1 - Math.abs(i - 10) / 6);
          values[k + 'Arm.r'] += 17 * follow;
          values[k + 'Hand.r'] += 10 * follow;
        }
      } else {
        // A single straight leg in front/back view pivots under the moving hip.
        const target = near ? 336 * Math.sin(body.open) : 0;
        const angle = Math.asin((x - target) / 336);
        values[k + '.r'] = angle / rad;
        values[k + '.y'] += 336 * (1 - Math.cos(angle)) - y;
        values[k + 'Arm.r'] += (near ? body.frontArm : body.frontOff) / rad;
        values[k + 'Hand.r'] += (near ? body.frontElbow : body.bend) / rad;
        if (!back) values[k + 'Coat.r'] += s * body.drag / rad * 0.32;
      }
    }
    for (const [key, v] of Object.entries(values)) (tracks[key] ??= []).push([i * 40, +v.toFixed(4)]);
  }
  return { duration: 840, tracks };
}
