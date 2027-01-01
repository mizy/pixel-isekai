import {readBody} from './read-body.mjs';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { inventory, directions } from './closet.mjs';
import { splitSlots } from './closet-cut.mjs';
import { verifyShape } from './closet-quality.mjs';
import { assemble } from './assembly.js';
const read = (p) => JSON.parse(readFileSync(p + '.json'));
const root = 'art-source/characters/female-base/';
const { regions, source } = read(root + 'wardrobe');
const { views } = readBody('female');
const path = 'art-source/characters/' + source + '/parts';
const pack = read(path),
  texture = await loadImage(path + '.webp');
const original = inventory({ id: source, name: '米拉', body: 'female' }, pack);
const index = structuredClone(original),
  rects = {};
for (const dir of directions) {
  const [, , w, h] = index.slots.head.views[dir].head.uv;
  const { face, brim } = regions[dir];
  const coords = (arr) => arr.map(([x, y]) => [Math.min(1, x / w), Math.min(1, y / h)]);
  const shoes = {};
  for (const side of ['near', 'far']) {
    const key = views[dir].bones.nearBoot ? side + 'Boot' : side;
    shoes[side] = 1 - views[dir].items.shoes[source][key].uv[3] / index.slots.legs.views[dir][key].uv[3];
  }
  rects[dir] = {
    wear: { hair: coords(face), invert: true, hat: coords([[0, 0], [w, 0], ...brim.slice().reverse()]), shoes },
  };
}
const out = mkdtempSync('.verify/slot-test-');
try {
  const cut = await splitSlots(out, index, rects, texture);
  assert.equal(Object.keys(index.slots).length, 7);
  for (const dir of directions) {
    const render = (source) => {
      const frame = createCanvas(1152, 1408);
      const look = Object.fromEntries(
        Object.entries(source.slots).map(([k, v]) => [k, { ...v, texture: v.split ? cut : texture }]),
      );
      assemble(frame.getContext('2d'), pack, look, dir, 'idle', 0);
      return frame;
    };
    const metrics = verifyShape(render(original), render(index), dir);
    console.log('七槽重组', dir, metrics.iou);
  }
  rects.down.wear.shoes.far = 2;
  await assert.rejects(() => splitSlots(out, structuredClone(original), rects, texture), /靴口/);
} finally {
  rmSync(out, { recursive: true });
}
