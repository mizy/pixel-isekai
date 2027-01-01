import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import assert from 'node:assert/strict';

export const root = (process.env.ACTOR_OUTPUT || 'public/assets/actors') + '/';
export const parts = 'art-source/actor-parts/';
export const dirs = ['down', 'se', 'right', 'ne', 'up'];
export const folders = {
  face: 'faces',
  hair: 'hair',
  hat: 'hats',
  coat: 'coats',
  skirt: 'skirts',
  socks: 'socks',
  shoes: 'shoes',
};
export const read = (path) => JSON.parse(readFileSync(path));
export const rigSource = (body, d) => read('art-source/animation/rigs/' + body + '/' + d + '.json');
export function init() {
  for (const sub of ['parts', 'motions', 'bodies', 'expressions']) mkdirSync(root + sub, { recursive: true });
}
export async function bind(body, dir) {
  const file = parts + 'bodies/' + body + '/' + dir;
  const image = await loadImage(file + '.png');
  const uv = read(file + '.json');
  const source = rigSource(body, dir),
    images = {};
  for (const { id } of source.parts) {
    const [x, y, w, h] = uv[id];
    assert(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= image.width && y + h <= image.height, id);
    const canvas = createCanvas(w, h);
    canvas.getContext('2d').drawImage(image, x, y, w, h, 0, 0, w, h);
    images[id] = canvas;
  }
  return { ...source, images };
}
// Common and town are fixed startup pages. New batches get their own lazy pages.
export async function startup(group, pack) {
  const views = Object.fromEntries(dirs.map((d) => [d, {}])),
    names = {};
  for (const [slot, folder] of Object.entries(folders)) {
    const file = parts + folder + '/' + group;
    if (!existsSync(file + '.json')) continue;
    const image = await loadImage(file + '.png');
    const cache = new Map();
    function move(obj) {
      if (!obj || typeof obj !== 'object') return;
      if (obj.uv) {
        const key = obj.uv.join();
        if (!cache.has(key)) {
          const [x, y, w, h] = obj.uv;
          assert(
            obj.uv.every(Number.isInteger) &&
              x >= 0 &&
              y >= 0 &&
              w > 0 &&
              h > 0 &&
              x + w <= image.width &&
              y + h <= image.height,
            file,
          );
          const c = createCanvas(w, h);
          c.getContext('2d').drawImage(image, x, y, w, h, 0, 0, w, h);
          cache.set(key, pack(c));
        }
        obj.uv = cache.get(key);
      }
      Object.values(obj).forEach(move);
    }
    for (const entry of read(file + '.json')) {
      const { id, name } = entry;
      assert(
        entry.slot === slot &&
          /^[a-z][a-z0-9_-]*$/.test(id) &&
          id !== 'none' &&
          name &&
          !Object.hasOwn(names[slot] ?? {}, id),
        file,
      );
      (names[slot] ??= {})[id] = name;
      assert.deepEqual(Object.keys(entry.views).sort(), [...dirs].sort(), file);
      move(entry.views);
      for (const d of dirs) {
        const bones = rigSource('female', d).rig.bones;
        assert(
          Object.keys(entry.views[d]).length &&
            Object.keys(entry.views[d]).every((k) => Object.hasOwn(bones, k)),
          file + '/' + d,
        );
        (views[d][slot] ??= {})[id] = entry.views[d];
      }
    }
  }
  return { names, views };
}
