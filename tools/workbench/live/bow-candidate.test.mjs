import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bowCandidate } from './bow-candidate.js';

const part={x:5,y:8,width:15,height:46,pivotX:7,pivotY:24,tipLength:17,u:0,v:0};
const original={name:'near-blade',part,x:12,y:13,rotation:.45,scaleX:2,scaleY:3,alpha:1};
const overlays=['bow-top','bow-bottom','shaft','arrowhead','nearHand'].map(name=>({name}));
const rig={layers:[...overlays,original],nearHand:{x:12,y:13},farHand:{x:2,y:3},tip:{x:34,y:45}};
const source={width:60,height:184};
const candidate={source,density:4,part:{...part,x:0,y:0,width:60,height:184,pivotX:28,pivotY:96,tipLength:68}};
test('studio bow visual opt-in preserves native line, arrow, body and pose layers',()=>{
  const next=bowCandidate(rig,candidate);
  assert.notEqual(next,rig);assert.equal(next.layers.length,rig.layers.length);
  assert(next.layers.slice(0,-1).every((layer,i)=>layer===overlays[i]));
  const body=next.layers.at(-1);
  assert.equal(body.source,source);
  assert.deepEqual([body.scaleX,body.scaleY,body.x,body.y,body.rotation],[.5,.75,12,13,.45]);
  assert.equal(next.tip,rig.tip);assert.equal(next.nearHand,rig.nearHand);assert.equal(next.farHand,rig.farHand);
  assert.equal(rig.layers.at(-1),original);
});
test('reject incompatible art frame and changed native frame; no bow means no replacement',()=>{
  assert.throws(()=>bowCandidate(rig,{...candidate,part:{...candidate.part,pivotX:27}}),/原视觉框/);
  assert.throws(()=>bowCandidate({...rig,layers:[{...original,part:{...original.part,width:16}}]},candidate),/原生弓部件框改变/);
  const cast={...rig,layers:overlays};assert.equal(bowCandidate(cast,candidate),cast);
});
