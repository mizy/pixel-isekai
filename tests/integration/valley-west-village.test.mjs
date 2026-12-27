import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {createValleyQuery}=await load('src/world/generation/valley.ts');
const {VALLEY}=await load('src/data/index.ts');
const {T}=await load('src/world/generation/tiles.ts');
const {valleyGroundMark}=await load('src/world/generation/valley-ground-art.ts');
const {valleyWestVillageCells,valleyWestVillageMark,createValleyWestVillagePainter}=await load('src/world/generation/valley-west-village.ts');
const tiles={grass:T.GRASS,forest:T.FOREST,dirt:T.DIRT,cobble:T.COBBLE,stone:T.STONE,sand:T.SAND,ruin:T.RUIN_FLOOR,water:T.WATER,void:T.VOID_A,bridge:T.BRIDGE};
const c=n=>n*16+8;
const input=open=>{const query=createValleyQuery(open);return{query,getG:(x,z)=>tiles[query.tileKindAt(x,z)]};};
test('two distinct collapsed footprints are entirely original walkable dry cells in both bridge states',()=>{
 const plans=[];
 for(const open of [false,true]){
  const q=input(open),cells=valleyWestVillageCells(q);plans.push(cells);
  assert.equal(cells.filter(m=>m.x>=21&&m.x<=25&&m.z>=53&&m.z<=56).length,20);
  assert.equal(cells.filter(m=>m.x>=19&&m.x<=24&&m.z>=69&&m.z<=72).length,24);
  assert.ok(cells.filter(m=>m.mark==='trace').length>=6);
  assert.equal(new Set(cells.map(m=>m.x+','+m.z)).size,cells.length);
  for(const m of cells){
   assert.ok(!q.query.circleBlocked(c(m.x),c(m.z),6));assert.ok(q.query.reachable(q.query.entry.x,q.query.entry.y,c(m.x),c(m.z)));
   assert.equal(valleyGroundMark(m.x,m.z,m.tile),null);
   assert.ok(m.x<28);assert.ok(m.z!==61&&m.z!==62&&m.z!==63&&m.z!==64);
  }
  for(const id of ['entry','exit','clue','guard','destination','lamp','memory','bridgeWest','bridgeEast','ridgeWest','ridgeEast']){
   const p=VALLEY[id];assert.equal(valleyWestVillageMark(p.tx,p.tz),null,id);
  }
 }
 assert.deepEqual(plans[0],plans[1]);
});
test('painter is deterministic, limited to own cell, not an obstacle or false water path',()=>{
 const q=input(false),cells=valleyWestVillageCells(q),paint=createValleyWestVillagePainter(q);
 const draw=(x,z,tile)=>{
  const r=[],ctx={fillStyle:'',fillRect(...v){r.push([this.fillStyle,...v]);}};
  paint(ctx,x,z,tile);return r;
 };
 for(const m of cells){
  const r=draw(m.x,m.z,m.tile);
  for(const [color,x,y,w,h] of r)assert.ok(x>=m.x*16&&y>=m.z*16&&x+w<=(m.x+1)*16&&y+h<=(m.z+1)*16&&w>0&&h>0,JSON.stringify([color,x,y,w,h]));
  assert.ok(r.length>=2);assert.deepEqual(r,draw(m.x,m.z,m.tile));
  for(const t of [T.WATER,T.WATER_DEEP,T.VOID_A,T.BRIDGE])assert.deepEqual(draw(m.x,m.z,t),[]);
 }
 for(const [x,z] of [[12,63],[15,63],[19,63],[28,64],[31,49],[37,49],[44,49],[44,79],[78,33]])assert.deepEqual(draw(x,z,q.getG(x,z)),[]);
});
test('future wet or solid tiles reject local art without pushing or modifying original geometry',()=>{
 const q=input(false),getG=(x,z)=>x===22&&z===54?T.WATER:q.getG(x,z);
 const blocked=(x,y,r)=>x===c(21)&&y===c(71)||q.query.circleBlocked(x,y,r);
 const safe=valleyWestVillageCells({getG,query:{circleBlocked:blocked}});
 assert.ok(!safe.some(m=>m.x===22&&m.z===54||m.x===21&&m.z===71));
 assert.ok(safe.some(m=>m.mark==='stone-floor')&&safe.some(m=>m.mark==='yard-board'));
});
