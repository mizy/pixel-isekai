import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {lakeResidenceSpec,lakeResidenceArt,lakeLifeGroundJob,lakeLaneCells,lakeLandingCells,createLakeLifePainter,lakeLandingDetails}=await load('src/world/generation/lake-life-art.ts');
const {worldLayout}=await load('src/world/generation/layout.ts');
const {addLakeShoreScenery,addLakeVillageWorkScenery}=await load('src/world/generation/lake-shore-art.ts');
const {T}=await load('src/world/generation/tiles.ts');
const w=worldLayout('full'),src='art-source/lake-life-v1',dest='public/assets/ai/env';
const m=JSON.parse(fs.readFileSync(src+'/baked/manifest.json','utf8')),manifest=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const env={hdScale:3,buildings:{},props:{}};
for(const a of m.assets){const r={img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3},ox:a.ox,oy:a.oy};if(a.kind==='building')env.buildings['lake-life-'+a.id]=r;else env.props['lake-life-'+a.id]=[r];}
test('nine lake art variants are actually referenced; three closed original dwellings retain their exact footprint',()=>{
 assert.equal(m.assets.length,9);assert.equal(sha(src+'/original-atlas.png'),m.originalSha256);
 for(const a of m.assets){
  const r=a.kind==='building'?manifest.buildings['lake-life-'+a.id]:manifest.props['lake-life-'+a.id][0];
  assert.deepEqual(r,{file:'lake-life/'+a.id+'.webp',ox:a.ox,oy:a.oy});
  assert.equal(sha(src+'/baked/'+a.id+'.png'),a.sourceSha256);assert.equal(sha(dest+'/'+r.file),a.runtimeSha256);assert.equal(a.alphaExact,true);
 }
 assert.ok(m.assets.reduce((n,a)=>n+a.bytes,0)<250000);
 const houses=w.buildings.filter(b=>lakeResidenceSpec(b));
 assert.deepEqual(houses.map(b=>[b.tx,b.tz,b.tw,b.th]),[[208,70,7,6],[219,70,6,5],[229,71,6,5]]);
 for(const b of houses){const a=lakeResidenceArt(b,env);assert.equal(a.body.y,(b.tz+b.th)*16);assert.equal(a.body.y1,a.body.y+2);assert.ok(a.door>b.tx*16&&a.door<(b.tx+b.tw)*16);assert.equal(lakeResidenceArt(b,null),null);}
});
test('existing land-side fishing work anchors remain low, with a visibly different net animation',()=>{
 const jobs=[];addLakeShoreScenery(jobs,env);assert.equal(jobs.length,3);addLakeVillageWorkScenery(jobs,w.buildings,env);assert.equal(jobs.length,7);
 assert.ok(jobs.every(j=>j.ground===true&&j.radius===0));assert.equal(jobs.filter(j=>j.motion==='town').length,2);
 const net=jobs.find(j=>j.motion==='town'),ctx=()=>{const a=[];return {a,save(){},restore(){},drawImage(...v){a.push(v.slice(1));}}};
 const a=ctx(),b=ctx();net.draw(a,0);net.draw(b,1);assert.deepEqual(a.a[0],b.a[0]);assert.notDeepEqual(a.a[1],b.a[1]);
});
test('lake lane marks remain legal dry, short plank repair is on the original landward landing and gentle foam only water',()=>{
 const cells=lakeLaneCells(w);assert.equal(cells.length,10);
 for(const c of cells){assert.ok([T.DIRT,T.DIRT_DARK].includes(c.tile));assert.equal(w.query.circleBlocked(c.x*16+8,c.z*16+8,6),false);}
 const painter=createLakeLifePainter(w),calls=[],ctx={fillRect(...r){calls.push(r)}};
 painter(ctx,226,72,T.WATER);assert.equal(calls.length,0);
 for(const c of cells)painter(ctx,c.x,c.z,c.tile);assert.ok(calls.length>0);
 assert.ok(calls.every(([x,y,width,height])=>width<=2&&height<=3&&x>=218*16&&x<236*16&&y>=68*16&&y<78*16));
 const jobs=lakeLandingDetails(env,w);assert.equal(jobs.length,2);assert.ok(jobs.every(j=>j.ground&&j.radius===0));
 const foam=jobs.find(j=>j.motion==='town');assert.equal(foam.y,65*16+8);
 assert.equal(w.getG(202,65),T.WATER);
 assert.equal(lakeLandingDetails(env,{...w,getG:(x,z)=>x===202&&z===65?T.WOOD:w.getG(x,z)}).length,1);
 const poi=w.query.objectInteractables.find(o=>o.id==='poi_fishing_lake');assert.deepEqual([poi.x,poi.y],[202*16+8,66*16+8]);
});
test('continuous fishing landing texture matches only the original 21 dry wooden cells; no change to shore, lamp or foam',()=>{
 const atlas={naturalWidth:240,naturalHeight:240},localEnv={hdScale:3,props:{'lake-landing-material-v1':[{img:atlas}]}};
 for(const mode of ['base','streets','full']){
  const world=worldLayout(mode),cells=lakeLandingCells(world),before=Buffer.from(world.ground),pois=JSON.stringify(world.query.objectInteractables);
  assert.equal(cells.length,21);
  const paint=createLakeLifePainter({...world,env:localEnv}),bad=createLakeLifePainter({...world,env:{hdScale:3,props:{'lake-landing-material-v1':[{img:{naturalWidth:240,naturalHeight:0}}]}}});
  for(const {x,z} of cells){
   assert.equal(world.getG(x,z),T.WOOD);assert.equal(world.query.circleBlocked(x*16+8,z*16+8,6),false);
   const calls=[],c={save(){},restore(){},drawImage(...r){calls.push(r)},fillRect(){assert.fail('old wood already under the optional texture')}};
   paint(c,x,z,T.WOOD);assert.deepEqual(calls,[[atlas,(x-200)*48,(z-66)*48,48,48,x*16,z*16,16,16]]);
   calls.length=0;bad(c,x,z,T.WOOD);paint(c,x,z,T.WATER);assert.deepEqual(calls,[]);
  }
  for(const [x,z] of [[200,66],[204,67],[202,65],[202,71],[211,76]]){
   const c={drawImage(){assert.fail('outside original landing')},fillRect(){assert.fail('outside original landing')}};paint(c,x,z,T.WOOD);
  }
  assert.deepEqual(Buffer.from(world.ground),before);assert.equal(JSON.stringify(world.query.objectInteractables),pois);
 }
 const blocked={...w,query:{...w.query,circleBlocked:(x,y,r)=>x===202*16+8&&y===67*16+8||w.query.circleBlocked(x,y,r)}};
 assert.equal(lakeLandingCells(blocked).length,20);
});
