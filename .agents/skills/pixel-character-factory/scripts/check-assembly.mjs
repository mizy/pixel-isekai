import {readBody} from './read-body.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { verifyShape } from './closet-quality.mjs';
import { fittedPose } from './assembly.js';
import { inventory } from './closet.mjs';
import { validLook } from './wardrobe-looks.js';
const read = (path) => JSON.parse(readFileSync(path + '.json'));
const { looks, source, views, catalog } = readBody('female');
const actor = 'art-source/characters/' + source + '/parts',
  pack = read(actor);
const [sheet, atlas] = await Promise.all([loadImage(actor + '.webp'), loadImage('public/assets/actors/parts/common.webp')]);
const demo = looks['resident-demo'].slots;
assert(validLook(demo, catalog) && !Object.values(demo).includes('resident-demo'));
assert.notDeepEqual(demo, looks[source].slots);
for (const [dir, { items }] of Object.entries(views)) {
  const ref = createCanvas(1152, 1408),
    ctx = ref.getContext('2d'),
    result = createCanvas(1152, 1408);
  for (const [i, x, y, r, sx, sy, px, py, a] of pack.clips[dir + '-idle'][0]) {
    const uv = pack.parts[i].variants[0];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((r * Math.PI) / 180);
    ctx.scale(sx * 2, sy * 2);
    ctx.globalAlpha = a;
    ctx.drawImage(sheet, ...uv, -px, -py, uv[2], uv[3]);
    ctx.restore();
  }
  fittedPose(result.getContext('2d'), pack, atlas, items, dir, 0, looks[source].slots);
  const m = verifyShape(ref, result, dir);
  console.log(dir, m.iou, m.mae);
  if (dir === 'down') {
    const broken = createCanvas(1152, 1408);
    broken.getContext('2d').drawImage(result, 80, 0, 990, 1408);
    assert.throws(() => verifyShape(ref, broken, dir), /重组偏差|轮廓变化/);
  }
  for (const [slot, key] of Object.entries(demo)) assert(items[slot][key]);
}
const info = { id: source, body: 'female', name: '米拉' };
inventory(info, pack);
pack.clips['down-idle'][0].pop();
assert.throws(() => inventory(info, pack), /缺挂点/);

// Left/right naming differs between the standing art and older skeletons.
const { limbKey, bindToBase } = await import('./wardrobe-bind.js');
const a = { nearArm: { anchor: [450, 690] }, farArm: { anchor: [680, 690] } };
const b = { nearArm: a.farArm, farArm: a.nearArm };
assert.equal(limbKey('nearHand', 'down', a, b), 'farHand');
assert.equal(limbKey('nearHand', 'down', a, a), 'nearHand');
assert.equal(limbKey('nearHand', 'se', a, b), 'nearHand');
const neck = bindToBase(views.down, 'down', 'head', { head: { pivot: [90, 188], uv: [0, 0, 185, 197] } }, sheet)
  .head.box;
const coat = bindToBase(views.down, 'down', 'coat', { body: { pivot: [75, 29], uv: [0, 0, 145, 93] } }, sheet).body
  .box;
const { bones } = views.down;
assert(bones.head[2] + neck[1] + neck[3] > bones.body[2] + coat[1]);
assert(bones.body[2] + coat[1] + coat[3] > bones.skirt[2]);
