import { settleMotion } from './assembly-motion.mjs';
import { validateFit } from './wardrobe-fit.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { motionAssets } from './motion-assets.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { sample } from 'mz-animate/core';
import { bind, dirs, init, parts as sourceRoot, root as rootDir, read, startup } from './actor-source.mjs';
import { frontStride } from './shoulders.mjs';
import { ground } from './floor.mjs';
import { flightClearance } from './female-run.mjs';

const male = process.argv.includes('--male');
const bodyKey = male ? 'male' : 'female';
const root = rootDir + 'bodies/' + bodyKey + '-base';
init();
import { page } from './actor-page.mjs';
const bodyAtlas = page(),
  wearAtlas = page();
const packs = read(sourceRoot + 'bodies/' + bodyKey + '/profile.json');
const actions = motionAssets('art-source/animation', dirs, bodyKey);
const views = (packs.views = {});
const wearItems = male ? { views: {}, names: {} } : await startup('common', wearAtlas.pack);
packs.catalog = wearItems.names;
for (const dir of dirs) {
  const { rig, parts, images } = await bind(bodyKey, dir);
  const items = wearItems.views[dir] ?? {};
  const clips = actions[dir];
  const project = {
    rig,
    clips,
    parts,
    bones: rig.bones,
    order: Object.keys(rig.bones),
    chains: [],
    timebase: 1000,
    width: 1152,
    height: 1408,
  };
  const floor = ground(project, images, male ? [36, 15, 0, 0, 0, 0, 16] : flightClearance);
  const layers = [];
  for (const p of parts) {
    p.mesh = rig.meshes[p.id];
    layers.push({ id: p.id, uv: bodyAtlas.pack(images[p.id]), pivot: p.pivot });
  }
  const frames = {};
  for (const [action, clip] of Object.entries(clips)) {
    const seq = (frames[action] = []);
    for (let tick = 0; tick < clip.duration; tick += 40) {
      const pose = sample(project, action, tick);
      assert.deepEqual(pose.errors, []);
      floor.check(action, pose, tick);
      seq.push(
        pose.layers.map(({ id, m, matrix: [a, b, c, d], color, xy }) => {
          const index = layers.findIndex((l) => l.id === id);
          assert(index >= 0);
          const values = [index, ...m, a, d, color[3]];
          if (xy) values.push(...xy.flat());
          assert(values.every(Number.isFinite));
          return values.map((n) => Math.round(n * 1000) / 1000);
        }),
      );
    }
  }
  if (dir === 'down')
    frontStride({ parts: layers, clips: { 'down-walk': frames.walk, 'down-run': frames.run } });
  if (!male) settleMotion(dir, layers, frames);
  // In the rear view the foreshortened forearm swings away behind the coat.
  if (male && dir === 'up') for (const rows of [...frames.run, ...frames.walk]) {
    const hands = rows.filter(row => layers[row[0]].id.endsWith('Hand'));
    if (hands.length === 2 && hands[0][5] !== hands[1][5]) {
      const away = hands[0][5] < hands[1][5] ? hands[0] : hands[1];
      rows.splice(rows.indexOf(away), 1);
      rows.unshift(away);
    }
  }
  views[dir] = { items, layers, frames, bones: rig.bones };
  console.log(dir, layers.length, Object.values(frames).flat().length, floor.error);
}
const body = bodyAtlas.finish(),
  wear = wearAtlas.finish();
const common = { catalog: packs.catalog, views: {} },
  frames = {};
delete packs.catalog;
for (const [dir, v] of Object.entries(views)) {
  validateFit(v, common.catalog, body.width, body.height, wear.width, wear.height);
  common.views[dir] = v.items;
  frames[dir] = v.frames;
  delete v.items;
  delete v.frames;
}
if (!male) {
  writeFileSync(rootDir + 'parts/common.json', JSON.stringify(common));
  writeFileSync(rootDir + 'parts/common.webp', wear.toBuffer('image/webp', 100));
}
writeFileSync(rootDir + 'motions/' + (male ? 'male' : 'female') + '.json', JSON.stringify(frames));
writeFileSync(root + '.webp', body.toBuffer('image/webp', 100));
writeFileSync(root + '.json', JSON.stringify(packs));
