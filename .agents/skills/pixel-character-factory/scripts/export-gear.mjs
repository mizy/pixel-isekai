// Export reusable clothing from a rig without installing or overriding its NPC.
import { inventory } from './closet.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
const [, , id, dir] = process.argv;
assert(/^[a-z][a-z0-9_-]+$/.test(id));
const read = (p) => JSON.parse(readFileSync(p));
const gear = inventory(read('art-source/characters/' + id + '/profile.json'), read(join(dir, id + '.json')));
const sheet = await loadImage(join(dir, id + '.webp'));
const atlas = createCanvas(2048, 2048);
let x = 2,
  y = 2,
  h = 0;
for (const slot of Object.values(gear.slots))
  for (const view of Object.values(slot.views)) {
    const offset = view.skirt0?.uv[1];
    for (const [bone, part] of Object.entries(view)) {
      if (offset !== undefined && bone !== 'skirt0') continue;
      const [u, v, w, height] = part.uv;
      const size = offset === undefined ? height : view.skirt5.uv[1] + view.skirt5.uv[3] - offset;
      if (x + w + 2 > atlas.width) {
        x = 2;
        y += h + 4;
        h = 0;
      }
      assert(y + size < atlas.height);
      atlas.getContext('2d').drawImage(sheet, u, v, w, size, x, y, w, size);
      for (const segment of offset === undefined ? [part] : Object.values(view)) {
        segment.uv[0] = x;
        segment.uv[1] += y - v;
      }
      h = Math.max(h, size);
      x += w + 4;
    }
  }
const out = createCanvas(atlas.width, y + h + 2);
out.getContext('2d').drawImage(atlas, 0, 0);
const path = 'art-source/characters/' + id + '/' + id + '-gear';
writeFileSync(path + '.webp', out.toBuffer('image/webp', 100));
writeFileSync(path + '.json', JSON.stringify(gear));
