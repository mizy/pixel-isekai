import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {T}=await load('src/world/generation/tiles.ts');
const {creekRestCells,createCreekRestGroundPainter}=await load('src/world/generation/creek-rest-ground.ts');
const center=v=>v*16+8;
test('the two west-bank spurs reach the existing road without adding any water crossings',()=>{
 for(const mode of ['full','streets','base']){
  const w=worldLayout(mode),marks=creekRestCells(w);
  const map=new Map(marks.map(m=>[m.x+','+m.z,m]));
  assert.equal(map.size,marks.length);assert.ok(marks.length>=64);
  const get=(x,z)=>map.get(x+','+z);
  for(let z=72;z<=79;z++)assert.equal(get(104,z)?.mark,'trail');
  for(let z=72;z<=81;z++)assert.equal(get(112,z)?.mark,'trail');
  for(let x=97;x<=103;x++)assert.equal(get(x,79)?.mark,'trail');
  for(let x=97;x<=111;x++)assert.equal(get(x,81)?.mark,'trail');
  assert.equal(get(97,80)?.mark,'trail');
  for(const m of marks){
    assert.equal(w.getG(m.x,m.z),m.tile);
    assert.ok(!w.query.circleBlocked(center(m.x),center(m.z),6));
    assert.notEqual(m.tile,T.WATER);assert.notEqual(m.tile,T.BRIDGE);
  }
  for(const z of [70,71])for(let x=121;x<=125;x++){
    assert.equal(w.getG(x,z),T.BRIDGE);assert.ok(!w.query.circleBlocked(center(x),center(z),6));assert.ok(!get(x,z));
  }
  for(const [x,z] of [[96,80],[114,82],[104,64],[132,74],[88,82],[117,82]])assert.ok(!get(x,z));
  assert.ok(w.query.circleBlocked(center(117),center(82),6));
  for(const [id,x,z] of [['camp_west',96,80],['fishing_creek',114,82],['chest_west',104,64],['stele_west',132,74]]){
    const o=w.query.objectInteractables.find(o=>o.id==='poi_'+id);
    assert.deepEqual([o.x,o.y],[center(x),center(z)]);assert.ok(!w.query.circleBlocked(o.x,o.y,6));
  }
 }
});
test('collapsed plank is atomic and unsafe damp or shoreline cells are skipped',()=>{
 for(const [x,z] of [[97,83],[98,83]]){
  const w={getG:()=>T.GRASS,query:{circleBlocked:(a,b)=>a===center(x)&&b===center(z)}};
  assert.ok(!creekRestCells(w).some(m=>m.mark==='plank'));
 }
 const w={getG:(x,z)=>x===114&&z===81?T.WATER:T.GRASS,query:{circleBlocked:()=>false}};
 const marks=creekRestCells(w);assert.ok(!marks.some(m=>m.x===114&&m.z===81));assert.ok(marks.some(m=>m.mark==='shore'));
});
test('painter is deterministic, clipped to cells and never paints mismatched terrain',()=>{
 const w=worldLayout('full'),marks=creekRestCells(w),draw=createCreekRestGroundPainter(w);
 const rects=[],c={fillRect:(...r)=>rects.push(r)};
 for(const m of marks){
  rects.length=0;draw(c,m.x,m.z,m.tile);assert.ok(rects.length>=4);
  for(const [x,y,a,b] of rects)assert.ok(x>=m.x*16&&y>=m.z*16&&x+a<=(m.x+1)*16&&y+b<=(m.z+1)*16&&a>0&&b>0);
  const expected=rects.slice();rects.length=0;draw(c,m.x,m.z,m.tile);assert.deepEqual(rects,expected);
  rects.length=0;draw(c,m.x,m.z,T.WATER);assert.equal(rects.length,0);
 }
});
