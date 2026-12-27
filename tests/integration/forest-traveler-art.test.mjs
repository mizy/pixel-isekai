import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
const load = async f => (await runnerImport(resolve('src/world/generation/'+f+'.ts'),{configFile:false})).module;
const {worldLayout} = await load('layout');
const {T,NS} = await load('tiles');
const {generateLandscape} = await load('landscape');
const {paintForestTrail} = await load('forest-trail');
const {addForestTrailScenery} = await load('forest-trail-art');
const world = worldLayout('full');
const free=(x,z)=>!world.query.circleBlocked(x*16+8,z*16+8,6);

test('traveller spur is a continuous walkable dry route with original tree and NPC locations intact',()=>{
  assert.equal(world.getG(260,162),T.DIRT);
  for(let z=163;z<=169;z++){assert.equal(world.getG(260,z),T.DIRT_DARK);assert.ok(free(260,z));}
  for(let x=258;x<=260;x++){assert.equal(world.getG(x,168),T.DIRT_DARK);assert.ok(free(x,168));}
  assert.ok(!free(258,164));
  const p=world.query.objectInteractables.filter(p=>p.id==='poi_traveler_forest');
  assert.equal(p.length,1);assert.deepEqual([p[0].x,p[0].y,p[0].r],[4136,2696,26]);
  assert.ok(world.props.some(t=>t.kind==='tree'&&Math.floor(t.x/16)===258&&Math.floor(t.y/16)===164));
});
test('brush preserves solid cells and all non grass materials, including water, crops and old trail',()=>{
  for(const tile of [T.WATER,T.WATER_DEEP,T.BRIDGE,T.VOID_A,T.CROP,T.STONE,T.DIRT_DARK]){
    const writes=[];paintForestTrail({solid:new Uint8Array(NS**2),getG:()=>tile,setG:(...a)=>writes.push(a)});
    assert.equal(writes.length,0);
  }
  const solid=new Uint8Array(NS**2);solid[165*NS+259]=1;const writes=[];
  paintForestTrail({solid,getG:()=>T.GRASS,setG:(x,z,t)=>writes.push([x,z,t])});
  assert.equal(writes.length,16);assert.ok(writes.every(([x,z,t])=>!solid[z*NS+x]&&t===T.DIRT_DARK));
});
test('worker prepared and synchronous maps agree; hunter trail art has flat, bounded jobs and remains passable',()=>{
  const prepared=worldLayout('full',generateLandscape());
  assert.deepEqual(prepared.ground,world.ground);
  const jobs=[];addForestTrailScenery(jobs);assert.equal(jobs.length,9);
  for(const j of jobs){assert.equal(j.radius,0);assert.equal(j.ground,true);assert.ok(j.x1-j.x0<=32&&j.y1-j.y0<=18);
    const x=Math.floor((j.x0+j.x1)/32),z=Math.floor(j.y/16);
    assert.ok(free(x,z));assert.equal(world.getG(x,z),T.DIRT_DARK);}
  for(const [x,z] of [[284,166],[284,173],[288,173],[288,180],[292,180],[292,186]])assert.ok(free(x,z));
});
