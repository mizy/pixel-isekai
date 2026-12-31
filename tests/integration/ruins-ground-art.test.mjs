import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {ruinsGroundMark,ruinsGroundCells,paintRuinsMark,createRuinsGroundPainter}=await load('src/world/generation/ruins-ground-art.ts');
const {T}=await load('src/world/generation/tiles.ts');
const w=worldLayout('full'),center=t=>t*16+8;
const cells=ruinsGroundCells(w);
function rects(draw){
 const out=[];const c={fillStyle:'',fillRect(x,y,width,height){out.push({x,y,width,height,color:this.fillStyle});}};
 draw(c);return out;
}
test('all five ruin motifs exist in original dry legal cells, with no overlapping coordinates or faux objects',()=>{
 const marks=new Map(),unique=new Set();
 for(const {x,z,mark} of cells){
  assert.ok(x>=65&&x<=93&&z>=58&&z<=75);
  assert.ok(!w.query.circleBlocked(center(x),center(z),6));
  assert.ok(!['water','bridge','void'].includes(w.query.tileKindAt(x,z)));
  assert.equal(ruinsGroundMark(x,z,w.getG(x,z)),mark);
  const key=x+':'+z;assert.ok(!unique.has(key));unique.add(key);
  marks.set(mark,(marks.get(mark)??0)+1);
 }
 for(const [kind,min] of [['approach',15],['foundation',15],['mosaic',10],['inscription',3],['sanctuary',20]])assert.ok(marks.get(kind)>=min,kind+': '+marks.get(kind));
 assert.ok(cells.length<180);
 for(const tile of [T.WATER,T.WATER_DEEP,T.BRIDGE,T.VOID_A,T.VOID_B,T.VOID_EDGE,T.RUNE,T.HERB_CROP,T.WOOD])
  for(let z=58;z<=75;z++)for(let x=65;x<=93;x++)assert.equal(ruinsGroundMark(x,z,tile),null);
});
test('marks skip protected terrain and blocked cells even when the same plan is evaluated elsewhere',()=>{
 assert.deepEqual(ruinsGroundCells({getG:()=>T.WATER,query:{circleBlocked:()=>false}}),[]);
 assert.deepEqual(ruinsGroundCells({getG:()=>T.RUIN_FLOOR,query:{circleBlocked:()=>true}}),[]);
 const target=cells[0];
 const without=ruinsGroundCells({getG:w.getG,query:{circleBlocked(x,y,r){return x===center(target.x)&&y===center(target.z)||w.query.circleBlocked(x,y,r)}}});
 assert.equal(without.length,cells.length-1);
 assert.ok(!without.some(c=>c.x===target.x&&c.z===target.z));
});
test('painter is deterministic and stays inside each cell, with low-saturation matte palette',()=>{
 for(const cell of cells){
  const draw=()=>rects(c=>paintRuinsMark(c,cell));
  const a=draw();assert.deepEqual(a,draw());assert.ok(a.length>=4);
  for(const r of a){
   assert.ok(r.x>=cell.x*16+1&&r.x+r.width<=cell.x*16+15&&r.y>=cell.z*16+1&&r.y+r.height<=cell.z*16+15);
   assert.match(r.color,/^#[0-9a-f]{6}$/);
   const [red,green,blue]=r.color.slice(1).match(/../g).map(s=>parseInt(s,16));
   assert.ok(Math.max(red,green,blue)<=160&&Math.max(red,green,blue)-Math.min(red,green,blue)<45,'avoid bright warning colors '+r.color);
  }
 }
});
test('static chunk painter is deterministic, only paints precomputed safe cells; no geometry or public world data changes',()=>{
 const before={ground:Buffer.from(w.ground),props:JSON.stringify(w.props),lamps:JSON.stringify(w.lamps),objects:JSON.stringify(w.query.objectInteractables),monsters:JSON.stringify(w.query.monsterSpawns)};
 const paint=createRuinsGroundPainter(w);
 const marks=new Set(cells.map(c=>c.x+':'+c.z));
 let count=0;
 for(let z=54;z<=78;z++)for(let x=62;x<=96;x++){
  const t=w.getG(x,z),a=rects(c=>paint(c,x,z,t)),b=rects(c=>paint(c,x,z,t));
  assert.deepEqual(a,b);
  if(marks.has(x+':'+z)){assert.ok(a.length>0);count++;}else assert.deepEqual(a,[]);
  assert.deepEqual(rects(c=>paint(c,x,z,T.WATER)),[]);
  for(const r of a)assert.ok(r.x>=x*16+1&&r.y>=z*16+1&&r.x+r.width<=x*16+15&&r.y+r.height<=z*16+15);
 }
 assert.equal(count,cells.length);
 assert.deepEqual({ground:Buffer.from(w.ground),props:JSON.stringify(w.props),lamps:JSON.stringify(w.lamps),objects:JSON.stringify(w.query.objectInteractables),monsters:JSON.stringify(w.query.monsterSpawns)},before);
 assert.deepEqual(ruinsGroundCells(w),cells);
});
test('optional original ruin atlas selects exactly one bounded cell; absent or wrong dimensions use exact old marks',()=>{
 const atlas={naturalWidth:240,naturalHeight:96},env={hdScale:3,props:{'ruin-pavement-v1':[{img:atlas}]}};const columns={approach:0,foundation:1,mosaic:2,inscription:3,sanctuary:4};
 const draw=createRuinsGroundPainter({...w,env});
 for(const cell of cells){let calls=[],stack=0;
  const c={imageSmoothingEnabled:true,save(){stack++},restore(){stack--},drawImage(...args){calls.push(args)},fillRect(){assert.fail('healthy atlas should not paint box')}};
  draw(c,cell.x,cell.z,w.getG(cell.x,cell.z));assert.equal(stack,0);assert.equal(calls.length,1);
  const [im,sx,sy,sw,sh,x,y,width,height]=calls[0];assert.equal(im,atlas);assert.equal(sx,columns[cell.mark]*48);assert.ok(sy===0||sy===48);
  assert.deepEqual([sw,sh,x,y,width,height],[48,48,cell.x*16,cell.z*16,16,16]);assert.equal(c.imageSmoothingEnabled,false);
  for(const damaged of [null,{hdScale:3,props:{'ruin-pavement-v1':[{img:{naturalWidth:240,naturalHeight:0}}]}},{hdScale:1,props:{'ruin-pavement-v1':[{img:atlas}]}}]){
   const fallback=createRuinsGroundPainter({...w,env:damaged});assert.deepEqual(rects(c=>fallback(c,cell.x,cell.z,w.getG(cell.x,cell.z))),rects(c=>paintRuinsMark(c,cell)));
  }
 }
});
