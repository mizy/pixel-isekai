// Reuse T0 joints for the factory and the female motion UV contract for gameplay.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { smoothKnee, soften, roundKnees } from '../seams.mjs';
const file = (p) => new URL(p, import.meta.url),
  json = (p) => JSON.parse(readFileSync(file(p)));
const root = '../../../../../../public/assets/actors/';
const standard = json('../candidate/T0/rig.json'),
  motion = json(root + 'bodies/female-base.json');
const atlas = createCanvas(4096, 768),
  ctx = atlas.getContext('2d');
const out = '../candidate/T1/';
mkdirSync(file(out), { recursive: true });
const views = {};
const original = createCanvas(atlas.width, atlas.height).getContext('2d');
original.drawImage(await loadImage(file(root + 'bodies/female-base.webp').pathname), 0, 0);
// Keep the shoulder, elbow and wrist on their authored motion tracks.
function spans(c, x, y, w, h) {
  const pixels = c.getImageData(x, y, w, h).data;
  return Array.from({ length: h }, (_, row) => {
    let left = w,
      right = -1;
    for (let col = 0; col < w; col++)
      if (pixels[4 * (row * w + col) + 3] > 60) {
        left = Math.min(left, col);
        right = col;
      }
    return [left, right - left + 1];
  });
}
function fitArm(im, uv, a, b, flip) {
  const [u, v, w, h] = uv,
    src = createCanvas(im.width, h).getContext('2d');
  src.drawImage(im, 0, 4 + (im.height - 8) * a, im.width, (im.height - 8) * (b - a), 0, 0, im.width, h);
  const limb = spans(src, 0, 0, im.width, h);
  const bounds = spans(original, u, v, w, h);
  ctx.save();
  ctx.translate(u + (flip ? w : 0), v);
  if (flip) ctx.scale(-1, 1);
  for (let y = 0; y < h; y++) {
    const [left, width] = bounds[y],
      [start, count] = limb[y];
    if (width > 0 && count > 0)
      ctx.drawImage(src.canvas, start, y, count, 1, flip ? w - left - width : left, y, width, 1);
  }
  ctx.restore();
}
for (const [i, dir] of ['down', 'se', 'right', 'ne', 'up'].entries()) {
  const pieces = {};
  for (const k of ['head', 'arm', 'leg', 'torso'])
    pieces[k] = await loadImage(file(dir + '/' + k + '.png').pathname);
  pieces.leg = smoothKnee(pieces.leg);
  for (const key of ['torso', 'arm']) {
    const im = pieces[key],
      tile = createCanvas(im.width, im.height);
    const context = tile.getContext('2d');
    context.drawImage(im, 0, 0);
    if (key === 'torso') soften(context, (x, y) => Math.min(1, (y - 0.84) * 10), 0.96);
    else soften(context, (x, y) => Math.min(1, (0.23 - y) * 9) * (i === 0 || i === 3 ? 1 - x : x), 0.9);
    if (key === 'torso') {
      context.globalCompositeOperation = 'destination-out';
      const g = context.createLinearGradient(0, im.height - 24, 0, im.height - 3);
      g.addColorStop(0, '#fff0');
      g.addColorStop(1, '#fff');
      context.fillStyle = g;
      if (i === 2) context.fillRect(0, 0, im.width, im.height);
      else {
        const centre = im.width * [0.5, 0.45, 0.5, 0.44, 0.5][i];
        context.fillRect(0, 0, centre - 7, im.height);
        context.fillRect(centre + 7, 0, im.width - centre - 7, im.height);
      }
    }
    pieces[key] = tile;
  }
  const bones = structuredClone(standard.views[dir].bones),
    layers = [],
    page = createCanvas(1200, 540),
    c = page.getContext('2d');

  let x = 1;
  function draw(name, key, left, top, width, height, flip = false) {
    const w = Math.round(width),
      h = Math.round(height);
    c.save();
    c.translate(x + (flip ? w : 0), 0);
    if (flip) c.scale(-1, 1);
    const im = pieces[key];
    // Underlap behind the jaw on the two oblique neck cuts.
    if (key === 'torso' && (dir === 'right' || dir === 'se' || dir === 'ne')) {
      c.fillStyle = '#edb892';
      const start = dir === 'right' ? 24 : 50;
      c.fillRect(start, 0, 34, 24);
    }
    c.drawImage(im, 4, 4, im.width - 8, im.height - 8, 0, 0, w, h);
    c.restore();
    layers.push({ name, origin: [Math.round(left), Math.round(top)], uv: [x, 0, w, h] });
    x += w + 2;
  }
  // Measured on the 1024 × 512 turnaround, mirrored to face game-right.
  // Scale the head around the neck and the body around the floor, preserving aspect.
  const neck = bones.neck.xy[1],
    crown = bones.crown.xy[1],
    floor = bones.nearSole.xy[1];
  const bodyScale = (floor - neck) / (488 - 112);
  const at = (name, key, left, top, w, h, flip = false) => {
    const face = key === 'head';
    const scale = face ? (neck - crown) / h : bodyScale;
    const shift = face ? [0, 3, -2, -2, 0][i] : 0;
    draw(
      name,
      key,
      303 + left * scale + shift,
      face ? crown : neck + (top - 112) * scale,
      w * scale,
      h * scale,
      flip,
    );
  };
  const head = [
    [-35, 31, 71, 81],
    [-40, 31, 73, 81],
    [-39, 31, 74, 81],
    [-38, 31, 72, 81],
    [-34, 31, 69, 81],
  ][i];
  const torso = [
    [-48, 103, 96, 170],
    [-43, 91, 92, 185],
    [-30, 86, 72, 174],
    [-44, 101, 93, 178],
    [-48, 98, 96, 177],
  ][i];
  const nearLeg = [
    [-48, 235, 47, 253, true],
    [-42, 233, 55, 255],
    [-31, 225, 77, 263],
    [-3, 253, 54, 235],
    [1, 243, 47, 245, true],
  ][i];
  const farLeg = [
    [1, 235, 47, 253],
    [-7, 232, 54, 244],
    [-31, 225, 77, 263],
    [-39, 249, 52, 231],
    [-48, 243, 47, 245],
  ][i];
  const nearArm = [
    [-76, 125, 48, 183, true],
    [-62, 122, 42, 187],
    [-23, 120, 34, 189],
    [9, 122, 52, 188],
    [27, 126, 48, 181, true],
  ][i];
  const farArm = [
    [28, 125, 48, 183],
    [18, 122, 42, 184, true],
    [-23, 120, 34, 189],
    [-64, 121, 46, 183, true],
    [-75, 126, 48, 181],
  ][i];
  at('far', 'leg', ...farLeg);
  at('near', 'leg', ...nearLeg);
  if (i !== 0) at('farArm', 'arm', ...farArm);
  at('body', 'torso', ...torso);
  if (i === 0) at('farArm', 'arm', ...farArm);
  at('nearArm', 'arm', ...nearArm);
  at('head', 'head', ...head);
  if (x > page.width) throw Error(dir);
  writeFileSync(file(out + dir + '.png'), page.toBuffer('image/png'));
  views[dir] = { bones, layers };
  for (const {
    id,
    uv: [u, v, width, height],
  } of motion.views[dir].layers) {
    const hand = id.endsWith('Hand'),
      boot = id.endsWith('Boot'),
      far = id.startsWith('far');
    const key =
      id === 'head'
        ? 'head'
        : id === 'body' || id === 'skirt'
          ? 'torso'
          : hand || id.endsWith('Arm')
            ? 'arm'
            : 'leg';
    const im = pieces[key],
      H = im.height - 8;
    const [a, b] =
      id === 'body'
        ? [0, 0.72]
        : id === 'skirt'
          ? [0.64, 1]
          : hand
            ? [0.37, 1]
            : key === 'arm'
              ? [0, 0.49]
              : boot
                ? [0.36, 1]
                : key === 'leg' && i > 0 && i < 4
                  ? [0, 0.52]
                  : [0, 1];
    const flip =
      (key === 'arm' && i !== 2 && (i === 1 || i === 3 ? far : !far)) ||
      (key === 'leg' && (i === 0 || i === 4) && !far);
    if (key === 'arm') {
      fitArm(im, [u, v, width, height], a, b, flip);
      continue;
    }
    const dw = id === 'skirt' ? [198, 186, 136, 186, 198][i] : width;
    const dh = id === 'skirt' ? 117 : height;
    const dx = id === 'skirt' ? (width - dw) / 2 : 0;
    ctx.save();
    ctx.translate(u + dx + (flip ? dw : 0), v);
    if (flip) ctx.scale(-1, 1);
    // The profile jaw sits above the neck pivot. Extend its shadow behind the jaw.
    if (id === 'head' && (dir === 'right' || dir === 'se' || dir === 'ne')) {
      ctx.fillStyle = '#efbd9e';
      ctx.beginPath();
      const start = dir === 'right' ? 44 : 68;
      ctx.moveTo(start, 225);
      ctx.lineTo(start + 77, 225);
      ctx.lineTo(start + 58, height);
      ctx.lineTo(start + 5, height);
      ctx.fill();
    }
    ctx.drawImage(im, 4, 4 + H * a, im.width - 8, H * (b - a), 0, 0, dw, dh);
    ctx.restore();
  }
  if (i > 0 && i < 4) roundKnees(ctx, motion.views[dir]);
}
writeFileSync(file(out + 'rig.json'), JSON.stringify({ views }) + '\n');
writeFileSync(file(root + 'bodies/tall-hand.webp'), atlas.toBuffer('image/webp', 98));
