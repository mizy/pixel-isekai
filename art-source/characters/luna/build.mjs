import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
const root = 'art-source/characters/luna/standing/',
  base = 'art-source/actor-parts/';
const dirs = ['down', 'se', 'right', 'ne', 'up'];
const rows = {};
for (const [file, names, xs, ys] of [
  ['heads', ['hat', 'hair', 'face'], [0, 358, 662, 962, 1268, 1619], [0, 300, 677, 971]],
  [
    'wardrobe',
    ['coat', 'sleeve', 'skirt', 'shoes'],
    [0, 299, 566, 820, 1100, 1402],
    [0, 292, 566, 863, 1122],
  ],
]) {
  const img = await loadImage(root + file + '.png'),
    g = createCanvas(img.width, img.height).getContext('2d');
  g.drawImage(img, 0, 0);
  for (let [j, name] of names.entries())
    rows[name] = dirs.map((_, i) => {
      const x = xs[i],
        y = ys[j],
        w = xs[i + 1] - x,
        h = ys[j + 1] - y;
      const pixels = g.getImageData(x, y, w, h);
      let l = w,
        t = h,
        r = 0,
        b = 0;
      for (let k = 3; k < pixels.data.length; k += 4) {
        if (pixels.data[k] < 110) {
          pixels.data[k] = 0;
          continue;
        }
        let u = (k >> 2) % w,
          v = Math.floor(k / 4 / w);
        l = Math.min(l, u);
        r = Math.max(r, u);
        t = Math.min(t, v);
        b = Math.max(b, v);
      }
      const tile = createCanvas(r - l + 1, b - t + 1);
      tile.getContext('2d').putImageData(pixels, -l, -t);
      // Angle the brim towards the pendant on the front and 3/4 views.
      if (name === 'hat' && i < 2) {
        const rise = i ? 30 : 62;
        const tilted = createCanvas(tile.width, tile.height + rise);
        const pen = tilted.getContext('2d');
        pen.transform(1, -rise / tile.width, 0, 1, 0, rise);
        pen.drawImage(tile, 0, 0);
        return tilted;
      }
      // Widen the face opening without scaling the outer curls.
      if (name === 'hair' && i < 2) {
        const target = createCanvas(tile.width, tile.height),
          ctx = target.getContext('2d');
        const cuts = i ? [0, 0.52, 0.84, 1] : [0, 0.34, 0.68, 1];
        const ends = i ? [0, 0.46, 0.84, 1] : [0, 0.32, 0.68, 1];
        const px = (a) => Math.round(a * tile.width);
        for (let k = 0; k < 3; k++)
          ctx.drawImage(
            tile,
            px(cuts[k]),
            0,
            px(cuts[k + 1]) - px(cuts[k]),
            tile.height,
            px(ends[k]),
            0,
            px(ends[k + 1]) - px(ends[k]),
            tile.height,
          );
        if (i) {
          const moved = createCanvas(tile.width, tile.height),
            m = moved.getContext('2d');
          for (let y = 0; y < tile.height; y++) {
            const f = Math.max(0, Math.min(1, (y / tile.height - 0.35) * 5));
            const split = px(0.63),
              offset = Math.round(f * tile.width * 0.13);
            m.drawImage(target, 0, y, split, 1, 0, y, split, 1);
            m.drawImage(
              target,
              split,
              y,
              tile.width - split,
              1,
              split + offset,
              y,
              tile.width - split - offset,
              1,
            );
          }
          return moved;
        }
        return target;
      }
      return tile;
    });
}
const template = JSON.parse(readFileSync(base + 'shoes/dot-lakeside.json')).find(
  (x) => x.id === 'dot-reuse-moon-boots',
);
for (const [slot, label] of Object.entries({
  hat: '星坠帽',
  hair: '薰衣草长卷发',
  face: '紫瞳脸',
  coat: '镶金短斗篷与长袖',
  skirt: '菱纹裙',
  shoes: '搭扣短靴',
})) {
  const atlas = createCanvas(1600, slot === 'coat' ? 520 : 350),
    g = atlas.getContext('2d'),
    views = {};
  for (let [i, d] of dirs.entries()) {
    const uv = (name, y = 4) => {
      let tile = rows[name][i],
        x = i * 320 + 4;
      g.drawImage(tile, x, y);
      return [x, y, tile.width, tile.height];
    };
    let p = uv(slot),
      v = (views[d] = {});
    if (slot === 'face')
      v.head = { uv: p, mode: 'replace', box: [[-106, -94, -85, -98, -106][i], -264, 211, 275] };
    if (slot === 'hair')
      v.head = {
        uv: p,
        mode: 'over',
        box: [[-238, -252, -238, -223, -221][i], -292, [475, 455, 426, 440, 441][i], 539],
      };
    if (slot === 'hat')
      v.head = {
        uv: p,
        mode: 'over',
        box: [-267, i === 0 ? -410 : i === 1 ? -392 : -379, 505, [321, 305, 330, 358, 355][i]],
      };
    if (slot === 'coat') {
      let w = [219, 197, 149, 192, 219][i];
      v.body = { uv: p, mode: 'coat', hideBelow: 22, box: [-w / 2, 7, w, 169] };
      let [x, y, a, b] = uv('sleeve', 260),
        split = Math.round(b * 0.52);
      for (let side of ['near', 'far']) {
        v[side + 'Arm'] = {
          uv: [x, y, a, split + 4],
          mode: 'replace',
          box: [i === 3 && side === 'far' ? -54 : -36, -27, i === 3 && side === 'far' ? 90 : 72, 146],
        };
        v[side + 'Hand'] = {
          uv: [x, y + split, a, b - split],
          mode: 'over',
          box: [
            i === 3 && side === 'far' ? -46 : i === 1 && side === 'far' ? -34 : -33,
            -24,
            (i === 3 || i === 1) && side === 'far' ? 83 : 66,
            127,
          ],
        };
      }
    }
    if (slot === 'skirt')
      v.skirt = { uv: p, mode: 'replace', box: [0, -53, [272, 259, 243, 254, 272][i], 221] };
    if (slot === 'shoes')
      for (let [k, a] of Object.entries(template.views[d])) {
        const [x, y, w, h] = a.box;
        const shrink = i === 0 || i === 4 ? 0.78 : 0.9;
        v[k] = {
          ...a,
          uv: p,
          box: [x + (w * (1 - shrink)) / 2, y + 9, w * shrink, h - 9],
          hideBelow: a.hideBelow + 9,
        };
      }
  }
  const dest = base + (slot === 'hair' ? slot : slot === 'shoes' ? slot : slot + 's') + '/luna';
  writeFileSync(dest + '.png', atlas.toBuffer('image/png'));
  writeFileSync(
    dest + '.json',
    JSON.stringify([{ slot, id: 'luna', name: '露娜·' + label, views }], null, 2) + '\n',
  );
}
