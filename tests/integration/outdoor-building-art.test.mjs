import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const { worldLayout }=await load('src/world/generation/layout.ts');
const { outdoorBuildingArtJob }=await load('src/world/generation/outdoor-building-art.ts');
const src=JSON.parse(readFileSync('art-source/interior-isekai-v1/studies/outdoor-building-props/baked/art.json','utf8'));
const dir='public/assets/ai/env',manifest=JSON.parse(readFileSync(dir+'/env.json','utf8'));
test('three staged source buildings retain exact footprint, native anchor, depth and fallback',()=>{
 const images={};
 for(const a of src.assets){
  const entry=manifest.buildings[a.id],data=readFileSync(dir+'/'+entry.file);
  assert.equal(entry.file,'buildings/'+a.id+'.webp');
  assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');
  assert.deepEqual([entry.ox,entry.oy],[a.tile[2]*16/2-a.anchor.x,a.tile[3]*16-a.anchor.y]);
  images[a.id]={...entry,img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3}};
 }
 const env={hdScale:3,buildings:images};
 for(const mode of ['full','streets','base']){
  const world=worldLayout(mode);
  for(const a of src.assets){
   const [x,z,w,h]=a.tile,b=world.buildings.find(b=>b.tx===x&&b.tz===z&&b.tw===w&&b.th===h);
   assert.ok(b);assert.equal(outdoorBuildingArtJob(b,null),null);
   const j=outdoorBuildingArtJob(b,env),calls=[];
   assert.ok(j);assert.equal(j.y,(z+h)*16);assert.equal(j.radius,w*8);
   assert.deepEqual([j.x0+a.anchor.x,j.y0+a.anchor.y],[x*16+w*8,(z+h)*16]);
   assert.deepEqual([j.x1-j.x0,j.y1-j.y0],[a.logicalWidth,a.logicalHeight]);
   j.draw({drawImage:(...a)=>calls.push(a),imageSmoothingEnabled:true});
   assert.deepEqual(calls,[[images[a.id].img,j.x0,j.y0,a.logicalWidth,a.logicalHeight]]);
   for(let yy=z;yy<z+h;yy++)for(let xx=x;xx<x+w;xx++)assert.ok(world.query.circleBlocked(xx*16+8,yy*16+8,6));
  }
  assert.equal(world.buildings.filter(b=>outdoorBuildingArtJob(b,env)).length,3);
 }
 assert.equal(readdirSync(dir+'/buildings').filter(f=>src.assets.some(a=>f===a.id+'.webp')).length,3);
});
