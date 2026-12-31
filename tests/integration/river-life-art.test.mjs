import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {T}=await load('src/world/generation/tiles.ts');
const {isRiverLodge,riverResidenceArt,riverLifeDetails,riverReturnFlowJob}=await load('src/world/generation/river-life-art.ts');
const {addRiverRestScenery}=await load('src/world/generation/river-rest-art.ts');
const w=worldLayout('full'),src='art-source/river-life-v1',dest='public/assets/ai/env';
const m=JSON.parse(fs.readFileSync(src+'/baked/manifest.json','utf8')),manifest=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const env={hdScale:3,buildings:{},props:{}};
test('each of nine original river sprites matches its source and unchanged lodge feet',()=>{
 assert.equal(m.assets.length,9);assert.equal(sha(src+'/original-atlas.png'),m.originalSha256);
 for(const a of m.assets){
  const k='river-life-'+a.id,r=a.kind==='building'?manifest.buildings[k]:manifest.props[k][0];
  assert.deepEqual(r,{file:'river-life/'+a.id+'.webp',ox:a.ox,oy:a.oy});
  assert.equal(sha(src+'/baked/'+a.id+'.png'),a.sourceSha256);assert.equal(sha(dest+'/'+r.file),a.runtimeSha256);assert.equal(a.alphaExact,true);
  const v={img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3},ox:a.ox,oy:a.oy};
  if(a.kind==='building')env.buildings[k]=v;else env.props[k]=[v];
 }
 assert.ok(m.assets.reduce((n,a)=>n+a.bytes,0)<150000);
 const houses=w.buildings.filter(isRiverLodge);assert.equal(houses.length,1);
 const b=houses[0],a=riverResidenceArt(b,env);assert.ok(a);assert.equal(a.body.y,(b.tz+b.th)*16);assert.equal(a.body.y1,a.body.y+2);assert.equal(a.door,b.doorX);
 assert.equal(riverResidenceArt(b,null),null);assert.equal(riverResidenceArt({...b,tx:b.tx+1},env),null);
});
test('original dry work pads and bridge/camp details remain ground-only on the actual map',()=>{
 const jobs=[];addRiverRestScenery(jobs,w.buildings,env);assert.equal(jobs.length,6);
 const added=riverLifeDetails(env,w,w.buildings);assert.equal(added.length,12);
 for(const j of [...jobs,...added]){assert.equal(j.ground,true);assert.equal(j.radius,0);assert.ok(!w.query.circleBlocked((j.x0+j.x1)/2,j.y,6));}
 const original=w.query.objectInteractables.filter(o=>['poi_camp_south','poi_fishing_river','poi_camp_west','poi_fishing_creek'].includes(o.id)).map(o=>[o.id,o.x/16,o.y/16]);
 assert.deepEqual(original,[['poi_fishing_creek',114.5,82.5],['poi_camp_west',96.5,80.5],['poi_fishing_river',146.5,312.5],['poi_camp_south',176.5,298.5]]);
 for(const [x,z] of [[121,70],[125,71],[158,314],[160,317]])assert.equal(w.getG(x,z),T.BRIDGE);
});
test('narrow return ripple only in true original water, separate from actual river fishing float',()=>{
 const f=riverReturnFlowJob(w);assert.ok(f);assert.equal(f.ground,true);assert.equal(f.motion,'town');assert.equal(f.radius,0);
 assert.equal(w.getG(146,314),T.WATER);assert.equal(riverReturnFlowJob({...w,getG:()=>T.DIRT}),null);
 const c=()=>({a:[],save(){},restore(){},fillRect(...p){this.a.push(p);}}),a=c(),b=c();
 f.draw(a,0);f.draw(b,1);assert.notDeepEqual(a.a,b.a);
});

test('main river deck material only uses 105 existing traversable bridge cells, with original boundary margins and a missing-asset fallback',async()=>{
 const {moonRiverBridgeCells,createMoonRiverBridgePainter}=await load('src/world/generation/river-life-art.ts');
 const atlas={naturalWidth:624,naturalHeight:480};
 const env={hdScale:3,props:{'river-bridge-material-v1':[{img:atlas}]}};
 for(const mode of ['base','streets','full']){
  const world=worldLayout(mode),before=Buffer.from(world.ground),pois=JSON.stringify(world.query.objectInteractables);
  const deck=moonRiverBridgeCells(world);assert.equal(deck.length,105);
  const paint=createMoonRiverBridgePainter({...world,env}),missing=createMoonRiverBridgePainter({...world,env:{hdScale:3,props:{}}}),wrongSize=createMoonRiverBridgePainter({...world,env:{hdScale:3,props:{'river-bridge-material-v1':[{img:{naturalWidth:624,naturalHeight:0}}]}}});
  const calls=[],ctx={save(){},restore(){},drawImage(...a){calls.push(a)}};
  for(const {x,z} of deck){
   assert.equal(world.getG(x,z),T.BRIDGE);assert.equal(world.query.circleBlocked(x*16+8,z*16+8,6),false);
   const l=world.getG(x-1,z)!==T.BRIDGE?2:0,r=world.getG(x+1,z)!==T.BRIDGE?2:0,t=world.getG(x,z-1)!==T.BRIDGE?2:0,b=world.getG(x,z+1)!==T.BRIDGE?2:0;
   const a=16-l-r,h=16-t-b;paint(ctx,x,z,T.BRIDGE);assert.deepEqual(calls.pop(),[atlas,(x-153)*48+l*3,(z-311)*48+t*3,a*3,h*3,x*16+l,z*16+t,a,h]);
   missing(ctx,x,z,T.BRIDGE);wrongSize(ctx,x,z,T.BRIDGE);paint(ctx,x,z,T.WATER);assert.deepEqual(calls,[]);
  }
  for(const [x,z] of [[121,70],[125,71],[159,311],[159,322],[152,316],[166,316]])paint(ctx,x,z,T.BRIDGE);
  assert.deepEqual(calls,[]);assert.deepEqual(Buffer.from(world.ground),before);assert.equal(JSON.stringify(world.query.objectInteractables),pois);
 }
 assert.deepEqual(manifest.props['river-bridge-material-v1'][0],{file:'river-bridge-material-v1/deck.webp',ox:0,oy:0});
 const source=JSON.parse(fs.readFileSync('art-source/river-bridge-material-v1/source.json','utf8'));
 assert.equal(sha('art-source/river-bridge-material-v1/original-atlas.png'),source.originalSha256);
 assert.equal(sha(dest+'/river-bridge-material-v1/deck.webp'),source.runtimeSha256);
});
