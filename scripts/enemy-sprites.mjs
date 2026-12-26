// Original 3× encounter art. Rows follow DIR_ROW. Each cell is drawn in isolation.
import { makeBuf, blit, mirrorFrame, C, ellipse, rect, line, px } from './pixel-buffer.mjs';

const ink = '17132e';
function brush(buf, x, y) {
  const dot = (u, v, c) => px(buf, x + u, y + v, C(c));
  const box = (u, v, w, h, c) => rect(buf, x + u, y + v, w, h, C(c));
  const oval = (u, v, w, h, c) => ellipse(buf, x + u, y + v, w, h, C(c));
  const stroke = (u, v, a, b, c) => line(buf, x + u, y + v, x + a, y + b, C(c));
  function shape(c, ...points) {
    const xs = points.filter((_, i) => i % 2 === 0);
    const ys = points.filter((_, i) => i % 2 === 1);
    for (let row = Math.min(...ys); row <= Math.max(...ys); row++) {
      const hits = [];
      for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
        if (ys[i] > row === ys[j] > row) continue;
        hits.push(Math.round(xs[i] + ((xs[j] - xs[i]) * (row - ys[i])) / (ys[j] - ys[i])));
      }
      hits.sort((a, b) => a - b);
      for (let i = 1; i < hits.length; i += 2) box(hits[i - 1], row, hits[i] - hits[i - 1] + 1, 1, c);
    }
  }
  function gleam(u, v, r) {
    shape(
      '63e9ec',
      u,
      v - r,
      u + 2,
      v - 2,
      u + r,
      v,
      u + 2,
      v + 2,
      u,
      v + r,
      u - 2,
      v + 2,
      u - r,
      v,
      u - 2,
      v - 2,
    );
    box(u - 1, v - 2, 3, 5, 'fffed8');
    box(u - 2, v - 1, 5, 3, 'ffffff');
  }
  return { dot, box, oval, stroke, shape, gleam };
}

function cycle(i) {
  return {
    lift: [0, 3, 1, 3, 2, 1, 1, 4, 2, 0, 0, 1, 3, 1, 1, 0][i],
    stride: [0, 1, 0, -1][i] ?? 0,
    swing: [0, 0, 0, 0, 0, 0, -4, -2, 6, 4, 0, 0, 0, 0, -3, -1][i],
    cast: i >= 10 && i < 14 ? i - 9 : 0,
    hit: i >= 14,
  };
}

function lanternSlime(buf, row, i) {
  const { lift, cast, hit, swing } = cycle(i);
  const side = row >= 2;
  const back = row === 1;
  const h = [30, 38, 31, 36, 32, 34, 25, 29, 36, 28, 31, 34, 39, 32, 23, 28][i];
  const w = [23, 19, 24, 20, 22, 21, 26, 24, 20, 25, 23, 22, 20, 22, 26, 24][i];
  const { box, oval, shape, gleam } = brush(buf, 36 + (side ? swing : 0), 83 - lift);
  const mint = hit ? 'ffab73' : '88f4a6',
    jade = hit ? 'da4758' : '23c784';
  const dark = hit ? '762745' : '106570',
    rim = hit ? 'ae355a' : '189577';
  // A small glass droplet with a tiny suspended seed and a reflected contact edge.
  for (let k = 0; k < h; k++) {
    const dy = k / h;
    const half = Math.round(
      w * Math.sqrt(Math.max(0, 1 - ((dy - 0.37) / 0.64) ** 2)) * (dy < 0.13 ? 0.76 + dy * 1.85 : 1),
    );
    const center = Math.round((side ? swing : 0) * dy * 0.42);
    const left = center - half,
      right = center + half;
    box(left, -k, right - left + 1, 1, ink);
    if (k < 2 || k > h - 3 || half < 4) continue;
    box(left + 2, -k, 2 * half - 3, 1, dark);
    if (k > 4) box(left + 3, -k, 2 * half - 6, 1, rim);
    if (k > 8) box(left + 3, -k, Math.max(1, 2 * half - 9), 1, jade);
    if (dy > 0.63) box(left + 3, -k, Math.max(1, 2 * half - 10), 1, mint);
    if (dy > 0.3 && dy < 0.64) box(left + 3, -k, 2, 1, mint);
  }
  const top = -h + 2;
  oval(-6, top + 5, 5, 2, 'dcffdb');
  box(-12, top + 7, 4, 3, 'f4ffea');
  box(3, top + 3, 4, 2, 'c6ffba');
  box(-w + 5, -7, 5, 2, mint);
  box(w - 12, -5, 7, 2, jade);
  const eyeY = -Math.round(h * 0.46);
  if (!back) {
    const cx = side ? Math.round(w * 0.48) : 0;
    for (const dx of side ? [1] : [-8, 8]) {
      const ex = cx + dx;
      if (hit || i === 6) box(ex - 3, eyeY, 6, 2, ink);
      else {
        box(ex - 2, eyeY - 3, 5, 8, ink);
        box(ex - 1, eyeY - 3, 2, 3, 'fcffeb');
        box(ex, eyeY + 2, 2, 2, '505688');
      }
      box(ex - 3, eyeY + 5, 5, 2, 'ffad97');
    }
    if (!side) {
      box(-3, eyeY + 3, 7, i === 8 ? 5 : 2, ink);
      box(-2, eyeY + 5, 5, 1, 'fff2dc');
    }
  } else {
    shape(dark, -9, eyeY, 0, eyeY - 7, 9, eyeY, 0, eyeY + 7);
    shape('b4f590', -5, eyeY, 0, eyeY - 4, 5, eyeY, 0, eyeY + 4);
  }
  const tilt = side ? -4 : 0;
  shape(
    ink,
    tilt,
    top,
    tilt - 9,
    top - 9,
    tilt - 3,
    top - 9,
    tilt,
    top - 5,
    tilt + 4,
    top - 13,
    tilt + 10,
    top - 13,
    tilt + 7,
    top - 5,
  );
  shape('c2ef63', tilt + 1, top - 2, tilt + 5, top - 11, tilt + 8, top - 11, tilt + 6, top - 6);
  shape('76c35b', tilt, top - 2, tilt - 6, top - 8, tilt - 3, top - 7);
  if (cast) gleam(3, top - 17 - cast * 2, 4 + cast);
  if (hit) gleam(i === 14 ? -18 : 16, top - 5, i === 14 ? 7 : 4);
}

