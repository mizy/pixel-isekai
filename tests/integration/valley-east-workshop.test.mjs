import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {createValleyQuery}=await load('src/world/generation/valley.ts');
const {VALLEY}=await load('src/data/index.ts');
const {T}=await load('src/world/generation/tiles.ts');
const {valleyGroundMark}=await load('src/world/generation/valley-ground-art.ts');
const {valleyEastWorkshopCells,valleyEastWorkshopMark,createValleyEastWorkshopPainter}=await load('src/world/generation/valley-east-workshop.ts');
const tiles={grass:T.GRASS,forest:T.FOREST,dirt:T.DIRT,cobble:T.COBBLE,stone:T.STONE,sand:T.SAND,ruin:T.RUIN_FLOOR,water:T.WATER,void:T.VOID_A,bridge:T.BRIDGE};
const c=n=>n*16+8;
const input=open=>{const query=createValleyQuery(open);return{query,getG:(x,z)=>tiles[query.tileKindAt(x,z)]};};
test('worn pigment court and dry runoff apron use only original reachable dry east-bank cells in both bridge states',()=>{
 const plans=[];
 for(const open of [false,true]){
  const q=input(open),cells=valleyEastWorkshopCells(q);plans.push(cells);
  assert.equal(cells.length,78);
  assert.equal(cells.filter(m=>m.mark==='court').length,39);
  assert.equal(cells.filter(m=>m.mark==='drainage').length,29);
  assert.equal(cells.filter(m=>m.mark==='trace').length,10);
  assert.equal(new Set(cells.map(m=>m.x+','+m.z)).size,cells.length);
  for(const m of cells){
   assert.ok(!q.query.circleBlocked(c(m.x),c(m.z),6));
   assert.ok(q.query.reachable(q.query.entry.x,q.query.entry.y,c(m.x),c(m.z)));
   assert.equal(valleyGroundMark(m.x,m.z,m.tile),null);
   assert.ok(m.x>=61&&m.x<=74&&m.z>=42&&m.z<=60);
  }
  for(const id of ['entry','exit','clue','guard','destination','lamp','memory','bridgeWest','bridgeEast','ridgeWest','ridgeEast']){
   const p=VALLEY[id];assert.equal(valleyEastWorkshopMark(p.tx,p.tz),null,id);
  }
  assert.equal(q.query.tileKindAt(78,33),'ruin');
 }
 assert.deepEqual(plans[0],plans[1]);
});
test('east-bank pigment artwork deterministic, clipped to each tile and never paints water, bridge or void',()=>{
 const q=input(false),cells=valleyEastWorkshopCells(q),paint=createValleyEastWorkshopPainter(q);
 const draw=(x,z,tile)=>{const r=[],ctx={fillStyle:'',fillRect(...v){r.push([this.fillStyle,...v]);}};paint(ctx,x,z,tile);return r;};
 for(const m of cells){
  const r=draw(m.x,m.z,m.tile);assert.ok(r.length>=1);
  for(const [color,x,y,w,h] of r)assert.ok(x>=m.x*16&&y>=m.z*16&&x+w<=(m.x+1)*16&&y+h<=(m.z+1)*16&&w>0&&h>0,JSON.stringify([color,x,y,w,h]));
  assert.deepEqual(r,draw(m.x,m.z,m.tile));
  for(const t of [T.WATER,T.WATER_DEEP,T.VOID_A,T.BRIDGE])assert.deepEqual(draw(m.x,m.z,t),[]);
 }
 for(const [x,z] of [[12,63],[15,63],[19,63],[37,49],[44,49],[44,79],[78,33],[74,34],[52,49]])assert.deepEqual(draw(x,z,q.getG(x,z)),[]);
});
test('future blocked or wet cells reject art independently without moving or creating geometry',()=>{
 const q=input(false),getG=(x,z)=>x===71&&z===44?T.WATER:q.getG(x,z);
 const blocked=(x,y,r)=>x===c(66)&&y===c(57)||q.query.circleBlocked(x,y,r);
 const safe=valleyEastWorkshopCells({getG,query:{circleBlocked:blocked}});
 assert.ok(!safe.some(m=>m.x===71&&m.z===44||m.x===66&&m.z===57));
 assert.ok(safe.some(m=>m.mark==='court')&&safe.some(m=>m.mark==='drainage'));
});
