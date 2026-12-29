import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PAPER_THRESHOLDS,paintPaperThreshold,paintPaperMotion,paintPaperDoorCutaway} from './studio-paper-motion.mjs';
const layouts=['studio-first-hall','studio-deep-paper-hall','studio-final-paper-canvas'].map(d=>JSON.parse(fs.readFileSync(new URL(d+'/layout.json',import.meta.url),'utf8')));
test('all three art candidates share a 48 px open threshold, 10 px lip and stable trim foot anchor',()=>{
 assert.deepEqual(PAPER_THRESHOLDS,{north:32,side:8,lip:10,width:48,trimAnchor:7});
 for(const l of layouts){
  const [west,north,w,h]=l.floor,d=l.door??l.proposedSouthThreshold;
  const [x,y]=d.at;assert.equal(y,north+h);assert.equal(d.width,48);
  const r=[],trim=[];paintPaperThreshold((...z)=>r.push(z),(...z)=>trim.push(z),west,y,w,x);
  assert.equal(r.length,4);assert.deepEqual(trim,[['door_trim',x,y+7]]);
  for(const [px,py,ww,hh] of r){assert.equal(py,y);assert.ok(hh===2||hh===10);assert.ok(px+ww<=x-24||px>=x+24);}
  trim.length=0;paintPaperThreshold(()=>{},(...z)=>trim.push(z),west,y,w,x,false);assert.deepEqual(trim,[]);
 }
});
test('paper movement preserves the pinned upper slice, original source and layer extent',()=>{
 for(const [id,w,h,ax,ay] of [['pinned_studies',50,31,25,29],['torn_folio',48,32,24,30]]){
  const a={img:{},logicalWidth:w,logicalHeight:h,anchor:{x:ax,y:ay}};
  const frame=t=>{const r=[];assert.equal(paintPaperMotion({drawImage:(...p)=>r.push(p)},a,id,50,60,t),true);return r;};
  const a0=frame(0),a1=frame(1.5);assert.deepEqual(a0[0],a1[0]);
  assert.notDeepEqual(a0,a1);
  for(const p of [...a0,...a1]){
   assert.equal(p[0],a.img);assert.ok(p[1]>=0&&p[2]>=0&&p[1]+p[3]<=w*3&&p[2]+p[4]<=h*3);
   assert.ok(p[5]>=50-ax-2&&p[5]+p[7]<=50-ax+w+2&&p[6]>=60-ay&&p[6]+p[8]<=60-ay+h);
  }
 }
});
test('entry cutaway keeps the original lower jambs and foot anchor while removing upper arch for near player',()=>{
 const a={img:{},logicalWidth:48,logicalHeight:42,anchor:{x:24,y:40}},r=[];
 const c={drawImage:(...p)=>r.push(p)};
 paintPaperDoorCutaway(c,a,144,231,true);paintPaperDoorCutaway(c,a,144,231,false);
 assert.deepEqual(r[0], [a.img,0,60,144,66,120,211,48,22]);
 assert.deepEqual(r[1], [a.img,0,0,144,126,120,191,48,42]);
 assert.equal(r[0][6]+r[0][8],r[1][6]+r[1][8]);
});
