// Extract the detachable pieces from the five editable views. Coordinates in the half-size atlas.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { sample } from 'mz-animate';
import { build } from '../../../../tools/art/hero-four/rig.mjs';
import { bind, dirs, folders, parts, read } from './actor-source.mjs';
import { motionAssets } from './motion-assets.mjs';
import { page } from './actor-page.mjs';

const labels = {
  face: '晨曦 · 碧瞳',
  hair: '晨曦 · 墨蓝碎发',
  coat: '晨曦 · 金边长衣与风巾',
  socks: '晨曦 · 靛青长裤',
  shoes: '晨曦 · 皮靴',
};
const sources = motionAssets('art-source/animation', dirs, 'hero');
const pages = Object.fromEntries(Object.keys(labels).map((k) => [k, { ...page(), views: {} }]));
mkdirSync('.verify', { recursive: true });
const root = mkdtempSync('.verify/dawn-');
try {
  for (const d of dirs) {
    const path = root + '/' + d;
    await build(d, path, sources[d], true);
    const rig = read(path + '/runtime/runtime.json');
    const bones = Object.fromEntries(sample(rig, 'idle', 0).layers.map((l) => [l.id, l]));
    const images = {};
    for (const id of Object.keys(bones)) images[id] = await loadImage(path + '/' + id + '.png');
    function add(slot, bone, image, x, y, w = image.width, h = image.height) {
      const target = pages[slot];
      (target.views[d] ??= {})[bone] = { uv: target.pack(image), box: [x, y, w, h], binding: 'dawn' };
    }
    function slice(img, y, h) {
      const c = createCanvas(img.width, h);
      c.getContext('2d').drawImage(img, 0, -y);
      return c;
    }
    const head = images.head,
      hair = slice(head, 0, head.height),
      face = (await bind('male', d)).images.head;
    const c = hair.getContext('2d'),
      data = c.getImageData(0, 0, hair.width, hair.height);
    // Partition visible skin and eyes from the dark fringe. The base skull covers hidden areas.
    const fc = face.getContext('2d');
    // Project only the visible irises into the shared face. Preserve its brow and eyelid boundaries.
    const eyes = {
      down: [
        [82, 148, 72, 117],
        [141, 148, 135, 117],
      ],
      se: [
        [126, 143, 116, 116],
        [163, 143, 163, 116],
      ],
      right: [[144, 144, 159, 113]],
    };
    const facePixels = fc.getImageData(0, 0, face.width, face.height);
    for (const [u, v, cx, cy] of eyes[d] ?? []) {
      for (let dy = -28; dy < 28; dy++)
        for (let dx = -22; dx < 22; dx++) {
          const j = ((2 * cy + dy) * face.width + 2 * cx + dx) * 4;
          const k = ((2 * v + Math.round(dy * 0.65)) * head.width + 2 * u + Math.round(dx * 0.6)) * 4;
          if (facePixels.data[j + 2] > facePixels.data[j] + 22 && data.data[k + 1] > data.data[k])
            facePixels.data.set(data.data.subarray(k, k + 3), j);
        }
    }
    fc.putImageData(facePixels, 0, 0);
    add('face', 'head', face, -204, -352);
    for (let i = 0; i < data.data.length; i += 4) {
      const x = ((i / 4) % head.width) / 2,
        y = Math.floor(i / 4 / head.width) / 2;
      const r = data.data[i],
        b = data.data[i + 2];
      const eye =
        d === 'down'
          ? x > 65 && x < 157 && y > 135 && y < 163
          : d === 'se'
            ? x > 107 && x < 167 && y > 128 && y < 153
            : d === 'right' && x > 122 && x < 154 && y > 133 && y < 157;
      const jaw =
        d === 'down'
          ? y > 166 && x > 63 && x < 161
          : d === 'se' || d === 'right'
            ? (y > 166 && x > 100) || (y > 143 && x > 157)
            : d === 'ne' && y > 141 && x > 142;
      if (jaw || (d !== 'up' && y > 87 && ((r > b + 10 && r > 64) || eye))) data.data[i + 3] = 0;
    }
    c.putImageData(data, 0, 0);
    add('hair', 'head', hair, -bones.head.px, -bones.head.py - 43);
    const body = createCanvas(640, 500),
      ctx = body.getContext('2d');
    for (const id of ['scarf', 'farCoat', 'nearCoat', 'body']) {
      const b = bones[id];
      if (!b) continue;
      ctx.drawImage(images[id], 320 + b.m[0] - bones.body.m[0] - b.px, b.m[1] - bones.body.m[1] - b.py);
    }
    add('coat', 'body', body, -320, 0);
    for (const id of ['nearArm', 'nearHand', 'farArm', 'farHand'])
      add('coat', id, images[id], -bones[id].px, -bones[id].py);
    for (const side of ['near', 'far']) {
      const split = !!bones[side + 'Boot'],
        id = split ? side + 'Boot' : side;
      if (split) add('socks', side, images[side], -bones[side].px, 0);
      const im = images[id],
        cut = split ? 64 : d === 'up' ? 202 : 166;
      add('socks', id, slice(im, 0, cut), -bones[id].px, -bones[id].py);
      add('shoes', id, slice(im, cut, im.height - cut), -bones[id].px, cut - bones[id].py);
    }
  }
  for (const [slot, name] of Object.entries(labels)) {
    const path = parts + folders[slot] + '/dawn',
      p = pages[slot];
    writeFileSync(path + '.png', p.finish().toBuffer('image/png'));
    writeFileSync(
      path + '.json',
      JSON.stringify([{ slot, id: 'dawn', name, views: p.views }], null, 2) + '\n',
    );
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
