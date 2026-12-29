import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {ruralCottageSpec,ruralCottageArt,farmRoadGroundJob,createFarmMudPainter,farmMudCells,northRoadLifeJobs}=await load('src/world/generation/farm-road-life.ts');
const {worldLayout}=await load('src/world/generation/layout.ts');
const {addFarmsteadScenery}=await load('src/world/generation/farmstead-art.ts');
const {FARMSTEAD_HOUSES}=await load('src/world/generation/farmstead.ts');
const {T}=await load('src/world/generation/tiles.ts');
const w=worldLayout('full'),src='art-source/farm-road-life-v1',dest='public/assets/ai/env';
const m=JSON.parse(fs.readFileSync(src+'/baked/manifest.json','utf8')),manifest=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const assets={hdScale:3,buildings:{},props:{}};
for(const a of m.assets){const r={img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3},ox:a.ox,oy:a.oy};if(a.kind==='building')assets.buildings['farm-road-life-'+a.id]=r;else assets.props['farm-road-life-'+a.id]=[r];}
test('nine original rural art assets are referenced, alpha verified and only two exact cottages receive new house variants',()=>{
 assert.equal(m.assets.length,9);assert.equal(sha(src+'/original-atlas.png'),m.originalSha256);
 for(const a of m.assets){
  const r=a.kind==='building'?manifest.buildings['farm-road-life-'+a.id]:manifest.props['farm-road-life-'+a.id][0];
  assert.deepEqual(r,{file:'farm-road-life/'+a.id+'.webp',ox:a.ox,oy:a.oy});
  assert.equal(sha(src+'/baked/'+a.id+'.png'),a.sourceSha256);
  assert.equal(sha(dest+'/'+r.file),a.runtimeSha256);assert.equal(a.alphaExact,true);
 }
 assert.ok(m.assets.reduce((n,a)=>n+a.bytes,0)<180000);
 const houses=w.buildings.filter(b=>ruralCottageSpec(b));
 assert.equal(houses.length,2);
 for(const b of houses){
  const a=ruralCottageArt(b,assets);assert.ok(a);assert.equal(a.body.y,(b.tz+b.th)*16);assert.equal(a.body.y1,a.body.y+2);
  assert.ok(a.door>b.tx*16&&a.door<(b.tx+b.tw)*16);
  assert.equal(ruralCottageArt(b,null),null);assert.equal(ruralCottageSpec({...b,tx:b.tx+1}),null);
 }
 assert.equal(FARMSTEAD_HOUSES.length,2);
});
test('four original flat farm traces remain ground-only with one small actual drying cloth motion',()=>{
 const jobs=[];addFarmsteadScenery(jobs,w.buildings,assets);assert.equal(jobs.length,4);
 for(const j of jobs){assert.equal(j.ground,true);assert.equal(j.radius,0);assert.ok(!w.query.circleBlocked((j.x0+j.x1)/2,j.y,6));}
 const motion=jobs.filter(j=>j.motion==='town');assert.equal(motion.length,1);
 const context=()=>{const a=[];return {a,save(){},restore(){},drawImage(...v){a.push(v.slice(1));}}};
 const a=context(),b=context();motion[0].draw(a,0);motion[0].draw(b,1);
 assert.equal(a.a.length,2);assert.deepEqual(a.a[0],b.a[0]);assert.notDeepEqual(a.a[1],b.a[1]);
});
test('farm border marks and north roadside detail do not fabricate wet channel or new trail/stele/lamp',()=>{
 const cells=farmMudCells(w);assert.equal(cells.length,14);
 for(const c of cells){
  assert.ok([T.DIRT,T.DIRT_DARK].includes(c.tile));assert.equal(c.tile,w.getG(c.x,c.z));assert.equal(w.query.circleBlocked(c.x*16+8,c.z*16+8,6),false);
 }
 const painter=createFarmMudPainter(w),fills=[],ctx={fillRect(...a){fills.push(a)}};
 painter(ctx,221,150,T.WATER);assert.equal(fills.length,0);
 for(const c of cells)painter(ctx,c.x,c.z,c.tile);
 assert.ok(fills.length>0);for(const [x,y,a,b] of fills)assert.ok(a<=2&&b<=4&&x>=218*16&&x<225*16&&y>=148*16&&y<190*16);
 const j=northRoadLifeJobs(assets,w,w.lamps);assert.equal(j.length,5);
 assert.ok(j.every(x=>x.ground===true&&x.radius===0));
 assert.equal(northRoadLifeJobs(assets,w,[]).length,3);
 assert.equal(northRoadLifeJobs(null,w,w.lamps).length,0);
 const stele=w.query.objectInteractables.find(o=>o.id==='poi_stele_north');assert.deepEqual([stele.x,stele.y],[166*16+8,122*16+8]);
});
