import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {finaleBossFrame,finaleBossSheet,FINALE_ATLAS,FINALE_BOSSES} from '../../scripts/final-two-boss-sprites.mjs';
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
const colors={chroma_devourer:[242,216,154],unfinished_self:[37,43,81]};
for(const kind of FINALE_BOSSES){
 test(kind+' deterministic 1152×384 atlas',()=>{
  assert.deepEqual(FINALE_ATLAS,{width:72,height:96,columns:16,rows:4,footY:84});
  const f=finaleBossSheet(kind),dir=mkdtempSync(join(tmpdir(),kind));
  try{assert.equal(f.w,1152);assert.equal(f.h,384);const file=join(dir,kind+'.png');writePng(file,f);assert.deepEqual(readFileSync(file),readFileSync('public/assets/monsters/'+kind+'.png'));}
  finally{rmSync(dir,{recursive:true,force:true});}
 });
 test(kind+' connected silhouette, edge safety and fixed ground anchor',()=>{
  for(let r=0;r<4;r++)for(let i=0;i<16;i++){
   const m=geometry(finaleBossFrame(kind,r,i)),label=kind+' '+r+'/'+i+' '+JSON.stringify(m);
   assert.ok(m.count>950,label);assert.equal(m.count,m.connected,label);
   assert.ok(m.left>=2&&m.right<70&&m.top>=2&&m.bottom===84,label);
  }
 });
 test(kind+' phase changes and mirrored four directions',()=>{
  for(let i=0;i<16;i++){
   const l=finaleBossFrame(kind,2,i),r=finaleBossFrame(kind,3,i);
   for(let y=0;y<96;y++)for(let x=0;x<72;x++)for(let c=0;c<4;c++)assert.equal(l.data[(y*72+x)*4+c],r.data[(y*72+71-x)*4+c]);
   assert.notEqual(hash(finaleBossFrame(kind,0,i)),hash(finaleBossFrame(kind,1,i)));
  }
  for(let r=0;r<4;r++){
   const frames=Array.from({length:16},(_,i)=>finaleBossFrame(kind,r,i));
   for(const [a,b] of [[0,4],[4,6],[6,10],[10,14],[14,16]])assert.equal(new Set(frames.slice(a,b).map(hash)).size,b-a,kind+' '+r+' '+a);
   assert.notEqual(hash(frames[4]),hash(frames[12]));assert.notEqual(hash(frames[7]),hash(frames[9]));
  }
 });
 test(kind+' face or blank mask visible at actual 24×32; none on back',()=>{
  for(let r=0;r<4;r++)for(let i=0;i<16;i++){
   const f=finaleBossFrame(kind,r,i);let n=0;
   for(let y=0;y<32;y++)for(let x=0;x<24;x++){
    const p=((y*3+1)*72+x*3+1)*4;if(f.data[p+3]&&colors[kind].every((v,j)=>f.data[p+j]===v))n++;
   }
   if(r===1)assert.equal(n,0,kind+' rear '+i);else assert.ok(n>0,kind+' '+r+'/'+i);
  }
 });
}
test('two designs have significantly different native silhouette, not recolors',()=>{
 for(let r=0;r<4;r++)for(let a=0;a<FINALE_BOSSES.length;a++)for(let b=a+1;b<FINALE_BOSSES.length;b++){
  const f=finaleBossFrame(FINALE_BOSSES[a],r,4),g=finaleBossFrame(FINALE_BOSSES[b],r,4);
  let n=0;for(let y=0;y<96;y++)for(let x=0;x<72;x++)if(alpha(f,x,y)!==alpha(g,x,y))n++;
  assert.ok(n>500,[r,a,b,n].join('/'));
 }
});
test('invalid atlas requests reject',()=>{
 for(const args of [['bad',0,0],[FINALE_BOSSES[0],-1,0],[FINALE_BOSSES[1],4,0],[FINALE_BOSSES[1],0,16]])assert.throws(()=>finaleBossFrame(...args),RangeError);
});
function nativeMask(f){
 const a=new Set();for(let y=0;y<32;y++)for(let x=0;x<24;x++)if(alpha(f,x*3+1,y*3+1))a.add(y*24+x);return a;
}
const width=mask=>Math.max(...[...mask].map(n=>n%24))-Math.min(...[...mask].map(n=>n%24))+1;
const symDiff=(a,b)=>[...a].filter(n=>!b.has(n)).length+[...b].filter(n=>!a.has(n)).length;
function color(f,hex,native=false){
 const val=parseInt(hex,16),rgb=[val>>16,(val>>8)&255,val&255];let n=0,xSum=0,ySum=0;
 for(let y=native?1:0;y<f.h;y+=native?3:1)for(let x=native?1:0;x<f.w;x+=native?3:1){
  const i=(y*f.w+x)*4;if(f.data[i+3]&&rgb.every((a,k)=>f.data[i+k]===a)){n++;xSum+=x;ySum+=y;}
 }
 return {n,x:xSum/n,y:ySum/n};
}
test('devourer: three native mineral colors collapse and return, four directions',()=>{
 for(let r=0;r<4;r++){
  const [idle,charge,opened]=[4,12,9].map(i=>finaleBossFrame('chroma_devourer',r,i));
  for(const h of ['ca797e','d8b76c','73b8a3']){
   assert.ok(color(idle,h,true).n>=2,'idle pigment '+r+'/'+h);
   assert.equal(color(charge,h,false).n,0,'retracted pigment '+r+'/'+h);
   assert.ok(color(opened,h,true).n>=4,'restored pigment '+r+'/'+h);
  }
  if(r!==1){assert.equal(color(charge,'40253f').n,0);assert.ok(color(opened,'40253f',true).n>=20,'open mouth '+r);}
  const [a,b,c]=[idle,charge,opened].map(nativeMask);
  const width=s=>Math.max(...[...s].map(n=>n%24))-Math.min(...[...s].map(n=>n%24))+1;
  assert.ok(width(b)<=width(a)-2&&width(c)>=width(b)+4,'compressed silhouette '+r);
  assert.ok(symDiff(b,c)>=90,'expanded silhouette '+r);
 }
});
test('unfinished self: visible hero palette, incomplete parchment and real brush poses at 24×32',()=>{
 for(let r=0;r<4;r++){
  const [idle,charge,action]=[4,12,9].map(i=>finaleBossFrame('unfinished_self',r,i));
  for(const f of [idle,charge,action]){
   for(const h of ['59d6f2','3350b8','e4d9bd','aa825f'])assert.ok(color(f,h,true).n>=3,'identity color '+r+'/'+h);
   if(r!==1)assert.ok(color(f,'f0c75a',true).n>=1,'belt identity '+r);
  }
  const a=color(charge,'9bd9cf',true),b=color(action,'9bd9cf',true);
  assert.ok(a.n>=4&&b.n>=3&&b.y-a.y>=36,'brush remains visible and moves across body '+r);
  assert.ok(symDiff(nativeMask(charge),nativeMask(action))>=45,'distinct poses '+r);
 }
});
