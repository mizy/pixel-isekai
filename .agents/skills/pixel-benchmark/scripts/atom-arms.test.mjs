import { deflateSync } from 'node:zlib';
import test from 'node:test';
import assert from 'node:assert/strict';
import { armReview } from './atom-arms.mjs';
import { rasterizer, size } from './atom-layers.mjs';
import { compareReference, reviewBody } from './atom-body.mjs';
import { textureStats } from './atom-textures.mjs';
import { createCanvas } from '@napi-rs/canvas';
import { load } from '../../../../tools/workbench/frames.mjs';

const { drawSkin } = await load('animation');
const raster = rasterizer(drawSkin);
const source = createCanvas(40, 40);
source.getContext('2d').fillRect(0, 0, 40, 40);
function layer(name, x, y, w, h, scaleY = 1, rotation = 0) {
  return {
    name,
    x,
    y,
    part: { x: 0, y: 0, width: w, height: h, pivotX: w / 2, pivotY: 2 },
    scaleX: 1,
    scaleY,
    alpha: 1,
    rotation,
    source,
  };
}
const torso = layer('body', 90, 60, 24, 38),
  near = layer('nearArm', 103, 63, 9, 15),
  far = layer('farArm', 78, 63, 9, 15);
const receding = layer('farHand', 78, 74, 10, 20, 0.65),
  coming = layer('nearHand', 103, 74, 10, 20);
const frame = (layers) => raster({ layers, echoes: [], sheet: source });
const reasons = (f, d) => armReview(f, d, true).problems.map((p) => p.reason);
test('ATM-007 同轮廓改变绘制次序，只有错误的背向前臂压住衣服', () => {
  const correct = frame([receding, far, torso, near, coming]),
    wrong = frame([far, torso, receding, near, coming]);
  assert.deepEqual(correct.depth, wrong.depth);
  const owner = (f) => f.layers[f.owner[76 * size + 80] - 1].group;
  assert.equal(owner(correct), 'body');
  assert.equal(owner(wrong), 'farHand');
  assert(!reasons(correct, 'up').includes('hand-over-torso'));
  assert(reasons(wrong, 'up').includes('hand-over-torso'));
  assert(reasons(wrong, 'up').includes('receding-hand-over-sleeve'));
  assert(!reasons(wrong, 'down').includes('hand-over-torso'));
  assert(reasons(wrong, 'se').includes('far-arm-over-torso') === false);
  assert(reasons(frame([torso, far, receding, near, coming]), 'se').includes('far-arm-over-torso'));
});
test('ATM-006 收肘、悬空、垂腕和正常屈臂用不同的判据', () => {
  const pose = (elbow) => frame([torso, far, elbow, near, coming]);
  assert(reasons(pose(layer('farHand', 78, 70, 10, 24)), 'down').includes('short-upper-arm'));
  assert(!reasons(pose(layer('farHand', 78, 76, 10, 18)), 'down').includes('short-upper-arm'));
  assert(reasons(pose(layer('farHand', 56, 80, 10, 20)), 'down').includes('elbow-pivot'));
  const swing = (r) => frame([far, receding, torso, near, layer('nearHand', 92, 68, 8, 20, 1, r)]);
  assert(reasons(swing(0), 'se').includes('trailing-elbow-wrist'));
  assert(!reasons(swing(-1), 'se').includes('trailing-elbow-wrist'));
});
test('ATM-005/008 帽子不改变头骨标准，拒绝转向突变及未经确认的参考', () => {
  const joint = { near: [0, 1], farArm: [0, 4], nearArm: [1, 4] };
  const v = {
    mask: deflateSync(Buffer.from([255])).toString('base64'),
    skull: { h: 30, w: 25 },
    body: { h: 33, w: 22 },
    hat: { h: 19, w: 31 },
    height: 84,
    ratio: 2.8,
    neckOffset: 0,
    waist: 60,
    floor: 90,
    joints: joint,
    lengths: {
      near: { upper: 8, forearm: 11, leg: 18, handWidth: 6 },
      far: { upper: 8, forearm: 11, leg: 18, handWidth: 6 },
    },
  };
  const views = Array.from({ length: 8 }, () => structuredClone(v));
  const ref = { views: structuredClone(views), status: 'pending' };
  assert(compareReference(views, ref).length);
  ref.status = 'approved';
  assert.deepEqual(compareReference(views, ref), []);
  views[1].mask = deflateSync(Buffer.from([15])).toString('base64');
  assert(compareReference(views, ref).includes('1/silhouette'));
  views[0].hat.h *= 2;
  assert.deepEqual(reviewBody(views, 2.8), []);
  assert(compareReference(views, ref).includes('0/hat'));
  views[4].skull.h += 5;
  assert(reviewBody(views, 2.8).includes('skull-turn'));
});
test('ATM-009 孤点、透明针孔和浅色半透明边缘分别计数', () => {
  const p = new Uint8ClampedArray(12 * 12 * 4);
  for (let y = 3; y < 9; y++) for (let x = 3; x < 9; x++) p[4 * (y * 12 + x) + 3] = 255;
  p[4 * 65 + 3] = 0;
  p[4 * 13 + 3] = 255;
  p.set([255, 255, 255, 42], 4 * 15);
  const s = textureStats(p, 12, 12);
  assert.deepEqual([s.isolated, s.holes, s.fringe], [1, 1, 1]);
});

test('split cuff supplies the elbow, and the palm must overlap the cuff', () => {
  const sample = (x) =>
    reasons(
      frame([
        far,
        torso,
        near,
        coming,
        layer('farHand', x, 88, 10, 8),
        layer('farSleeve-cuff', 78, 74, 10, 18),
      ]),
      'down',
    );
  assert(!sample(78).includes('elbow-pivot'));
  assert(!sample(78).includes('open-wrist'));
  assert(sample(40).includes('open-wrist'));
});

test('分段前臂以肘点连接上臂，腕点与手掌分开检测',()=>{
  const forearm=layer('nearForearm',103,74,9,15);
  const check=x=>reasons(frame([torso,far,receding,near,forearm,layer('nearHand',x,87,9,8)]),'down');
  assert(!check(103).includes('elbow-pivot'));
  assert(!check(103).includes('open-wrist'));
  assert(check(122).includes('open-wrist'));
});

test('CAST-001 按正式裸头评分，成人含边界、露娜收紧，帽发和儿童不影响成人门禁', async () => {
  const { scoreProportion, measureProportion } = await import('./actor-proportion.mjs');
  const adult = { id: 'mira', body: 'female' };
  for (const body of ['male', 'female', 'tall', 'sturdy']) {
    for (const h of [300, 350, 400]) assert.equal(scoreProportion({ body }, h, 100).score, 100);
    for (const h of [299.999, 400.001, NaN]) assert.equal(scoreProportion({ body }, h, 100).score, 0);
  }
  const luna = { ...adult, id: 'luna' };
  assert.equal(scoreProportion(luna, 349, 100).pass, false);
  assert.equal(scoreProportion(luna, 350, 100).pass, true);
  assert.equal(scoreProportion(luna, 363, 64).pass, false);
  assert.equal(scoreProportion({ body: 'child' }, 275, 100), null);
  assert.equal(measureProportion(adult, () => null, drawSkin).pass, false);
  const sample = () => ({ layers: [layer('head', 160, 382, 40, 40), layer('hat', 160, 315, 40, 40)] });
  assert.equal(measureProportion(adult, sample, drawSkin).ratio, 3.5);
});
