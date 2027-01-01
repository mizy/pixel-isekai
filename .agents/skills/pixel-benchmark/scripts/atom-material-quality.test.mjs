import test from 'node:test';
import assert from 'node:assert/strict';
import {materialFacts,readabilityLoss} from './atom-material-quality.mjs';
const source={},part={source,uv:[0,0,20,20]};
const layer={name:'head',source,scaleX:.5,scaleY:.5,part:{x:0,y:0,width:20,height:20}};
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
test('small standard interface requests same native high-resolution frame and keeps logical units',()=>{
 const tiny=new Set([20*192+20,21*192+20,22*192+20,23*192+20]);
 const fallback=[];const highMask=new Set();
 for(let y=80;y<120;y++)for(let x=80;x<120;x++)highMask.add(y*768+x);
 const small2=new Set([40*384+40,41*384+40,42*384+40,43*384+40]);
 const result=materialFacts('hair',{layers:[{layer,mask:tiny}]},{groups:{head:tiny}},{head:part},'tiny',{highResolution(f){
  fallback.push(f);const m=f===2?small2:highMask;return {frame:{layers:[{layer,mask:m}]},control:{groups:{head:m}}};
 }});
 assert.deepEqual(fallback,[2,4]);assert.equal(result.pending.length,0);assert.equal(result.measurements.find(m=>m.id==='geometry.interface').value,0);
 assert.match(result.measurements.find(m=>m.id==='geometry.interface').reason,/4x native/);
});

test('fully disconnected face is a hard error while optional hair silhouette is diagnosed',()=>{
 const moved=new Set([...mask].map(p=>p+25*192));
 const args=[{layers:[{layer,mask:moved}]},{groups:{head:mask}},{head:part},'detached'];
 assert.equal(materialFacts('face',...args).measurements.find(m=>m.id==='geometry.interface').hard,true);
 assert.equal(materialFacts('hair',...args).measurements.find(m=>m.id==='geometry.interface').hard,false);
});