function scout(buf, row, i) {
  const { lift, stride, swing, cast, hit } = cycle(i);
  const back = row === 1,
    side = row >= 2;
  const lean = side ? swing : Math.round(swing / 3);
  const { box, oval, shape, stroke, gleam } = brush(buf, 35 + lean, 84 - lift);
  const skin = hit ? 'eb8455' : '84b343',
    edge = hit ? 'ffba6c' : 'b2d75c',
    forest = hit ? '9d3751' : '346044';
  const leather = '63373b',
    belt = 'b66942',
    gold = 'ffce66',
    red = 'ba3740',
    steel = '818da9';
  for (const s of [-1, 1]) {
    const x = (side ? 2 : 7) * s + s * stride * (side ? 9 : 3) - lean;
    const y = lift - (stride === s ? 5 : i === 2 && s === 1 ? 2 : 0);
    shape(ink, s * 8 - 6, -23, s * 8 + 6, -23, x + 5, y - 1, x - 6, y - 1);
    box(x - 5, y - 12, 10, 10, leather);
    box(x - 5, y - 12, 10, 3, belt);
    box(x - 6, y - 6, 14, 7, ink);
    box(x - 5, y - 5, 11, 4, '8e5244');
    box(x + 1, y - 5, 5, 2, 'e09856');
  }
  const cape = -13 - stride * 3;
  shape(ink, -10, -46, 11, -41, 11, -17, cape, -13, cape + 3, -21, cape - 6, -18);
  shape('7c2444', -10, -44, 9, -41, 8, -19, cape + 3, -16, cape + 5, -24, cape - 4, -21);
  stroke(cape - 3, -23, -10, -39, 'db4a44');
  oval(0, -32, 15, 17, ink);
  oval(0, -32, 13, 15, leather);
  box(-9, -40, 17, 17, '904634');
  box(-9, -40, 4, 16, belt);
  if (!back) {
    for (let k = 0; k < 4; k++) box(-10 + k * 5, -37 + k * 3, 6, 5, ink);
    for (let k = 0; k < 4; k++) box(-9 + k * 5, -36 + k * 3, 5, 3, belt);
    box(-13, -24, 27, 6, ink);
    box(-3, -24, 8, 6, gold);
    box(-1, -23, 4, 4, leather);
  } else {
    box(-10, -38, 21, 17, ink);
    box(-8, -36, 17, 13, belt);
    box(-7, -32, 15, 8, leather);
    box(-2, -34, 5, 5, gold);
  }
  function arm(sign) {
    const handX = Math.min(24 - lean, sign * (side ? 9 : 16) + swing - (side ? sign * stride * 6 : 0));
    const handY = -26 - (sign === 1 ? cast * 4 : 0) + stride * sign * 3;
    const x = sign * 12;
    for (const [r, c] of [
      [6, ink],
      [4, forest],
      [2, skin],
    ]) {
      for (let j = 0; j <= 12; j++)
        oval(Math.round(x + ((handX - x) * j) / 12), Math.round(-38 + ((handY + 38) * j) / 12), r, r, c);
    }
    oval(x, -38, 8, 7, ink);
    oval(x, -39, 7, 5, '485075');
    box(x - 4, -43, 9, 2, steel);
    box(x - 6, -39, 3, 3, gold);
    if (sign === 1 && !cast) {
      const a = [0, 0, 0, 0, 0, 0, -11, -6, 4, 8][i] ?? 0;
      const v = handY + (i === 8 ? -8 : i === 9 ? 5 : -21);
      const u = Math.min(28 - lean, handX + (i === 8 ? 7 : 4) + a);
      stroke(handX, handY, u, v, ink);
      shape(ink, handX - 5, handY - 5, u - 5, v + 2, u, v - 5, u + 5, v, handX + 5, handY - 4);
      shape(steel, handX - 3, handY - 6, u - 3, v + 2, u, v - 2, u + 3, v, handX + 3, handY - 6);
      stroke(handX + 2, handY - 6, u + 2, v, 'ecfaff');
      box(handX - 6, handY - 7, 13, 3, leather);
      box(handX - 5, handY - 7, 11, 2, gold);
    }
    oval(handX, handY, 6, 6, ink);
    oval(handX, handY, 4, 4, skin);
    box(handX - 3, handY - 3, 5, 2, edge);
    if (sign === 1 && cast) gleam(handX + 2, handY - 10, 4 + cast);
  }
  arm(-1);
  if (!side) arm(1);
  const cy = -55 + (i === 14 ? 4 : 0);
  for (const s of [-1, 1]) {
    const x = s * (side ? 23 : 27);
    shape(ink, 0, cy + 2, x, cy - 9, x - s * 4, cy + 5, s * 12, cy + 12);
    shape(forest, s * 6, cy + 2, x - s * 2, cy - 6, x - s * 6, cy + 4, s * 12, cy + 10);
    stroke(s * 11, cy, x - s * 4, cy - 5, edge);
    stroke(s * 13, cy + 4, x - s * 6, cy - 2, 'c68148');
    if (s === -1) {
      box(x + 5, cy + 5, 4, 5, ink);
      box(x + 6, cy + 5, 2, 4, gold);
    }
  }
  oval(0, cy, 18, 16, ink);
  oval(0, cy, 16, 14, forest);
  oval(0, cy - 2, 15, 12, skin);
  oval(-4, cy - 6, 10, 7, edge);
  box(-14, cy - 10, 28, 7, ink);
  box(-14, cy - 9, 28, 4, red);
  box(-10, cy - 9, 12, 2, 'ff8156');
  box(3, cy - 10, 5, 6, gold);
  shape(ink, -7, cy - 14, -6, cy - 22, 0, cy - 18, 6, cy - 22, 8, cy - 13);
  shape('844441', -5, cy - 15, -4, cy - 19, 1, cy - 16, 5, cy - 21, 5, cy - 14);
  if (!back) {
    const cx = side ? 7 : 0;
    for (const s of side ? [0] : [-1, 1]) {
      const ex = cx + 7 * s;
      box(ex - 4, cy, 9, 6, ink);
      box(ex - 3, cy + 1, 6, 4, 'ffde65');
      box(ex + (side ? 1 : -1), cy + 1, 2, 4, ink);
      stroke(ex - 5, cy - 2 - s * 2, ex + 4, cy - 2 + s * 2, ink);
      stroke(ex - 5, cy - 1 - s * 2, ex + 4, cy - 1 + s * 2, ink);
    }
    box(cx - 6, cy + 8, 14, 4, ink);
    for (const s of [-1, 1])
      shape('fff0be', cx + s * 5 - 2, cy + 10, cx + s * 5, cy + 6, cx + s * 5 + 2, cy + 10);
    box(cx - 2, cy + 4, 5, 3, forest);
    box(cx - 1, cy + 3, 4, 2, edge);
  } else {
    box(-3, cy - 8, 7, 7, '8a2642');
    shape(red, -2, cy - 7, 12, cy + 6, 4, cy + 4, 0, cy);
  }
  box(-11, -42, 23, 6, ink);
  box(-10, -41, 21, 4, red);
  box(-7, -41, 14, 2, 'f66646');
  if (side) arm(1);
  if (hit) gleam(-18, cy - 13, i === 14 ? 7 : 4);
}

export function enemySheet(kind) {
  if (!['slime', 'goblin'].includes(kind)) throw Error('Unknown enemy sheet');
  const sheet = makeBuf(1152, 384);
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 16; col++) {
      const buf = makeBuf(72, 96);
      (kind === 'slime' ? lanternSlime : scout)(buf, row, col);
      if (row === 2) mirrorFrame(buf, 0, 0, 72, 96);
      blit(sheet, buf, col * 72, row * 96);
    }
  return sheet;
}
