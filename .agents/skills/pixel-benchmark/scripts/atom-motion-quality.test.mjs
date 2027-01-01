import test from 'node:test';
import assert from 'node:assert/strict';
import {capturedResidual,motionSequence,actionPose,phaseList} from './atom-motion-quality.mjs';
const sdk=await import('mz-animate/core');
const source={},piece={source,uv:[0,0,10,10]};
const layer=(name,x,y,rotation=0)=>({name,source,x,y,rotation,part:{x:0,y:0,width:10,height:10}});
const frame=(x,y,offset,tick)=>({residual:capturedResidual({layers:[layer('head',x+offset,y)]},{layers:[layer('head',x,y)]},{head:piece}),totalPieces:1,observedPieces:1,tick});
test('actual moving control cancels expected pose travel without masking local attachment jump',()=>{
 const frames=[frame(10,10,0,0),frame(22,15,0,40),frame(36,16,0,80)];
 const actual=motionSequence(sdk.inspectMotion,'run','base',frames);
 if(typeof sdk.inspectMotion !== 'function') {
  assert.equal(actual.measurements.length,0);assert.match(actual.pending[0].reason,/not available/);return;
 }
 assert.equal(actual.issues.length,0);assert(actual.measurements.every(m=>m.score===100));
 const bad=motionSequence(sdk.inspectMotion,'run','jump',[...frames.slice(0,2),frame(36,16,7,80)]);
 assert(bad.issues.some(x=>x.code==='jump'&&x.actual===7));
 assert(bad.measurements.some(x=>x.id==='motion.continuity'&&x.score===0));
});
test('source-following rotated local offsets remain stable',()=>{
 const candidate=layer('head',33,40,Math.PI/2),control=layer('head',35,40,Math.PI/2);
 const r=capturedResidual({layers:[candidate]},{layers:[control]},{head:piece});
 assert(Math.abs(r.bones['head/0'][0])<.00001);assert.equal(r.bones['head/0'][1],2);
 assert.equal(r.pending.length,0);
});
test('no SDK capability is pending and missing actual source cannot get motion coverage 100',()=>{
 const a=motionSequence(undefined,'attack','any',[]);assert.equal(a.measurements.length,0);assert(a.pending.length);
 if(sdk.inspectMotion){
  const missing={...frame(1,1,0,0),observedPieces:0};
  const r=motionSequence(sdk.inspectMotion,'run','missing',[missing]);
  assert.equal(r.measurements.find(x=>x.id==='motion.coverage').score,0);
 }
});
test('actual game action request uses matching channel, full samples do not duplicate cycle endpoint',()=>{
 assert.deepEqual(actionPose('walk',.25,20),{time:.2,moving:true,sprint:false,stride:.25});
 assert.equal(actionPose('attack',.5,16).strike,0);
 assert.equal(actionPose('cast',0,26).cast,.001);
 assert.deepEqual(phaseList('run','full',4),[0,.25,.5,.75]);
 assert.deepEqual(phaseList('attack','full',3),[0,.5,1]);
});

test('two shoes sharing the exact atlas rectangle remain independently bound to near/far bones',()=>{
 const parts={near:piece,far:piece},control={layers:[layer('near',10,20),layer('far',30,25)]};
 const candidate={layers:[layer('farShoe',30,25),layer('nearShoe',10,20)]};
 const result=capturedResidual(candidate,control,parts);
 assert.deepEqual(result.bones,{'near/0':[0,0,0],'far/0':[0,0,0]});
 assert.equal(result.pending.length,0);
});
