import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const loadLocal=async f=>(await runnerImport(resolve('src/world/generation/'+f+'.ts'),{configFile:false})).module;
const {worldLayout}=await loadLocal('layout');
const {T,NS}=await loadLocal('tiles');
const {LAKE_VILLAGE_EXTENSIONS,extendLakeVillage}=await loadLocal('lake-village-extension');
const {addLakeVillageWorkScenery}=await loadLocal('lake-shore-art');
const {nearbySaveLanding}=(await runnerImport(resolve('src/application/sessions/saveLanding.ts'),{configFile:false})).module;
const w=worldLayout('full'), center=n=>n*16+8;
const free=(x,z)=>!w.query.circleBlocked(center(x),center(z),6);
const home=w.query.playerSpawn;
const expectedLane=(x,z)=>{assert.ok(free(x,z),`blocked ${x},${z}`);assert.ok([T.DIRT,T.DIRT_DARK,T.WOOD].includes(w.getG(x,z)),`missing dry lane ${x},${z}`);};

test('two native houses each have thirty solid cells, with old cottage intact for every town layout',()=>{
 for(const mode of ['base','streets','full']){
  const world=mode==='full'?w:worldLayout(mode);
  for(const p of LAKE_VILLAGE_EXTENSIONS){
   const houses=world.buildings.filter(b=>b.tx===p.tx&&b.tz===p.tz);
   assert.equal(houses.length,1);assert.equal(houses[0].kind,'house');assert.equal(houses[0].tw,6);assert.equal(houses[0].th,5);
   assert.equal(houses[0].doorY,(p.tz+p.th)*16);
   for(let z=p.tz;z<p.tz+p.th;z++)for(let x=p.tx;x<p.tx+p.tw;x++)
     assert.ok(world.query.circleBlocked(center(x),center(z),6),`non solid house: ${x},${z}`);
  }
  assert.equal(world.buildings.filter(b=>b.tx===208&&b.tz===70).length,1);
 }
});
test('continuous side roads and north/south streets leave alternate routes to original fishing interaction, spawns and home',()=>{
 for(let x=217;x<=236;x++)for(const z of [68,69,76,77])expectedLane(x,z);
 for(let z=70;z<=75;z++)for(const x of [217,218,225,226,227,228,235,236])expectedLane(x,z);
 for(let z=68;z<=77;z++)for(const x of [215,216])expectedLane(x,z);
 for(const [x,z] of [[202,66],[202,76],[208,84],[198,94],[222,75],[232,76],[226,72],[237,73]]) {
   assert.ok(free(x,z),`blocked ${x},${z}`);assert.ok(w.navigation.reachable(home.x,home.y,center(x),center(z)));
 }
 assert.equal(w.query.objectInteractables.filter(o=>o.id==='poi_fishing_lake').length,1);
 for(const m of w.query.monsterSpawns.filter(s=>s.tx>=185&&s.tx<=240&&s.tz>=55&&s.tz<=100))assert.ok(free(m.tx,m.tz));
});
test('every new footprint old save locally lands on legal connected land, including fractional edge-straddling positions',()=>{
 const terrain={...w.query,navigation:w.navigation};
 let count=0;
 for(const p of LAKE_VILLAGE_EXTENSIONS){
   const candidates=[];
   for(let z=p.tz;z<p.tz+p.th;z++)for(let x=p.tx;x<p.tx+p.tw;x++)candidates.push([center(x),center(z)]);
   // both edge x's and y's with slight subpixel straddles of physical walls.
   for(const y of [(p.tz*16)+.5,((p.tz+p.th)*16)-.5,center(p.tz+2)])for(const x of [(p.tx*16)+.5,((p.tx+p.tw)*16)-.5])candidates.push([x,y]);
   for(const [x,y] of candidates){
    assert.ok(w.query.circleBlocked(x,y,6));const land=nearbySaveLanding(terrain,x,y);
    assert.ok(land&&Math.hypot(land.x-x,land.y-y)<=64,`lost old save ${x},${y}`);
    assert.ok(!w.query.circleBlocked(land.x,land.y,6));assert.ok(w.navigation.reachable(home.x,home.y,land.x,land.y));
    assert.ok(!['water','void'].includes(w.query.tileKindAt(Math.floor(land.x/16),Math.floor(land.y/16))));
    count++;
   }
 }
 assert.equal(count,72);
});
test('expansion is transactional with prior-cottage, occupied cell and protected terrain guards; no orphan lights/paint',()=>{
 const root={tx:208,tz:70,tw:7,th:6,kind:'house'};
 for(const obstacle of ['none','old-house-missing','solid','water','lane-solid','lane-protected','bypass-blocked']){
  const solid=new Uint8Array(NS**2),buildings=obstacle==='old-house-missing'?[]:[root],paint=[],marks=[],lights=[];
  if(obstacle==='solid')solid[72*NS+220]=1;
  if(obstacle==='lane-solid')solid[69*NS+224]=1;
  if(obstacle==='bypass-blocked')solid[71*NS+216]=1;
  const getG=(x,z)=>obstacle==='water'&&x===230&&z===72?T.WATER:obstacle==='lane-protected'&&x===226&&z===76?T.CROP:T.GRASS;
  const ok=extendLakeVillage({solid,buildings,getG,setG:(...a)=>paint.push(a),markSolid:(...a)=>marks.push(a),addLamp:(...a)=>lights.push(a)});
  assert.equal(ok,obstacle==='none',obstacle);
  if(obstacle==='none'){assert.equal(buildings.length,3);assert.equal(marks.length,2);assert.equal(lights.length,3);assert.ok(paint.length>=120);}
  else {assert.equal(buildings.length,obstacle==='old-house-missing'?0:1);assert.deepEqual([paint.length,marks.length,lights.length],[0,0,0]);}
 }
});
test('lamps are outside solids and new drying/net jobs are flat, legal land and conditional on the two houses',()=>{
 const lamps=w.lamps.filter(l=>l.x>=218*16&&l.x<237*16&&l.y>=75*16&&l.y<77*16);
 assert.equal(lamps.length,3);for(const l of lamps)assert.ok(!w.query.isSolidAt(l.x,l.y));
 const jobs=[];addLakeVillageWorkScenery(jobs,[]);assert.equal(jobs.length,0);addLakeVillageWorkScenery(jobs,w.buildings);assert.equal(jobs.length,4);
 for(const j of jobs){assert.equal(j.ground,true);assert.equal(j.radius,0);assert.ok(free(Math.floor((j.x0+j.x1)/32),Math.floor(j.y/16)));}
});
