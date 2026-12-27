import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {createValleyQuery}=await load('src/world/generation/valley.ts');
const {VALLEY_WATER_PIERS,valleyWaterPiers,createValleyWaterRuins}=await load('src/world/generation/valley-water-ruins.ts');
const {T}=await load('src/world/generation/tiles.ts');
function input(restored){
 const query=createValleyQuery(restored);
 return {query,getG:(x,z)=>query.tileKindAt(x,z)==='water'?T.WATER:query.tileKindAt(x,z)==='bridge'?T.BRIDGE:T.STONE};
}
function draw(ruins,x,z,tile){
 const a=[],c={fillStyle:'',fillRect(x,y,w,h){a.push({x,y,w,h,col:this.fillStyle});}};
 ruins.paint(c,x,z,tile);return a;
}
test('all four footprints in both original bridge states are entirely existing blocked water, leave two crossing lanes',()=>{
 for(const restored of [false,true]){
  const i=input(restored),piers=valleyWaterPiers(i),ruins=createValleyWaterRuins(i);
  assert.deepEqual(piers,VALLEY_WATER_PIERS);assert.equal(piers.length,4);
  let cells=0;
  for(let z=0;z<96;z++)for(let x=0;x<96;x++){
   const marked=piers.some(p=>x>=p.x&&x<p.x+p.w&&z>=p.z&&z<p.z+p.h);
   const a=draw(ruins,x,z,i.getG(x,z));
   if(marked){cells++;assert.ok(a.length>=3);assert.equal(i.query.tileKindAt(x,z),'water');assert.ok(i.query.circleBlocked(x*16+8,z*16+8,6));}
   else assert.deepEqual(a,[]);
   if(z>=47&&z<=51||z>=77&&z<=81)assert.deepEqual(a,[]);
  }
  assert.equal(cells,24);
 }
});
test('a partial footprint, protected or newly walkable tile rejects the whole pier, no orphan art or ripple suppression',()=>{
 const i=input(false),p=VALLEY_WATER_PIERS[0];
 for(const bad of ['bridge','dry','walkable']){
  const query={circleBlocked(x,y,r){return bad==='walkable'&&x===p.x*16+8&&y===p.z*16+8?false:i.query.circleBlocked(x,y,r);}};
  const getG=(x,z)=>x===p.x&&z===p.z&&bad!=='walkable'?(bad==='bridge'?T.BRIDGE:T.GRASS):i.getG(x,z);
  const j={getG,query},ruins=createValleyWaterRuins(j);
  assert.equal(valleyWaterPiers(j).length,3);
  for(let z=p.z;z<p.z+p.h;z++)for(let x=p.x;x<p.x+p.w;x++){
   assert.deepEqual(draw(ruins,x,z,T.WATER),[]);
   assert.equal(ruins.occludesMotion(x,z,T.WATER,4,5,7,2),false);
  }
 }
});
test('deterministic per-tile clipped stone surfaces with exact opaque wave bounds, free water retains motion',()=>{
 const i=input(true),ruins=createValleyWaterRuins(i);
 let covered=0,free=0;
 for(const p of VALLEY_WATER_PIERS)for(let z=p.z;z<p.z+p.h;z++)for(let x=p.x;x<p.x+p.w;x++){
  const a=draw(ruins,x,z,T.WATER);assert.deepEqual(a,draw(ruins,x,z,T.WATER_DEEP));
  for(const r of a)assert.ok(r.x>=x*16&&r.y>=z*16&&r.x+r.w<=(x+1)*16&&r.y+r.h<=(z+1)*16);
  for(let y=1;y<=13;y++)for(let u=1;u<=7;u++){
   const l=x*16+u,t=z*16+y;
   const hit=a.some(r=>!r.col.startsWith('rgba(')&&l<r.x+r.w&&l+7>r.x&&t<r.y+r.h&&t+2>r.y);
   assert.equal(ruins.occludesMotion(x,z,T.WATER,u,y,7,2),hit);
   if(hit)covered++;else free++;
  }
  assert.deepEqual(draw(ruins,x,z,T.BRIDGE),[]);
  assert.equal(ruins.occludesMotion(x,z,T.BRIDGE,4,5,7,2),false);
 }
 assert.ok(covered>1000&&free>20,{covered,free}.toString());
 assert.equal(ruins.occludesMotion(48,44,T.WATER,2,4,7,2),false);
});
