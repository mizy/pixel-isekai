import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {diagnose} from '../../.agents/skills/pixel-character-factory/scripts/pixel-diff.mjs';

function sample(dx=0,dy=0){
  const canvas=createCanvas(256,256),c=canvas.getContext('2d');
  c.fillStyle='#edca98';
  c.fillRect(0,140,256,116);
  c.fillStyle='#abcdef';
  c.fillRect(60+dx,55+dy,24,24);
  return canvas;
}
const bones={nearArm:['chest',72,67]};
test('identical rest poses have no hot pixels or shift',()=>{
  const {report:r}=diagnose(sample(),sample(),bones);
  assert.ok(r.pass&&r.exact);
  assert.equal(r.joints.nearArm.shift,null);
  assert.deepEqual(r.hotspots,[]);
});
test('local displacement remains visible when the overall gate passes',()=>{
  const {report:r}=diagnose(sample(),sample(4,-3),bones);
  assert.ok(r.pass&&!r.exact);
  assert.equal(r.missing,156);
  assert.equal(r.extra,156);
  assert.deepEqual(r.joints.nearArm.shift.offset,[4,-3]);
  assert.deepEqual(r.hotspots[0].box,[48,48,96,96]);
});
test('color errors and a translucent edge are measured separately from silhouette',()=>{
  const b=sample(),ctx=b.getContext('2d');
  ctx.fillStyle='#000';
  ctx.fillRect(0,140,256,116);
  ctx.fillStyle='rgba(0,0,0,.25)';
  ctx.fillRect(1,1,1,1);
  const {report:r}=diagnose(sample(),b);
  assert.equal(r.iou,1);
  assert.equal(r.color,256*116+1);
  assert.ok(!r.pass&&r.mae>10);
});
test('reject empty pairs and inconsistent geometry, including equal pixel counts',()=>{
  assert.throws(()=>diagnose(createCanvas(4,4),createCanvas(4,4)),/空站姿/);
  assert.throws(()=>diagnose(createCanvas(4,4),createCanvas(8,2)),/宽高/);
});
