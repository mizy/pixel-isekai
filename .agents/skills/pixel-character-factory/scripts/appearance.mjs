import { read } from './actor-source.mjs';
import { readdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const palettes = {},
  bows = {};
for (const folder of ['bows', 'polearms', 'swords', 'fists']) {
  const path = 'art-source/weapons/' + folder + '/';
  for (const file of readdirSync(path)
    .filter((s) => s.endsWith('.json'))
    .sort()) {
    const id = file.slice(0, -5),
      { palette, pixels } = read(path + file);
    assert(/^[a-z][a-z0-9_-]*$/.test(id) && !Object.hasOwn(palettes, id) && !Object.hasOwn(bows, id), file);
    if (palette) {
      assert(
        palette.length === 4 &&
          palette.slice(0, 3).every((s) => /^#[a-fA-F0-9]{6}$/.test(s)) &&
          palette[3] > 0,
        file,
      );
      palettes[id] = palette;
    } else {
      assert(folder === 'bows' && /^[a-z0-9_/-]+\.json$/.test(pixels), file);
      bows[id] = read(path + pixels);
    }
  }
}
const shield = read('art-source/weapons/shields/wood_shield.json');
const anchors = read('art-source/actor-parts/expressions/anchors.json');
for (const [id, points] of Object.entries(anchors))
  assert(points.length === 7 && points.every(Number.isFinite), id);
const parts = read('art-source/actor-parts/expressions/parts.json');
for (const [id, v] of Object.entries(parts))
  assert(
    v.length === 10 &&
      v.slice(0, 8).every((n) => Number.isFinite(n) && n > 0 && n < 200) &&
      v.slice(8).every((color) => /^#[0-9a-f]{6}$/i.test(color)),
    id,
  );
const views = read('art-source/actor-parts/expressions/views.json');
for (const key of Object.keys(parts).filter(k=>k.startsWith('face:'))) assert(views[key], key);
for (const [key, row] of Object.entries(views)) {
  assert(row.se && row.right, key);
  for (const [dir, points] of Object.entries(row)) {
    assert(['down','se','right'].includes(dir) && points.length === (dir==='right'?7:10),key+'/'+dir);
    assert(points.every((v,i)=>Number.isFinite(v)&&v<100&&(v>0 || (i<3 && !points[2]))),key);
    assert(points[0]+points[2]<100 && points[3]+points[5]<100 && (dir==='right'||points[7]+points[9]<100),key);
  }
}
const motion = {};
for (const file of readdirSync('art-source/animation/expressions').sort()) {
  if (!file.endsWith('.json')) continue;
  const row = read('art-source/animation/expressions/' + file);
  assert(Object.values(row).every(Number.isFinite), file);
  motion[file.slice(0, -5)] = row;
}
writeFileSync('src/assets/atlases/weapon-art.json', JSON.stringify({ palettes, bows, shield }));
writeFileSync('src/assets/atlases/face-expressions.json', JSON.stringify({ anchors, motion, parts, views }));
const profiles = read('art-source/actor-parts/bodies/profiles.json');
for (const [id, { base, ...numbers }] of Object.entries(profiles))
  assert(
    ['male', 'female'].includes(base) && Object.values(numbers).every((n) => Number.isFinite(n) && n > 0),
    id,
  );
writeFileSync('src/assets/atlases/bodies.json', JSON.stringify(profiles, null, 2) + '\n');
