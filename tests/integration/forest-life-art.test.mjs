import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {isForestWatchpost}=await load('src/world/generation/forest-watchpost.ts');
const {forestWatchpostArt,forestLifeDetails,forestLifeGroundJob}=await load('src/world/generation/forest-life-art.ts');
const {addForestTrailScenery}=await load('src/world/generation/forest-trail-art.ts');
const w=worldLayout('full'),src='art-source/forest-life-v1',dest='public/assets/ai/env';
const m=JSON.parse(fs.readFileSync(src+'/baked/manifest.json','utf8')),manifest=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const env={hdScale:3,buildings:{},props:{}};
for(const a of m.assets){const v={img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3},ox:a.ox,oy:a.oy};if(a.kind==='building')env.buildings['forest-life-'+a.id]=v;else env.props['forest-life-'+a.id]=[v];}
test('nine authored forest resources match the original atlas and immutable watchpost feet',()=>{
 assert.equal(m.assets.length,9);assert.equal(sha(src+'/original-atlas.png'),m.originalSha256);
 for(const a of m.assets){
  const k='forest-life-'+a.id,r=a.kind==='building'?manifest.buildings[k]:manifest.props[k][0];
  assert.deepEqual(r,{file:'forest-life/'+a.id+'.webp',ox:a.ox,oy:a.oy});
  assert.equal(sha(src+'/baked/'+a.id+'.png'),a.sourceSha256);assert.equal(sha(dest+'/'+r.file),a.runtimeSha256);assert.equal(a.alphaExact,true);
 }
 assert.ok(m.assets.reduce((n,a)=>n+a.bytes,0)<75000);
 const b=w.buildings.filter(isForestWatchpost);assert.equal(b.length,1);
 const a=forestWatchpostArt(b[0],env);assert.ok(a);assert.equal(a.y,193*16);assert.equal(a.radius,32);assert.equal(a.y1,a.y+2);assert.ok(a.x1-a.x0<80);
 assert.equal(forestWatchpostArt(b[0],null),null);assert.equal(forestWatchpostArt({...b[0],tx:b[0].tx+1},env),null);
});
test('flat replacement trail and camp details retain original dry collision and guard/anchor clearance',()=>{
 const jobs=[];addForestTrailScenery(jobs,env);assert.equal(jobs.length,9);
 const life=forestLifeDetails(env,w,w.buildings);assert.ok(life.length>=8);
 for(const j of [...jobs,...life]){assert.equal(j.ground,true);assert.equal(j.radius,0);const c=(j.x0+j.x1)/2;assert.ok(!w.query.circleBlocked(c,j.y,6));}
 const anchor=[272.5*16,200.5*16],ranger=[272.5*16,197.5*16];
 for(const j of life){
  const x=(j.x0+j.x1)/2;assert.ok(Math.hypot(x-anchor[0],j.y-anchor[1])>=23);assert.ok(Math.hypot(x-ranger[0],j.y-ranger[1])>=18);
 }
 const names=w.query.objectInteractables.filter(o=>['poi_traveler_forest','poi_chest_forest','poi_stele_forest'].includes(o.id)).map(o=>[o.id,o.x/16,o.y/16]);
 assert.deepEqual(names,[['poi_traveler_forest',258.5,168.5],['poi_stele_forest',284.5,166.5],['poi_chest_forest',292.5,186.5]]);
});
test('only leather mat free edge oscillates without relocating its anchored image',()=>{
 const j=forestLifeGroundJob(env,'worn-leather-mat',100,100);assert.equal(j.motion,'town');
 const c=()=>({a:[],save(){},restore(){},drawImage(...p){this.a.push(p);}}),a=c(),b=c();j.draw(a,0);j.draw(b,1);assert.deepEqual(a.a[0],b.a[0]);assert.notDeepEqual(a.a[1],b.a[1]);
 assert.equal(forestLifeGroundJob(env,'flat-rag',100,100).motion,undefined);
});
