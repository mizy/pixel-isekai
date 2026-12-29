import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const {townResidenceSpec,townResidenceArt}=(await runnerImport(resolve('src/world/generation/town-residence-art.ts'),{configFile:false})).module;
const {townBuildings}=(await runnerImport(resolve('src/world/buildings/placement.ts'),{configFile:false})).module;
const source='art-source/town-residences-v1',dest='public/assets/ai/env';
const receipt=JSON.parse(fs.readFileSync(source+'/baked/manifest.json','utf8'));
const env=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('six original, individually mapped residences use exact native footprints, and no other house is replaced',()=>{
 assert.equal(receipt.hdScale,3);assert.equal(receipt.assets.length,6);
 assert.equal(sha(source+'/original-atlas.png'),receipt.originalSha256);
 const existing=townBuildings(),matched=existing.filter(b=>townResidenceSpec(b));
 assert.equal(matched.length,6);assert.ok(existing.filter(b=>b.kind!=='house').every(b=>townResidenceSpec(b)===null));
 for(const a of receipt.assets){
  const b=matched.find(b=>townResidenceSpec(b).id===a.id);assert.ok(b);
  assert.deepEqual([b.tx,b.tz,b.tw,b.th],a.footprint);assert.equal(townResidenceSpec(b).door,a.visualDoorOffset);
  assert.equal(townResidenceSpec({...b,tx:b.tx+1}),null);
  assert.deepEqual(env.buildings['town-residence-'+a.id],{file:'town-residences/'+a.id+'.webp',ox:a.ox,oy:a.oy});
  assert.equal(a.alphaExact,true);assert.ok(a.compositePSNR>38);
  assert.equal(sha(source+'/baked/'+a.id+'.png'),a.sourceSha256);
  assert.equal(sha(dest+'/town-residences/'+a.id+'.webp'),a.runtimeSha256);
 }
 assert.ok(receipt.assets.reduce((n,x)=>n+x.bytes,0)<550000);
});
test('body keeps native foot and aspect ratio; smoke alone is animated and missing art is a safe fallback',()=>{
 const buildings=Object.fromEntries(receipt.assets.map(a=>['town-residence-'+a.id,{img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3},ox:a.ox,oy:a.oy}]));
 let smoke=0;
 for(const b of townBuildings()){
  const def=townResidenceSpec(b),j=townResidenceArt(b,{hdScale:3,buildings});
  if(!def){assert.equal(j,null);continue;}
  const a=receipt.assets.find(a=>a.id===def.id);
  assert.equal(j.body.y,(b.tz+b.th)*16);
  assert.equal(j.body.y1,j.body.y+2);
  assert.equal(j.body.x1-j.body.x0,a.logicalWidth);assert.equal(j.body.y1-j.body.y0,a.logicalHeight);
  assert.ok(j.door>=(b.tx*16)&&j.door<=(b.tx+b.tw)*16);
  assert.equal(j.body.motion,undefined);
  assert.equal(townResidenceArt(b,null),null);
  if(j.smoke){smoke++;assert.equal(j.smoke.motion,'town');assert.ok(j.smoke.x1-j.smoke.x0<=24);assert.ok(j.smoke.y1-j.smoke.y0<=24);}
 }
 assert.equal(smoke,2);
});
