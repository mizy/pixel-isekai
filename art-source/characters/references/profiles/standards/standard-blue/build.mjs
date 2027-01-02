import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { soften, joinEdges, roundKnees } from '../seams.mjs';
// Preserve the motion atlas joint caps while applying the F1 skin palette.
function tintArm(c, x, y, w, h) {
  const tint = c.getImageData(x, y, w, h);
  for (let k = 0; k < tint.data.length; k += 4)
    if (tint.data[k] > 175) {
      tint.data[k + 1] += 8;
      tint.data[k + 2] -= 2;
    }
  c.putImageData(tint, x, y);
}
const file = (p) => new URL(p, import.meta.url),
  read = (p) => JSON.parse(readFileSync(file(p)));
const out = '../candidate/F1/',
  root = '../../../../../../public/assets/actors/';
mkdirSync(file(out), { recursive: true });
const { views } = read('../candidate/F0/rig.json'),
  motion = read(root + 'bodies/female-base.json');
const atlas = await loadImage(file(root + 'bodies/female-base.webp').pathname),
  runtime = createCanvas(atlas.width, atlas.height),
  r = runtime.getContext('2d');
r.drawImage(atlas, 0, 0);
const sheet = createCanvas(1250, 510),
  s = sheet.getContext('2d');
s.fillStyle = '#223347';
s.fillRect(0, 0, 1250, 510);
for (const [i, dir] of ['down', 'se', 'right', 'ne', 'up'].entries()) {
  const view = views[dir],
    base = await loadImage(file('../candidate/F0/' + dir + '.png').pathname),
    page = createCanvas(base.width, base.height),
    ctx = page.getContext('2d');
  const parts = {};
  for (const layer of view.layers) {
    const {
      name,
      uv: [u, v, w, h],
    } = layer;
    const piece = createCanvas(w, h),
      c = piece.getContext('2d');
    const turn = i > 0 && i < 4;
    if (['head', 'near', 'far'].includes(name)) {
      // The far shin in the front oblique guide is partially hidden by its partner.
      const master = i === 1 && name === 'far' ? 'near' : name;
      const img = await loadImage(file(dir + '/' + master + '.png').pathname);
      const leg = name !== 'head';
      const inset = leg ? [1, 8, 18, 10, 5][i] : Math.max(1, (w - ((h - 2) * img.width) / img.height) / 2);
      if (turn) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      c.drawImage(img, inset, 1, w - inset * 2, h - 2);
      const pixels = c.getImageData(0, 0, w, h),
        rgba = pixels.data;
      for (let k = 0; k < rgba.length; k += 4) {
        if (rgba[k + 3] < 55) rgba[k + 3] = 0;
      }
      if (leg) {
        // A leg projects as one horizontal span. Discard slivers from the other shin.
        for (let row = 0; row < h; row++) {
          let start = 0,
            left = 0,
            size = 0;
          for (let x = 0; x <= w; x++) {
            if (x < w && rgba[4 * (row * w + x) + 3]) continue;
            if (x - start > size) {
              left = start;
              size = x - start;
            }
            start = x + 1;
          }
          for (let x = 0; x < w; x++) if (x < left || x >= left + size) rgba[4 * (row * w + x) + 3] = 0;
        }
      }
      if (leg) {
        // Blend the leg into the corresponding half of the hip in F0 canvas coordinates.
        const hip = view.layers.find((l) => l.name === 'pelvis');
        const half = i === 2 ? 0 : Number(layer.origin[0] > 290);
        const edge = [
          [0.03, 0.49, 0.51, 0.97],
          [0.04, 0.49, 0.5, 0.96],
          [0.23, 0.89, 0.23, 0.89],
          [0.04, 0.49, 0.5, 0.95],
          [0.03, 0.49, 0.51, 0.97],
        ][i];
        const from = hip.origin[0] - layer.origin[0] + hip.uv[2] * edge[half * 2];
        const to = hip.origin[0] - layer.origin[0] + hip.uv[2] * edge[half * 2 + 1];
        for (let y = 0; y < 147; y++) {
          const row = rgba.slice(y * w * 4, (y + 1) * w * 4);
          let l = 0,
            b = w - 1;
          while (l < b && !row[l * 4 + 3]) l++;
          while (b > l && !row[b * 4 + 3]) b--;
          if (b <= l) continue;
          const a = Math.min(1, Math.max(0, (y - 52) / 95));
          const t = a * a * (3 - 2 * a),
            x0 = Math.round(from * (1 - t) + l * t + 10 * Math.max(0, 1 - y / 38) ** 2),
            x1 = Math.round(to * (1 - t) + b * t - 10 * Math.max(0, 1 - y / 38) ** 2);
          rgba.fill(0, y * w * 4, (y + 1) * w * 4);
          for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) {
            const j = Math.round(l + ((b - l) * (x - x0)) / (x1 - x0)) * 4;
            rgba.set(row.subarray(j, j + 4), (y * w + x) * 4);
          }
        }
      }
      c.putImageData(pixels, 0, 0);
    } else if (name === 'body' || name === 'pelvis') {
      const part = await loadImage(file(dir + '/' + name + '.png').pathname);
      const pelvis = view.layers.find((l) => l.name === 'pelvis');
      const left = pelvis.origin[0] - layer.origin[0];
      if (turn) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      const targetWidth = i === 2 && name === 'body' ? w : pelvis.uv[2];
      c.drawImage(part, i === 2 && name === 'body' ? 0 : left, 0, targetWidth, h);
    } else {
      c.drawImage(base, u, v, w, h, 0, 0, w, h);
    }
    c.resetTransform();
    if (name === 'body' && turn) {
      const [left, right] = [
        [0, 0],
        [32, 135],
        [11, 83],
        [31, 134],
      ][i];
      joinEdges(c, h - 50, h - 9, left, right);
      const fade = c.createLinearGradient(0, h - 10, 0, h);
      fade.addColorStop(0, '#fff');
      fade.addColorStop(1, '#fff0');
      c.globalCompositeOperation = 'destination-in';
      c.fillStyle = fade;
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'source-over';
    }
    if (name === 'pelvis' && i === 2) joinEdges(c, 44, h - 6, 29, 108);
    if (name === 'body' && i === 2) {
      c.globalCompositeOperation = 'destination-over';
      c.fillStyle = '#f5c9a8';
      c.fillRect(40, 0, 30, 23);
      c.globalCompositeOperation = 'source-over';
    }
    if (/Arm|Hand/.test(name)) {
      const onLeft = layer.origin[0] + w / 2 < 303;
      if (name.endsWith('Arm')) soften(c, (x, y) => Math.min(1, (0.6 - y) * 4) * (onLeft ? x : 1 - x), 0.92);
      tintArm(c, 0, 0, w, h);
    }
    if (name === 'head') {
      const offset = [0, -4, -5, 0, 0][i];
      layer.origin[0] += offset;
      layer.bounds[0] += offset;
      layer.localPivot[0] -= offset;
      layer.origin[1] += i === 1 || i === 2 ? 13 : 6;
      layer.bounds[1] = layer.origin[1] + 1;
      layer.localPivot[1] -= i === 1 || i === 2 ? 13 : 6;
    }
    if (name === 'pelvis') {
      // Taper the overlap rather than leaving a horizontal cut across the legs.
      c.globalCompositeOperation = 'destination-in';
      const fade = c.createLinearGradient(0, h - 22, 0, h);
      fade.addColorStop(0, '#fff');
      fade.addColorStop(1, '#fff0');
      c.fillStyle = fade;
      c.fillRect(0, 0, w, h);
    }
    parts[name] = piece;
    ctx.drawImage(piece, u, v);
    s.drawImage(
      piece,
      125 + i * 250 + (layer.origin[0] - 303) * 0.53,
      28 + (layer.origin[1] - 161) * 0.53,
      w * 0.53,
      h * 0.53,
    );
    if (process.argv[2]) {
      const folder = process.argv[2] + '/layers/' + dir;
      mkdirSync(folder, { recursive: true });
      writeFileSync(folder + '/' + name + '.png', piece.toBuffer('image/png'));
    }
  }
  writeFileSync(file(out + dir + '.png'), page.toBuffer('image/png'));
  for (const {
    id,
    uv: [x, y, w, h],
  } of motion.views[dir].layers) {
    if (/Arm|Hand/.test(id)) {
      tintArm(r, x, y, w, h);
      continue;
    }
    const key = id === 'skirt' ? 'pelvis' : id.replace(/Boot$/, '');
    const src = parts[key];
    if (!src) throw Error(id);
    const boot = id.endsWith('Boot'),
      split = ['near', 'far'].includes(key) && i > 0 && i < 4;
    const dy = boot ? 0.36 : 0,
      span = boot ? 0.64 : split ? 0.52 : 1;
    const dw = id === 'skirt' ? [198, 186, 124, 186, 198][i] : w;
    r.clearRect(x, y, w, h);
    if (id === 'head' && (i === 1 || i === 2)) {
      r.fillStyle = '#f6cbaa';
      const left = i === 2 ? 55 : 82;
      r.beginPath();
      r.moveTo(x + left + 6, y + h - 52);
      r.lineTo(x + left + 67, y + h - 67);
      r.lineTo(x + left + 54, y + h);
      r.lineTo(x + left + 7, y + h);
      r.fill();
    }
    // Meet the narrower side waist before the pelvis starts rotating.
    if (id === 'body' && i === 2) joinEdges(src.getContext('2d'), src.height - 52, src.height - 14, 28, 86);
    r.drawImage(
      src,
      0,
      src.height * dy,
      src.width,
      src.height * span,
      x + (w - dw) / 2,
      y,
      dw,
      id === 'skirt' ? 117 : h,
    );
  }
  if (i > 0 && i < 4) roundKnees(r, motion.views[dir]);
}
writeFileSync(file(out + 'rig.json'), JSON.stringify({ views }) + '\n');
writeFileSync(file(root + 'bodies/standard-blue.webp'), runtime.toBuffer('image/webp', 98));
if (process.argv[2]) writeFileSync(process.argv[2] + '/preview.png', sheet.toBuffer('image/png'));
