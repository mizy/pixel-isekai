import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {NS,T}=await load('src/world/generation/tiles.ts');
const {RIVER_LODGE,placeRiverRest}=await load('src/world/generation/river-rest.ts');
const {addRiverRestScenery}=await load('src/world/generation/river-rest-art.ts');
const {nearbySaveLanding}=await load('src/application/sessions/saveLanding.ts');
const w=worldLayout('full'),p=RIVER_LODGE,center=n=>n*16+8;
const free=(x,z,q=w)=>!q.query.circleBlocked(center(x),center(z),6);
function protectedRoad(x,z,q=w){assert.ok(free(x,z,q),x+','+z);assert.ok([T.DIRT,T.DIRT_DARK,T.WOOD].includes(q.getG(x,z)));}
test('river lodge is a real closed house in all map layouts, only one physical footprint',()=>{
 for(const mode of ['base','streets','full']){
  const q=mode==='full'?w:worldLayout(mode),a=q.buildings.filter(b=>b.tx===p.tx&&b.tz===p.tz);
  assert.equal(a.length,1);assert.equal(a[0].kind,'house');assert.equal(a[0].doorY,(p.tz+p.th)*16);
  for(let z=p.tz;z<p.tz+p.th;z++)for(let x=p.tx;x<p.tx+p.tw;x++)assert.ok(!free(x,z,q));
  for(let z=287;z<=295;z++)for(const x of [165,166,174,175])protectedRoad(x,z,q);
  assert.ok(free(171,294,q));
  const region=q.query.objectInteractables.filter(o=>o.x>=140*16&&o.x<186*16&&o.y>=280*16&&o.y<323*16);
  assert.deepEqual(region.map(o=>o.id).sort(),['poi_camp_south','poi_chest_south','poi_fishing_river']);
 }
});
test('actual fishing/camp/chest endpoints and original bridge remain reachable, dry lanes connect',()=>{
 for(const [x,z,a,b] of [[146,307,12,2],[146,309,2,3],[161,298,15,2],[165,287,2,13],[167,287,9,2],[174,289,2,7],[167,294,9,2]])
  for(let j=z;j<z+b;j++)for(let i=x;i<x+a;i++)protectedRoad(i,j);
 assert.equal(w.getG(146,312),T.SAND);assert.equal(w.getG(176,298),T.GRASS);
 const src={x:center(146),y:center(311)};
 for(const [x,z] of [[148,282],[176,298],[159,322],[171,294],[171,287]]){
  assert.ok(w.navigation.reachable(src.x,src.y,center(x),center(z)),x+','+z);
 }
 for(let z=314;z<=317;z++)for(let x=153;x<=165;x++){
  assert.equal(w.getG(x,z),T.BRIDGE);assert.ok(free(x,z));
 }
 assert.ok(!free(146,316));assert.equal(w.query.tileKindAt(146,316),'water');
 for(const l of w.lamps.filter(l=>l.x>=146*16&&l.x<176*16&&l.y>=289*16&&l.y<312*16))assert.ok(!w.query.isSolidAt(l.x,l.y));
});
test('new footprint 30 center and six edge old save landing samples stay legal within 64px',()=>{
 const terrain={...w.query,navigation:w.navigation};
 const points=[];
 for(let z=p.tz;z<p.tz+p.th;z++)for(let x=p.tx;x<p.tx+p.tw;x++)points.push([center(x),center(z)]);
 for(const y of [p.tz*16+.5,(p.tz+p.th)*16-.5,center(p.tz+2)])for(const x of [p.tx*16+.5,(p.tx+p.tw)*16-.5])points.push([x,y]);
 assert.equal(points.length,36);
 for(const [x,y] of points){
  const v=nearbySaveLanding(terrain,x,y);
  assert.ok(w.query.circleBlocked(x,y,6));assert.ok(v&&Math.hypot(v.x-x,v.y-y)<=64);
  assert.ok(!w.query.circleBlocked(v.x,v.y,6));
  assert.ok(w.navigation.reachable(w.query.playerSpawn.x,w.query.playerSpawn.y,v.x,v.y));
 }
});
test('placement transaction rejects blocked pad/lane/structure, non-dry, broken existing POI or main road without partial effects',()=>{
 for(const bad of ['none','body','lane','pad','crop','fish','camp','road','duplicate']){
  const solid=new Uint8Array(NS**2),buildings=bad==='duplicate'?[{tx:168,tz:289,tw:6,th:5}]:[],paint=[],marks=[],lamps=[];
  if(bad==='body')solid[290*NS+170]=1;
  if(bad==='lane')solid[298*NS+163]=1;
  if(bad==='pad')solid[310*NS+149]=1;
  const getG=(x,z)=>{
   if(x===146&&z===312)return bad==='fish'?T.WATER:T.SAND;
   if(x===176&&z===298&&bad==='camp')return T.CROP;
   if(x===160&&z===307&&bad==='road')return T.WATER;
   if(x>=158&&x<=160)return T.DIRT;
   if(x===171&&z===291&&bad==='crop')return T.CROP;
   return T.GRASS;
  };
  const ok=placeRiverRest({getG,solid,buildings,setG:(...a)=>paint.push(a),markSolid:(...a)=>marks.push(a),addLamp:(...a)=>lamps.push(a)});
  assert.equal(ok,bad==='none',bad);
  if(ok){assert.equal(buildings.length,1);assert.equal(marks.length,1);assert.equal(lamps.length,3);assert.ok(paint.length>=140);}
  else{assert.equal(buildings.length,bad==='duplicate'?1:0);assert.deepEqual([paint.length,marks.length,lamps.length],[0,0,0]);}
 }
});
test('six ground decorations are only added if the actual lodge exists, not fake collision or interaction',()=>{
 const jobs=[];addRiverRestScenery(jobs,[]);assert.equal(jobs.length,0);
 addRiverRestScenery(jobs,w.buildings);assert.equal(jobs.length,6);
 for(const j of jobs){const x=Math.floor((j.x0+j.x1)/32),z=Math.floor(j.y/16);
  assert.equal(j.ground,true);assert.equal(j.radius,0);assert.ok(free(x,z));assert.equal(w.getG(x,z),T.WOOD);
 }
});
