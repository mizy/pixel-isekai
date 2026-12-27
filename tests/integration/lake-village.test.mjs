import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
const { worldLayout } = (await runnerImport(resolve('src/world/generation/layout.ts'),{configFile:false})).module;
const { T } = (await runnerImport(resolve('src/world/generation/tiles.ts'),{configFile:false})).module;
const { paintLakeVillage, placeLakeVillage } = (await runnerImport(resolve('src/world/generation/lake-village.ts'),{configFile:false})).module;
const { nearbySaveLanding } = (await runnerImport(resolve('src/application/sessions/saveLanding.ts'),{configFile:false})).module;
const w = worldLayout('full');
const free = (x,z) => !w.query.circleBlocked(x*16+8,z*16+8,6);
const path = (x,z) => {
  assert.ok(free(x,z), `blocked ${x},${z}`);
  assert.ok([T.DIRT,T.DIRT_DARK,T.WOOD].includes(w.getG(x,z)), `missing route ${x},${z}`);
};

test('lake cottage is a single native solid building, with all 42 footprint cells blocked',()=>{
  for (const town of ['base','streets','full']) {
    const world=town==='full'?w:worldLayout(town);
    const houses=world.buildings.filter(b=>b.tx===208&&b.tz===70);
    assert.equal(houses.length,1);
    assert.deepEqual([houses[0].tw,houses[0].th,houses[0].kind],[7,6,'house']);
    assert.equal(houses[0].doorY,76*16);
    for(let z=70;z<76;z++)for(let x=208;x<215;x++)
      assert.ok(world.query.circleBlocked(x*16+8,z*16+8,6),`unblocked house ${x},${z}`);
  }
});
test('the fishing landing, west approach, forecourt and east bypass remain two cells wide',()=>{
  for(let z=70;z<=77;z++)for(let x=205;x<=206;x++) path(x,z);
  for(let z=76;z<=77;z++)for(let x=205;x<=216;x++) path(x,z);
  for(let z=68;z<=77;z++)for(let x=215;x<=216;x++) path(x,z);
  for(let z=66;z<=70;z++) path(202,z);
  for(let x=208;x<=214;x++) assert.ok(free(x,69));
  for(let z=69;z<=75;z++) assert.ok(free(207,z));
  for(let x=202;x<=206;x++) path(x,70);
  assert.equal(w.getG(211,76),T.WOOD);assert.equal(w.getG(212,76),T.WOOD);
  assert.ok(w.navigation.reachable(202*16+8,66*16+8,216*16+8,68*16+8));
  for(const [x,z] of [[202,76],[208,84],[190,78]])assert.ok(free(x,z));
  assert.equal(w.query.objectInteractables.filter(o=>o.id==='poi_fishing_lake').length,1);
  assert.ok(!free(192,56));
});
test('every old cell-centre save inside cottage recovers locally on connected dry land',()=>{
  const terrain={...w.query,navigation:w.navigation};
  for(let z=70;z<76;z++)for(let x=208;x<215;x++) {
    const px=x*16+8,py=z*16+8;
    const landing=nearbySaveLanding(terrain,px,py);
    assert.ok(landing,`no recovery at ${x},${z}`);
    assert.ok(!w.query.circleBlocked(landing.x,landing.y,6));
    assert.ok(Math.hypot(landing.x-px,landing.y-py)<=64);
    assert.ok(w.navigation.reachable(w.query.playerSpawn.x,w.query.playerSpawn.y,landing.x,landing.y));
    assert.ok(!['water','void'].includes(w.query.tileKindAt(Math.floor(landing.x/16),Math.floor(landing.y/16))));
  }
});
test('fractional and edge-straddling old positions recover locally, two lamps stand outside the solid footprint',()=>{
  const terrain={...w.query,navigation:w.navigation};
  for(const [x,y] of [[3325.5,1158.6],[3442.5,1158.6],[3380.4,1117.5],[3380.4,1218.5],[3325,1117],[3443,1219],[3363.7,1170.4]]) {
    assert.ok(w.query.circleBlocked(x,y,6));
    const p=nearbySaveLanding(terrain,x,y);
    assert.ok(p && !w.query.circleBlocked(p.x,p.y,6));
    assert.ok(Math.hypot(p.x-x,p.y-y)<=64);
  }
  const lamps=w.lamps.filter(l=>l.x>=3300&&l.x<=3460&&l.y>=1216&&l.y<=1250);
  assert.equal(lamps.length,2);
  for(const l of lamps){assert.ok(!w.query.isSolidAt(l.x,l.y));assert.ok(l.y>=1216);}
});
test('placement and landscape guards preserve pre-existing water, occupied land and protected terrain',()=>{
  for(const g of [T.WATER,T.WATER_DEEP,T.BRIDGE,T.VOID_A,T.SAND,T.STONE,T.CROP,T.DIRT,T.WOOD]){
    let writes=0;
    paintLakeVillage({getG:()=>g,setG:()=>writes++});assert.equal(writes,0);
    const buildings=[];let collision=0,lamps=0;
    placeLakeVillage({getG:()=>g,solid:new Uint8Array(384*384),buildings,markSolid:()=>collision++,addLamp:()=>lamps++});
    assert.deepEqual([buildings.length,collision,lamps],[0,0,0]);
  }
  const solid=new Uint8Array(384*384);solid[72*384+210]=1;const buildings=[];
  placeLakeVillage({getG:()=>T.GRASS,solid,buildings,markSolid:()=>assert.fail('overwrote obstacle'),addLamp:()=>assert.fail('orphan lamp')});
  assert.equal(buildings.length,0);
});
