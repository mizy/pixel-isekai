import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {T,NS}=await load('src/world/generation/tiles.ts');
const {FARMSTEAD_HOUSES,placeFarmstead}=await load('src/world/generation/farmstead.ts');
const {addFarmsteadScenery}=await load('src/world/generation/farmstead-art.ts');
const {nearbySaveLanding}=await load('src/application/sessions/saveLanding.ts');
const w=worldLayout('full'),center=t=>t*16+8,free=(x,z)=>!w.query.circleBlocked(center(x),center(z),6);
const dry=(x,z)=>{assert.ok(free(x,z),x+','+z);assert.ok([T.DIRT,T.DIRT_DARK,T.WOOD,T.COBBLE,T.COBBLE_DARK,T.STONE].includes(w.getG(x,z)),x+','+z+' dry lane');};
test('two real closed 6×5 farm cottages in each existing town layout; no added interactable',()=>{
 for(const mode of ['base','streets','full']){
  const q=mode==='full'?w:worldLayout(mode);
  for(const p of FARMSTEAD_HOUSES){
   const houses=q.buildings.filter(b=>b.tx===p.tx&&b.tz===p.tz);
   assert.equal(houses.length,1);assert.equal(houses[0].kind,'house');assert.equal(houses[0].tw,6);assert.equal(houses[0].th,5);
   assert.equal(houses[0].doorY,(p.tz+p.th)*16);
   for(let z=p.tz;z<p.tz+p.th;z++)for(let x=p.tx;x<p.tx+p.tw;x++)assert.ok(q.query.circleBlocked(center(x),center(z),6));
  }
  assert.equal(q.query.objectInteractables.filter(o=>o.x>=207*16&&o.x<234*16&&o.y>=135*16&&o.y<146*16).length,0);
 }
});
test('new broad forecourt and original five-wide farm spine, east road and crop lanes remain readable and connected',()=>{
 for(let x=207;x<234;x++)for(const z of [135,136,144,145])dry(x,z);
 for(let z=137;z<=143;z++)for(const x of [207,208,215,216,217,218,219,220,221,222,223,224,225,232,233])dry(x,z);
 for(let z=135;z<=207;z++)for(let x=219;x<=223;x++)dry(x,z);
 for(const [z0,z1] of [[160,162],[174,176],[189,190]])for(let z=z0;z<=z1;z++)for(let x=194;x<249;x++)dry(x,z);
 for(const [x0,z0,cw,ch] of [[194,148,25,10],[224,148,25,10],[194,164,25,9],[224,164,25,9],[194,178,25,10],[224,178,25,10],[194,192,25,10],[224,192,25,10]]){
  for(let z=z0+1;z<z0+ch-1;z++)for(let x=x0+1;x<x0+cw-1;x++){
   assert.equal(w.getG(x,z),(z-z0)%2===0?T.CROP:T.HERB_SOIL);
  }
 }
 for(const [x,z] of [[200,156],[212,170],[206,184],[230,170],[236,184],[216,196]]){
  const m=w.query.monsterSpawns.find(m=>m.tx===x&&m.tz===z);
  assert.ok(m&&m.kind==='slime');assert.ok(free(x,z));
  assert.ok(w.navigation.reachable(w.query.playerSpawn.x,w.query.playerSpawn.y,center(x),center(z)));
 }
 assert.equal(w.query.monsterSpawns.find(m=>m.tx===216&&m.tz===196)?.fieldBoss,'slime_king');
});
test('all new footprint centers and six representative boundary samples each find nearby legal old-save landing',()=>{
 const terrain={...w.query,navigation:w.navigation};let count=0;
 for(const p of FARMSTEAD_HOUSES){
  const points=[];for(let z=p.tz;z<p.tz+p.th;z++)for(let x=p.tx;x<p.tx+p.tw;x++)points.push([center(x),center(z)]);
  for(const y of [p.tz*16+.5,(p.tz+p.th)*16-.5,center(p.tz+2)])for(const x of [p.tx*16+.5,(p.tx+p.tw)*16-.5])points.push([x,y]);
  for(const [x,y] of points){
   const v=nearbySaveLanding(terrain,x,y);
   assert.ok(w.query.circleBlocked(x,y,6));assert.ok(v&&Math.hypot(v.x-x,v.y-y)<=64);
   assert.ok(!w.query.circleBlocked(v.x,v.y,6));assert.ok(w.navigation.reachable(w.query.playerSpawn.x,w.query.playerSpawn.y,v.x,v.y));count++;
  }
 }
 assert.equal(count,72);
});
test('full placement gate rejects original protected land, occupied house or lane, broken entry, alternate exit and duplicate without partial paint, lights or props',()=>{
 for(const bad of ['none','building','lane-block','crop','original-lane','exit','duplicate']){
  const solid=new Uint8Array(NS**2),buildings=bad==='duplicate'?[{tx:209,tz:138}]:[],paint=[],marks=[],lights=[];
  if(bad==='building')solid[138*NS+209]=1;
  if(bad==='lane-block')solid[144*NS+220]=1;
  if(bad==='exit')solid[144*NS+234]=1;
  const getG=(x,z)=>bad==='crop'&&x===228&&z===139?T.CROP:bad==='original-lane'&&x===221&&z===148?T.WATER:x>=219&&x<=223&&z>=146&&z<=150?T.DIRT:T.GRASS;
  const ok=placeFarmstead({getG,solid,buildings,setG:(...a)=>paint.push(a),markSolid:(...a)=>marks.push(a),addLamp:(...a)=>lights.push(a)});
  assert.equal(ok,bad==='none',bad);
  if(ok){assert.equal(buildings.length,2);assert.equal(marks.length,2);assert.equal(lights.length,3);assert.ok(paint.length>200);}
  else{assert.equal(buildings.length,bad==='duplicate'?1:0);assert.deepEqual([paint.length,marks.length,lights.length],[0,0,0]);}
 }
});
test('lights sit outside all solid buildings and four grain/cloth traces are ground-only, conditional on both houses',()=>{
 const lamps=w.lamps.filter(l=>l.x>=207*16&&l.x<234*16&&l.y>=143*16&&l.y<145*16);
 assert.equal(lamps.length,3);for(const l of lamps)assert.ok(!w.query.isSolidAt(l.x,l.y));
 const jobs=[];addFarmsteadScenery(jobs,[]);assert.equal(jobs.length,0);addFarmsteadScenery(jobs,w.buildings);assert.equal(jobs.length,4);
 for(const j of jobs){assert.equal(j.ground,true);assert.equal(j.radius,0);assert.ok(free(Math.floor((j.x0+j.x1)/32),Math.floor(j.y/16)));}
});
