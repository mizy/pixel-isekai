import { createCanvas, loadImage } from '@napi-rs/canvas';
import { sample } from 'mz-animate';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { swordBody } from '../one-hand/body.mjs';
import { swordClip } from './sword.mjs';
import { build } from './rig.mjs';
import { actions, clip } from './motion.mjs';
const read = (p) => JSON.parse(readFileSync(p));
mkdirSync('.verify', { recursive: true });
const root = mkdtempSync('.verify/production-');
const sheet = createCanvas(2048, 2048),
  g = sheet.getContext('2d');
let x = 2,
  y = 2,
  row = 0;
const parts = [],
  clips = {};
function pack(img, divisor = 2) {
  const w = Math.ceil(img.width / divisor),
    h = Math.ceil(img.height / divisor);
  if (x + w + 2 > 2048) {
    x = 2;
    y += row + 4;
    row = 0;
  }
  assert(y + h + 2 <= 2048);
  const rect = [x, y, w, h];
  g.drawImage(img, x, y, w, h);
  x += w + 4;
  row = Math.max(row, h);
  return rect;
}
for (const dir of ['down', 'up', 'right', 'se', 'ne']) {
  const path = root + '/' + dir;
  const cuts = Object.fromEntries([0, 1, 2].map((i) => ['cut' + i, swordClip(dir, i)]));
  await build(dir, path, { ...cuts, ...(dir === 'down' ? { walk: clip('walk', 'down') } : {}) });
  const rig = read(path + '/runtime/runtime.json');
  const ids = {};
  for (const { id } of rig.parts) {
    const img = await loadImage(path + '/' + id + '.png');

    const slot = /^(near|far)(Boot)?$/.test(id) ? 'trousers' : /body|Arm|Coat|scarf/.test(id) ? 'coat' : '';
    const variants = [pack(img)];
    if (slot)
      for (const tone of ['silver', 'ember']) {
        const v = createCanvas(img.width, img.height),
          c = v.getContext('2d');
        c.drawImage(img, 0, 0);
        const pixels = c.getImageData(0, 0, img.width, img.height),
          d = pixels.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i],
            green = d[i + 1],
            b = d[i + 2],
            a = (r + green + b) / 3;
          if ((b > r && green > r) || id === 'scarf')
            d.set(tone === 'ember' ? [a * 1.65, a * 0.45, a * 0.54] : [a * 1.2, a * 1.45, a * 1.7], i);
        }
        c.putImageData(pixels, 0, 0);
        variants.push(pack(v));
      }
    ids[id] = parts.push({ id, slot, variants }) - 1;
  }
  for (const [action, [, n]] of Object.entries({
    ...actions,
    cut0: ['', 21],
    cut1: ['', 21],
    cut2: ['', 21],
  })) {
    if (!rig.clips[action]) continue;
    clips[dir + '-' + action] = Array.from({ length: n }, (_, i) => {
      const pose = sample(rig, action, i * 40);
      assert(!pose.errors.length);
      return pose.layers
        .filter((l) => l.color[3] > 0)
        .map((l) => {
          const [a, b, c, d] = l.matrix;
          assert(!l.xy && !b && !c && a > 0 && d > 0);
          return [ids[l.id], ...l.m, a, d, l.px / 2, l.py / 2, l.color[3]].map(
            (n) => Math.round(n * 10000) / 10000,
          );
        });
    });
  }
}
// Frozen mesh walks are rasterized separately from the rigid skeletons.
for (const name of ['hero', 'mira']) {
  const path = 'art-source/hd-pair/front-walk-v5/' + name + '/';
  const atlas = await loadImage(path + 'atlas.png');
  clips[name + '-front'] = read(path + 'frames.json').frames.map(({ rect }) => {
    const cell = createCanvas(704, 1088);
    cell.getContext('2d').drawImage(atlas, ...rect, 0, 0, 704, 1088);
    const id = parts.push({ id: name, slot: '', variants: [pack(cell, 5)] }) - 1;
    return [[id, 576, 1320, 0, 352 / 141, 544 / 218, 70.5, 1041 / 5, 1]];
  });
}
writeFileSync('src/assets/atlases/production.json', JSON.stringify({ parts, clips, swordBody }));
writeFileSync('public/assets/actors/production.webp', sheet.toBuffer('image/webp', 96));
console.log(parts.length, y + row, Object.keys(clips).length);
