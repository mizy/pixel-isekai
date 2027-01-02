import assert from'node:assert/strict';import test from'node:test';import{readFileSync}from'node:fs';import{createCanvas,loadImage}from'@napi-rs/canvas';import{hash}from'./scene-metrics.mjs';
import{gpuMetric as sharedGpuMetric}from'./scene-gpu.mjs';
const root=new URL('../../../../art-source/scene-kit-v1/dot-shared-static-atlas-v1/',import.meta.url),m=JSON.parse(readFileSync(new URL('manifest.json',root)));
async function decode(b){const i=await loadImage(b),c=createCanvas(i.width,i.height),g=c.getContext('2d');g.drawImage(i,0,0);return {g,w:c.width,h:c.height};}
for(const row of m.sets)test('actual shared atlas '+row.density+'x covers all 48 source sprites, exact RGBA and border extrusion',async()=>{
 const bytes=readFileSync(new URL(row.atlas,root));assert.equal(hash(bytes),row.atlasSha256);
 const atlas=await decode(bytes);assert.deepEqual([atlas.w,atlas.h],row.size);
 assert.equal(row.frames.length,48);assert.equal(new Set(row.frames.map(f=>f.id)).size,48);
 const occupied=new Set();
 for(const f of row.frames){
  const bytes=readFileSync(f.source);assert.equal(hash(bytes),f.sourceSha256);const src=await decode(bytes),[x,y,w,h]=f.frame;
  assert.deepEqual([w,h],[src.w,src.h]);assert(x>=2&&y>=2&&x+w+2<=atlas.w&&y+h+2<=atlas.h);
  assert.deepEqual(atlas.g.getImageData(x,y,w,h).data,src.g.getImageData(0,0,w,h).data);
  for(const [sx,sy,ax,ay]of [[0,0,x-1,y-1],[w-1,0,x+w,y-1],[0,h-1,x-1,y+h],[w-1,h-1,x+w,y+h],[0,Math.floor(h/2),x-1,y+Math.floor(h/2)]]){
   assert.deepEqual(atlas.g.getImageData(ax,ay,1,1).data,src.g.getImageData(sx,sy,1,1).data);
  }
  const cell=[x,y,w,h].join('/');assert(!occupied.has(cell));occupied.add(cell);
 }
});
test('unchanged shared pressure gate refuses repeated uploads and draws over 32',()=>{
 const row=(draws,uploads)=>({samples:Array.from({length:40},()=>({draws,gpuPassMs:1})),probe:{uploads,bytes:12*1024*1024}});
 assert.equal(sharedGpuMetric([row(63,[1])]).ok,false);assert.equal(sharedGpuMetric([row(1,[2])]).ok,false);assert.equal(sharedGpuMetric([row(1,[1])]).ok,true);
});
