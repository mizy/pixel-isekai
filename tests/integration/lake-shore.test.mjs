import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { createWorldQuery } = await load('world');
const { MAP_TILES,TILE,POIS,PLACES } = await load('data');
const { generateLandscape }=(await runnerImport(resolve('src/world/generation/landscape.ts'),{configFile:false})).module;
const { T }=(await runnerImport(resolve('src/world/generation/tiles.ts'),{configFile:false})).module;
const { paintLakeShore }=(await runnerImport(resolve('src/world/generation/lake-shore.ts'),{configFile:false})).module;
const world=createWorldQuery();
const cells=new Uint8Array(generateLandscape(),4*Uint32Array.BYTES_PER_ELEMENT,MAP_TILES*MAP_TILES);
const raw=(x,z)=>cells[z*MAP_TILES+x];
const free=(x,z)=>!world.circleBlocked(x*TILE+8,z*TILE+8,6);
const traverse=(a,b)=>{
  assert.ok(a[0]===b[0]||a[1]===b[1]);
  const dx=Math.sign(b[0]-a[0]),dz=Math.sign(b[1]-a[1]),steps=Math.abs(b[0]-a[0])+Math.abs(b[1]-a[1]);
  for(let i=0;i<=steps;i++){
    const x=a[0]+dx*i,z=a[1]+dz*i;
    assert.ok(free(x,z),`blocked way at ${x},${z}`);
    assert.ok([T.DIRT,T.DIRT_DARK,T.WOOD].includes(raw(x,z)),`lost visible way at ${x},${z}`);
  }
};

test('camp, traveler and shore landing connect to the existing main road on visible dry terrain',()=>{
  traverse([170,95],[170,99]);
  traverse([187,86],[182,86]);
  traverse([188,70],[202,70]);
  traverse([202,70],[202,66]);
  assert.equal(raw(202,66),T.WOOD);
  assert.equal(raw(203,69),T.WOOD);
});
test('the current POIs keep their exact coordinates, legal approaches and identity; lake water stays blocked',()=>{
  for(const [id,x,z] of [['camp_north',171,99],['traveler_north',182,86],['fishing_lake',202,66]]){
    const def=POIS.filter(p=>p.id===id),objects=world.objectInteractables.filter(p=>p.id===`poi_${id}`);
    assert.equal(def.length,1);assert.equal(def[0].tx,x);assert.equal(def[0].tz,z);
    assert.equal(objects.length,1);assert.equal(objects[0].x,x*TILE+8);assert.equal(objects[0].y,z*TILE+8);
    assert.ok(free(x,z));
  }
  assert.ok(!free(PLACES.lake.tx,PLACES.lake.tz));assert.equal(world.tileKindAt(PLACES.lake.tx,PLACES.lake.tz),'water');
  assert.ok(!free(198,65));assert.ok([T.WATER,T.WATER_DEEP].includes(raw(198,65)));
});
test('the dry-land paint guard never replaces water, bridge, void, stone or other protected surfaces',()=>{
  for(const type of [T.WATER,T.WATER_DEEP,T.BRIDGE,T.VOID_A,T.VOID_B,T.VOID_EDGE,T.COBBLE,T.STONE,T.RUNE,T.CROP]){
    let writes=0;
    paintLakeShore({getG:()=>type,setG:()=>{writes++;}});
    assert.equal(writes,0,`protected terrain index ${type} was repainted`);
  }
});
