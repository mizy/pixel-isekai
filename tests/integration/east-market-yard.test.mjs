import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {T}=await load('src/world/generation/tiles.ts');
const {eastMarketYardCells,createEastMarketYardPainter}=await load('src/world/generation/east-market-yard.ts');
const center=v=>v*16+8;
test('east-market yard flat wear connects original road and cart apron without creating obstacles',()=>{
 for(const mode of ['full','streets','base']){
  const w=worldLayout(mode),marks=eastMarketYardCells(w),m=new Map(marks.map(v=>[v.x+','+v.z,v]));
  assert.equal(m.size,25);assert.equal(marks.filter(v=>v.mark==='access').length,7);assert.equal(marks.filter(v=>v.mark==='wheel').length,14);
  assert.equal(marks.filter(v=>v.mark==='yard').length,2);assert.equal(marks.filter(v=>v.mark==='apron').length,2);
  for(const a of marks){
   assert.equal(w.getG(a.x,a.z),a.tile);assert.ok(!w.query.circleBlocked(center(a.x),center(a.z),6));
   assert.ok([T.GRASS,T.GRASS_TUFT,T.GRASS_FLOWER,T.DIRT,T.DIRT_DARK,T.COBBLE,T.COBBLE_DARK,T.STONE,T.STONE_DARK].includes(a.tile));
  }
  for(const [x,z] of [[175,163],[175,164],[175,165],[175,166],[174,166],[173,166],[172,166],[171,166]])assert.ok(m.has(x+','+z));
  for(const [x,z] of [[155,164],[160,160],[175,162],[178,166],[180,167],[172,153]])assert.ok(!m.has(x+','+z));
  // Original existing main roadway and fountain / smithy etc remain unchanged.
  assert.equal(w.getG(175,162),T.COBBLE);assert.ok(!w.query.circleBlocked(center(175),center(162),6));
  assert.equal(w.getG(171,166),T.COBBLE);assert.ok(w.query.circleBlocked(center(155),center(164),6));
  assert.ok(w.query.objectInteractables.some(o=>o.id==='fountain'&&o.x===center(155)&&o.y===center(164)));
 }
});
test('market marks skip water, rune and blocked cells; paving transition requires paving',()=>{
 const w={getG:(x,z)=>x===174&&z===163?T.WATER:x===175&&z===164?T.RUNE:T.GRASS,query:{circleBlocked:(a,b)=>a===center(176)&&b===center(165)}};
 const marks=eastMarketYardCells(w);
 for(const [x,z] of [[174,163],[175,164],[176,165],[171,166],[172,165]])assert.ok(!marks.some(a=>a.x===x&&a.z===z));
});
test('actual painter is deterministic and stays within each selected original tile',()=>{
 const w=worldLayout('full'),marks=eastMarketYardCells(w),paint=createEastMarketYardPainter(w),rects=[];
 const c={fillRect:(...r)=>rects.push(r)};
 for(const m of marks){
  rects.length=0;paint(c,m.x,m.z,m.tile);assert.ok(rects.length>=3,m.x+','+m.z);
  for(const [x,y,a,b] of rects)assert.ok(x>=m.x*16&&y>=m.z*16&&x+a<=(m.x+1)*16&&y+b<=(m.z+1)*16&&a>0&&b>0);
  const expected=rects.slice();rects.length=0;paint(c,m.x,m.z,m.tile);assert.deepEqual(rects,expected);
  rects.length=0;paint(c,m.x,m.z,T.WATER);assert.equal(rects.length,0);
 }
 rects.length=0;paint(c,180,167,T.GRASS);assert.equal(rects.length,0);
});
