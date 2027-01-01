import test from 'node:test';
import assert from 'node:assert/strict';
import {materialFacts,readabilityLoss} from './atom-material-quality.mjs';
const source={},part={source,uv:[0,0,20,20]};
const layer={source,scaleX:.5,scaleY:.5,part:{x:0,y:0,width:20,height:20}};
const mask=new Set();for(let y=20;y<40;y++)for(let x=20;x<40;x++)mask.add(y*192+x);
test('standard ROI remains fixed when a tested texture shifts, coverage and interface error grow',()=>{
 const control={groups:{head:mask}};
 const good=materialFacts('hair',{layers:[{layer,mask}]},control,{head:part},'good');
 assert.equal(good.measurements.find(m=>m.id==='texture.density').value,2);
 assert.equal(good.measurements.find(m=>m.id==='assembly.requiredCoverage').value,0);
 const shifted=new Set([...mask].map(p=>p+20*192));
 const bad=materialFacts('hair',{layers:[{layer,mask:shifted}]},control,{head:part},'bad');
 assert.equal(bad.measurements.find(m=>m.id==='assembly.requiredCoverage').value,100);
 assert.equal(bad.measurements.find(m=>m.id==='geometry.interface').score,0);
});
test('normal-scale contribution ratio detects total loss and small existing features retain one pixel',()=>{
 assert.equal(readabilityLoss(90,10),0);
 assert.equal(readabilityLoss(90,0),100);
 assert.equal(readabilityLoss(3,1),0);
 assert.equal(readabilityLoss(0,0),null);
});
