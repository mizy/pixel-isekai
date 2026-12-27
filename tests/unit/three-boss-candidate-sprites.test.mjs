import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {candidateBossFrame,candidateBossSheet,CANDIDATE_ATLAS,CANDIDATE_BOSSES} from '../../scripts/three-boss-candidate-sprites.mjs';
import {writePng} from '../../scripts/pixel-buffer.mjs';
const alpha=(f,x,y)=>f.data[(y*f.w+x)*4+3]!==0;
const hash=f=>createHash('sha256').update(f.data).digest('hex');
function geometry(f){
 let left=f.w,top=f.h,right=-1,bottom=-1,count=0,start;
 for(let y=0;y<f.h;y++)for(let x=0;x<f.w;x++)if(alpha(f,x,y)){
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;start??=y*f.w+x;
 }
 const visited=new Set(),q=start===undefined?[]:[start];
 for(let i=0;i<q.length;i++){
  const k=q[i];if(visited.has(k))continue;visited.add(k);const x=k%f.w,y=Math.floor(k/f.w);
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const a=x+dx,b=y+dy,id=b*f.w+a;if(a>=0&&a<f.w&&b>=0&&b<f.h&&alpha(f,a,b)&&!visited.has(id))q.push(id);
  }
 }
 return{left,top,right,bottom,count,connected:visited.size};
}
const colors={moon_water_demon:[255,229,166],broken_thread_knight:[255,214,155],faceless_puppet:[246,233,206]};
for(const kind of CANDIDATE_BOSSES){
 test(kind+' deterministic 1152×384 atlas',()=>{
  assert.deepEqual(CANDIDATE_ATLAS,{width:72,height:96,columns:16,rows:4,footY:84});
  const f=candidateBossSheet(kind),dir=mkdtempSync(join(tmpdir(),kind));
  try{assert.equal(f.w,1152);assert.equal(f.h,384);const file=join(dir,kind+'.png');writePng(file,f);assert.deepEqual(readFileSync(file),readFileSync('public/assets/monsters/'+kind+'.png'));}
  finally{rmSync(dir,{recursive:true,force:true});}
 });
 test(kind+' connected silhouette, edge safety and fixed ground anchor',()=>{
  for(let r=0;r<4;r++)for(let i=0;i<16;i++){
   const m=geometry(candidateBossFrame(kind,r,i)),label=kind+' '+r+'/'+i+' '+JSON.stringify(m);
   assert.ok(m.count>950,label);assert.equal(m.count,m.connected,label);
   assert.ok(m.left>=2&&m.right<70&&m.top>=2&&m.bottom===84,label);
  }
 });
 test(kind+' phase changes and mirrored four directions',()=>{
  for(let i=0;i<16;i++){
   const l=candidateBossFrame(kind,2,i),r=candidateBossFrame(kind,3,i);
   for(let y=0;y<96;y++)for(let x=0;x<72;x++)for(let c=0;c<4;c++)assert.equal(l.data[(y*72+x)*4+c],r.data[(y*72+71-x)*4+c]);
   assert.notEqual(hash(candidateBossFrame(kind,0,i)),hash(candidateBossFrame(kind,1,i)));
  }
  for(let r=0;r<4;r++){
   const frames=Array.from({length:16},(_,i)=>candidateBossFrame(kind,r,i));
   for(const [a,b] of [[0,4],[4,6],[6,10],[10,14],[14,16]])assert.equal(new Set(frames.slice(a,b).map(hash)).size,b-a,kind+' '+r+' '+a);
   assert.notEqual(hash(frames[4]),hash(frames[12]));assert.notEqual(hash(frames[7]),hash(frames[9]));
  }
 });
 test(kind+' face or blank mask visible at actual 24×32; none on back',()=>{
  for(let r=0;r<4;r++)for(let i=0;i<16;i++){
   const f=candidateBossFrame(kind,r,i);let n=0;
   for(let y=0;y<32;y++)for(let x=0;x<24;x++){
    const p=((y*3+1)*72+x*3+1)*4;if(f.data[p+3]&&colors[kind].every((v,j)=>f.data[p+j]===v))n++;
   }
   if(r===1)assert.equal(n,0,kind+' rear '+i);else assert.ok(n>0,kind+' '+r+'/'+i);
  }
 });
}
test('three designs have significantly different native silhouette, not recolors',()=>{
 for(let r=0;r<4;r++)for(let a=0;a<CANDIDATE_BOSSES.length;a++)for(let b=a+1;b<CANDIDATE_BOSSES.length;b++){
  const f=candidateBossFrame(CANDIDATE_BOSSES[a],r,4),g=candidateBossFrame(CANDIDATE_BOSSES[b],r,4);
  let n=0;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(alpha(f,x,y)!==alpha(g,x,y))n++;
  assert.ok(n>500,[r,a,b,n].join('/'));
 }
});
test('invalid atlas requests reject',()=>{
 for(const args of [['bad',0,0],[CANDIDATE_BOSSES[0],-1,0],[CANDIDATE_BOSSES[1],4,0],[CANDIDATE_BOSSES[2],0,16]])assert.throws(()=>candidateBossFrame(...args),RangeError);
});
function nativeMask(f){
 const a=new Set();for(let y=0;y<32;y++)for(let x=0;x<24;x++)if(alpha(f,x*3+1,y*3+1))a.add(y*24+x);return a;
}
const width=mask=>Math.max(...[...mask].map(n=>n%24))-Math.min(...[...mask].map(n=>n%24))+1;
const symDiff=(a,b)=>[...a].filter(n=>!b.has(n)).length+[...b].filter(n=>!a.has(n)).length;
test('water and puppet have visibly compressed and expanded silhouettes at native size',()=>{
 for(const k of ['moon_water_demon','faceless_puppet'])for(let r=0;r<4;r++){
  const [idle,charge,action,hurt]=[4,12,9,14].map(i=>nativeMask(candidateBossFrame(k,r,i)));
  assert.ok(width(charge)<=width(idle)-2,k+' compressed '+r);
  assert.ok(width(action)>=width(idle)+2,k+' expanded '+r);
  for(const [a,b] of [[idle,charge],[idle,action],[idle,hurt],[action,hurt]])assert.ok(symDiff(a,b)>25,k+' phase ambiguity '+r);
 }
});
test('knight exposes raised snapped blade rather than hiding behind the head; dropped blade distinct',()=>{
 const blade=f=>{let n=0,ySum=0;for(let y=0;y<96;y++)for(let x=0;x<72;x++){
  const i=(y*72+x)*4;if(f.data[i]===183&&f.data[i+1]===215&&f.data[i+2]===213){n++;ySum+=y;}
 }return{count:n,height:ySum/n};};
 for(let r=0;r<4;r++){
  const [idle,charge,action]=[4,12,9].map(i=>blade(candidateBossFrame('broken_thread_knight',r,i)));
  assert.ok(charge.count>=100&&action.count>=100,r+' blade occlusion');
  assert.ok(charge.height<idle.height-15&&action.height>idle.height+20,r+' blade phase');
 }
});
