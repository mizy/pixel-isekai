import {readBody} from './read-body.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadImage } from '@napi-rs/canvas';
import { validateFit } from './wardrobe-fit.mjs';
import { validLook } from './wardrobe-looks.js';
import { frontStride } from './shoulders.mjs';
const root = 'public/assets/actors/bodies/female-base';
const { views, catalog } = readBody('female');
const {width,height}=await loadImage('public/assets/actors/parts/common.webp');
const base=await loadImage(root+'.webp');
assert.deepEqual(Object.keys(views), ['down', 'se', 'right', 'ne', 'up']);
const mira = JSON.parse(readFileSync('art-source/characters/mira/parts.json'));
function checkShoulders(dir, { bones, items }) {
  const pose = mira.clips[dir + '-idle'][0];
  const point = (name) => pose.find(([index]) => mira.parts[index].id === name);
  const [, x, y, angle] = point('body');
  const r = (angle * Math.PI) / 180;
  for (const arm of ['nearArm', 'farArm']) {
    const [, u, v] = point(arm);
    const target = (u - x) * Math.cos(r) + (v - y) * Math.sin(r);
    const fitted = bones[arm][1] - bones.body[1] + items.coat.mira[arm].shoulderX;
    assert(Math.abs(fitted - target) <= 0.5, dir + arm + ' 肩点偏移');
  }
}
for (const [dir, view] of Object.entries(views)) checkShoulders(dir, view);
const narrow = structuredClone(views.down);
narrow.items.coat.mira.nearArm.shoulderX = 0;
assert.throws(() => checkShoulders('down', narrow), /肩点偏移/);
let count = 0;
for (const v of Object.values(views)) {
  validateFit(v, catalog, base.width, base.height,width,height);
  assert.deepEqual(Object.keys(v.frames), Object.keys(views.down.frames));
  for (const frames of Object.values(v.frames)) {
    assert(frames.length);
    for (const frame of frames) {
      assert.equal(new Set(frame.map((row) => row[0])).size, v.layers.length);
      assert(frame.every((row) => v.layers[row[0]] && row.every(Number.isFinite)));
      count++;
    }
  }
}
const { layers, frames } = views.down;
frontStride({ parts: layers, clips: { 'down-walk': frames.walk, 'down-run': frames.run } });
// Both cutouts must meet at the same projected elbow, even at maximum flexion.
function checkElbows({ layers, bones }, frame) {
  const part = (id) => frame.find(([i]) => layers[i].id === id);
  for (const side of ['near', 'far']) {
    const upper = side + 'Arm', lower = side + 'Hand';
    const [, x, y, angle, sx, sy] = part(upper);
    const [, u, v, , width, height] = part(lower);
    const dx = (bones[lower][1] - bones[upper][1]) * sx;
    const dy = (bones[lower][2] - bones[upper][2]) * sy;
    const r = (angle * Math.PI) / 180;
    const ex = x + dx * Math.cos(r) - dy * Math.sin(r);
    const ey = y + dx * Math.sin(r) + dy * Math.cos(r);
    assert(Math.hypot(ex - u, ey - v) < 1, '肘点错位');
    assert(Math.abs(height / width - 1) < 0.2, '手掌比例失真');
  }
}
for (const view of [views.down, views.up]) {
  for (const frame of view.frames.run) checkElbows(view, frame);
}
const broken = structuredClone(views.down.frames.run[0]);
const hand = broken.find(([i]) => views.down.layers[i].id === 'farHand');
hand[2] -= 20;
assert.throws(() => checkElbows(views.down, broken), /肘点错位/);
hand[2] += 20;
hand[5] = 0.5;
assert.throws(() => checkElbows(views.down, broken), /手掌比例失真/);
// The Hand origin is the elbow. Measure the projected fingertip as well.
function checkReach(run) {
  for (const [index, lead, trailing] of [[0, 'far', 'near'], [run.length / 2, 'near', 'far']]) {
    const point = (name) => run[index].find(([i]) => layers[i].id === name);
    const [id, , y, angle, , scale] = point(lead + 'Hand');
    const length = layers[id].uv[3] - layers[id].pivot[1];
    const tip = y + Math.cos(angle * Math.PI / 180) * length * scale;
    assert(Math.abs(angle) > 60 && tip < point('body')[2] + 160, '前手应横收至衣襟');
    assert(Math.abs(point(trailing + 'Arm')[3]) > 18, '后肘应打开');
  }
}
checkReach(frames.run);
const lowered = structuredClone(frames.run);
lowered[0].find(([i]) => layers[i].id === 'farHand')[3] = -35;
assert.throws(() => checkReach(lowered), /前手/);
assert(validLook({ coat: 'mira', hair: 'bob', hat: 'none' }, catalog));
assert(!validLook({ hair: 'missing' }, catalog));
assert(!validLook({ wrong: 'none' }, catalog));
assert(!validLook({ hat: 'constructor' }, catalog));
const reject = (edit, message) => {
  const items = structuredClone(views.right.items);
  edit(items);
  assert.throws(() => validateFit({ items, layers: views.right.layers }, catalog, base.width, base.height,width,height), message);
};
reject((i) => delete i.coat.mira.nearHand, /袖口/);
reject((i) => delete i.shoes.guild.farBoot, /挂点/);
reject((i) => (i.shoes.mira.nearBoot.box[3] += 8), /靴底/);
reject((i) => (i.coat.guild.body.hideBelow = -500), /遮挡/);
reject((i) => (i.hair.mira.head.native.uv[0] = width), /越界/);
console.log('五向试装检查通过', count, '帧', Object.keys(catalog).length, '槽');
