// Only motion and draw order come from the target. Each source supplies its own pivot and UV.
import { limbKey } from './wardrobe-bind.js';
export function assemble(ctx, pack, look, dir, action, t, points = false, target) {
  const frames = pack.clips[dir + '-' + action];
  const at = Math.max(0, Math.min(frames.length - 1, frames.length * t)),
    i = Math.floor(at),
    r = at - i;
  const next = frames[Math.min(i + 1, frames.length - 1)];
  const joints = [];
  for (const row of frames[i]) {
    const bone = pack.parts[row[0]].id;
    const slot =
      bone === 'head'
        ? 'head'
        : bone.startsWith('skirt')
          ? 'skirt'
          : /^(far|near)(Boot)?$/.test(bone)
            ? 'legs'
            : 'coat';
    const sources = look[slot]
      ? [look[slot]]
      : slot === 'head'
        ? [look.face, look.hair, look.hat]
        : slot === 'legs'
          ? [look.socks, look.shoes]
          : [];
    const b = next.find((n) => n[0] === row[0]) ?? row;
    const p = (k) => row[k] + (b[k] - row[k]) * r;
    for (const part of sources) {
      if (!part?.views[dir][bone]) continue;
      const ref = target?.[slot]?.views[dir];
      const key = ref ? limbKey(bone, dir, part.views[dir], ref) : bone;
      const { uv, pivot } = part.views[dir][key];
      const dest = ref?.[bone] ?? part.views[dir][key];
      ctx.save();
      ctx.translate(p(1), p(2));
      ctx.rotate((p(3) * Math.PI) / 180);
      ctx.scale(2 * p(4), 2 * p(5));
      ctx.globalAlpha *= p(8);
      ctx.drawImage(part.texture, ...uv, -dest.pivot[0], -dest.pivot[1], dest.uv[2], dest.uv[3]);
      ctx.restore();
    }
    if (points) joints.push([p(1), p(2)]);
  }
  if (points) drawJoints(ctx, joints);
}
export function drawJoints(ctx, points) {
  ctx.save();
  ctx.fillStyle = '#76ffcf';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0d1a31';
  for (const [x, y] of points) {
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// Reference pose uses the source joint track. The clothing, hair and hats are drawn
// exclusively from the selected independent atlas pieces, never the flattened portrait.
export function fittedPose(ctx, pack, atlas, items, dir, t, look, points = false, fallback) {
  const frames = pack.clips[dir + '-idle'],
    at = Math.min(frames.length - 1, t * frames.length),
    i = Math.floor(at);
  const next = frames[Math.min(frames.length - 1, i + 1)],
    joints = [];
  const piece = (slot, bone) => items[slot]?.[look[slot]]?.[bone];
  const draw = ({ uv, box }) => ctx.drawImage(atlas, ...uv, ...box.map((x) => x / 2));
  for (const row of frames[i]) {
    const name = pack.parts[row[0]].id,
      b = next.find((n) => n[0] === row[0]) ?? row;
    const isLeg = /^(near|far)(Boot)?$/.test(name);
    const shoe = items.shoes[look.shoes],
      side = name.replace(/Boot$/, '');
    const leg = shoe?.[side + 'Boot'] ?? shoe?.[side];
    const fitted =
      name === 'head'
        ? piece('face', name)?.native && piece('hair', name)?.native && piece('hat', name)?.fitted
        : name.startsWith('skirt')
          ? piece('skirt', 'skirt')?.fitted
          : isLeg
            ? (!look.legs || look.legs === 'none') && (!look.socks || look.socks === 'none') && leg?.native
            : piece('coat', name)?.fitted;
    if (!fitted) {
      if (!name.startsWith('skirt') || name === 'skirt0') fallback(name === 'skirt0' ? 'skirt' : name);
      continue;
    }
    const p = (k) => row[k] + (b[k] - row[k]) * (at - i);
    ctx.save();
    ctx.translate(p(1), p(2));
    ctx.rotate((p(3) * Math.PI) / 180);
    ctx.scale(2 * p(4), 2 * p(5));
    ctx.globalAlpha *= p(8);
    if (points) joints.push([p(1), p(2)]);
    if (name === 'head') {
      draw(piece('face', name).native);
      draw(piece('hair', name).native);
      draw(piece('hat', name));
    } else if (name.startsWith('skirt')) {
      const [x, y, w, h] = piece('skirt', 'skirt').uv,
        j = Number(name.slice(5));
      const top = Math.floor((h * j) / 6),
        height = Math.ceil((h * (j + 1)) / 6) - top;
      ctx.drawImage(atlas, x, y + top, w, height, 0, 0, w, height);
    } else if (piece('coat', name)) draw(piece('coat', name));
    else {
      if (leg.upper && leg.upper.bone === name) draw(leg.upper);
      if (leg.lower && leg.lower.bone === name) draw(leg.lower);
      if (piece('shoes', name)) draw(leg.native);
    }
    ctx.restore();
  }
  if (points) drawJoints(ctx, joints);
}
