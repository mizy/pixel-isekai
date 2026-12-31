import test from 'node:test';import assert from 'node:assert/strict';import {resolve} from 'node:path';import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {T}=await load('src/world/generation/tiles.ts'),{worldLayout}=await load('src/world/generation/layout.ts'),{farmWheatSpans,createFarmWheatPainter}=await load('src/world/generation/farm-wheat-canopy.ts');
test('only one original full legal wheat row per plot receives two genuinely distinct continuous spans',()=>{
 for(const kind of ['base','streets','full']){
  const w=worldLayout(kind),before=Buffer.from(w.ground),interactions=JSON.stringify(w.query.objectInteractables),spans=farmWheatSpans(w);
  assert.equal(spans.length,16);const ids=new Set();
  for(let i=0;i<spans.length;i+=2){
   const [a,b]=spans.slice(i,i+2);assert.deepEqual([a.width,b.width,b.x-a.x,b.z-a.z],[12,11,12,0]);assert.notEqual(a.variant,b.variant);
   for(const p of [a,b])for(const x of p.cells){assert.equal(w.getG(x,p.z),T.CROP);assert.equal(w.query.circleBlocked(x*16+8,p.z*16+8,6),false);assert.ok(!ids.has(x+':'+p.z));ids.add(x+':'+p.z);}
  }assert.equal(ids.size,184);assert.deepEqual(Buffer.from(w.ground),before);assert.equal(JSON.stringify(w.query.objectInteractables),interactions);
 }
});
test('atlas sampled as continuous full spans within original cell clip; missing and wrong-size texture preserve all original wheat',()=>{
 const w=worldLayout('full'),art={naturalWidth:576,naturalHeight:192},env={hdScale:3,props:{'farm-wheat-canopy-v1':[{img:art}]}};
 const draw=createFarmWheatPainter(w,env),bad=createFarmWheatPainter(w,{...env,props:{'farm-wheat-canopy-v1':[{img:{naturalWidth:576,naturalHeight:191}}]}}),absent=createFarmWheatPainter(w,null);
 for(const p of farmWheatSpans(w))for(const x of p.cells){
  const calls=[],c={save(){},restore(){},beginPath(){},rect(...r){calls.push(['clip',...r])},clip(){},drawImage(...r){calls.push(['draw',...r])}};draw(c,x,p.z,T.CROP);
  assert.deepEqual(calls,[['clip',x*16,p.z*16,16,16],['draw',art,0,p.variant*48,576,48,p.x*16,p.z*16,p.width*16,16]]);
  calls.length=0;bad(c,x,p.z,T.CROP);absent(c,x,p.z,T.CROP);draw(c,x,p.z,T.HERB_SOIL);assert.deepEqual(calls,[]);
  draw(c,x,p.z+2,T.CROP);assert.deepEqual(calls,[]);
 }
 const target=farmWheatSpans(w)[0];const constrained={...w,query:{...w.query,circleBlocked:(x,y,r)=>x===target.x*16+8&&y===target.z*16+8||w.query.circleBlocked(x,y,r)}};assert.equal(farmWheatSpans(constrained).length,14);
});
