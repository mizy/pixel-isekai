import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {T,NS}=await load('src/world/generation/tiles.ts');
const {HERB_WORKSHOP:p,HERB_WORKSHOP_TRAILS,HERB_WORKSHOP_PADS,isHerbWorkshop,placeHerbWorkshop}=await load('src/world/generation/herb-workshop.ts');
const {herbWorkshopJob}=await load('src/world/generation/herb-workshop-art.ts');
const {herbWorkshopCells,createHerbWorkshopGroundPainter}=await load('src/world/generation/herb-workshop-ground.ts');
const {nearbySaveLanding}=await load('src/application/sessions/saveLanding.ts');
const c=v=>v*16+8,free=(w,x,z)=>!w.query.circleBlocked(c(x),c(z),6);
const modes=['full','streets','base'];
test('real closed garden shed and both original entrances retain access in each layout',()=>{
 for(const mode of modes){
  const w=worldLayout(mode),buildings=w.buildings.filter(isHerbWorkshop);
  assert.equal(buildings.length,1);assert.equal(buildings[0].doorY,3184);
  for(let z=196;z<=198;z++)for(let x=151;x<=154;x++)assert.equal(free(w,x,z),false);
  for(const [x,z,ww,h] of [...HERB_WORKSHOP_TRAILS,...HERB_WORKSHOP_PADS])for(let j=z;j<z+h;j++)for(let i=x;i<x+ww;i++)assert.ok(free(w,i,j),[mode,i,j]);
  for(const [x,z] of [[145,194],[146,194],[150,188],[150,189],[158,195],[160,200],[151,190],[147,192]]){
   assert.ok(free(w,x,z));assert.ok(w.navigation.reachable(w.query.playerSpawn.x,w.query.playerSpawn.y,c(x),c(z)));
  }
  const old=w.query.objectInteractables.filter(o=>o.id==='herb_garden'||o.kind==='herb');
  assert.deepEqual(old.map(o=>[o.id,o.x,o.y,o.r]),[['herb_garden',2328,3016,44],['herb_0',2296,2986,16],['herb_1',2344,3018,16],['herb_2',2312,3050,16]]);
  for(const o of old)assert.ok(!w.query.circleBlocked(o.x,o.y,6));
  const vera=w.query.npcSpawns.find(n=>n.id==='vera'),nico=w.query.npcSpawns.find(n=>n.id==='nico');
  assert.deepEqual([vera.tx,vera.tz,vera.wander],[151.8,190.2,false]);
  assert.deepEqual([nico.tx,nico.tz,nico.range],[147.5,192.5,28]);
  const marks=herbWorkshopCells(w);assert.equal(marks.length,58);assert.equal(marks.filter(m=>m.mark==='mat').length,4);
 }
});
test('placement is atomic and rejects obstacles, affected old roads and duplicate footprints',()=>{
 for(const bad of ['none','body','yard','entry','road','wet','duplicate']){
  let solid=new Uint8Array(NS**2),buildings=bad==='duplicate'?[{...p,kind:'house'}]:[],blocks=[],lamps=[];
  if(bad==='body')solid[197*NS+152]=1;
  if(bad==='yard')solid[199*NS+154]=1;
  if(bad==='entry')solid[194*NS+145]=1;
  const getG=(x,z)=>{
   if(bad==='wet'&&x===155&&z===194)return T.WATER;
   if((z===188||z===189)&&x>=150&&x<=158)return bad==='road'?T.GRASS:T.DIRT;
   if(x>=158&&z>=195&&z<=200)return T.DIRT;
   return T.GRASS;
  };
  const ok=placeHerbWorkshop({solid,buildings,getG,markSolid:(...v)=>blocks.push(v),addLamp:(...v)=>lamps.push(v)});
  assert.equal(ok,bad==='none',bad);
  if(ok){assert.deepEqual(blocks,[[151,196,4,3]]);assert.equal(buildings.length,1);assert.equal(lamps.length,1);}
  else assert.deepEqual([blocks.length,lamps.length,buildings.length],[0,0,bad==='duplicate'?1:0]);
 }
});
test('normal saved positions inside the new shed recover to a nearby reachable legal landing',()=>{
 const w=worldLayout('full'),query={...w.query,navigation:w.navigation};
 const samples=[];
 for(let z=196;z<=198;z++)for(let x=151;x<=154;x++)samples.push([c(x),c(z)]);
 for(const x of [151*16+.5,155*16-.5])for(const y of [196*16+.5,199*16-.5,197*16+8])samples.push([x,y]);
 for(const [x,y] of samples){
  assert.ok(w.query.circleBlocked(x,y,6));const landing=nearbySaveLanding(query,x,y);
  assert.ok(landing&&Math.hypot(x-landing.x,y-landing.y)<=64);
  assert.ok(!w.query.circleBlocked(landing.x,landing.y,6));
  assert.ok(w.navigation.reachable(w.query.playerSpawn.x,w.query.playerSpawn.y,landing.x,landing.y));
 }
});
test('flat working-yard art only on verified grass and custom scale walls stay in exact bounds',()=>{
 const w=worldLayout('full'),marks=herbWorkshopCells(w),paint=createHerbWorkshopGroundPainter(w),rects=[],ctx={fillRect:(...r)=>rects.push(r)};
 for(const m of marks){
  rects.length=0;paint(ctx,m.x,m.z,m.tile);assert.ok(rects.length>=4);assert.ok(free(w,m.x,m.z));
  for(const [x,y,a,b] of rects)assert.ok(x>=m.x*16&&y>=m.z*16&&x+a<=(m.x+1)*16&&y+b<=(m.z+1)*16&&a>0&&b>0);
 }
 assert.equal(herbWorkshopCells({...w,buildings:[]}).length,0);
 for(const [x,z] of [[145,194],[147,192],[150,188],[152,197],[158,195]]){rects.length=0;paint(ctx,x,z,w.getG(x,z));assert.equal(rects.length,0);}
 const job=herbWorkshopJob(w.buildings.find(isHerbWorkshop));rects.length=0;job.draw(ctx);
 assert.ok(rects.length>50);assert.equal(job.y,3184);
 for(const [x,y,a,b] of rects)assert.ok(a>0&&b>0&&x>=job.x0&&y>=job.y0&&x+a<=job.x1&&y+b<=job.y1,JSON.stringify([x,y,a,b,job]));
});

test('south garden fence opening retains source props and bounds all terminal art outside the walkable cells',async()=>{
 const {herbGardenFenceJob}=await load('src/world/generation/herb-garden-fence-art.ts');
 for(const mode of modes){
  const w=worldLayout(mode),fence=w.props.filter(p=>p.kind==='fence'&&p.y===c(194));
  const at=x=>fence.find(p=>p.x===c(x));
  assert.ok(at(145));assert.equal(herbGardenFenceJob(at(145),null),null);
  assert.equal(herbGardenFenceJob(at(142),null),undefined);
  const previous=herbGardenFenceJob(at(143),null);assert.equal(previous.x1,145*16);
  const left=herbGardenFenceJob(at(144),null),right=herbGardenFenceJob(at(147),null);
  assert.equal(left.x1,145*16);assert.equal(right.x0,147*16);
  for(const j of [previous,left,right]){
   const clips=[];let depth=0;const ctx={fillStyle:'',save(){depth++},restore(){depth--},beginPath(){},rect(...r){clips.push(r)},clip(){},fillRect(){}};
   j.draw(ctx);assert.equal(depth,0);assert.deepEqual(clips,[[j.x0,j.y0,j.x1-j.x0,j.y1-j.y0]]);
  }
  for(const x of [145,146])for(let dy=-16;dy<=16;dy+=2)assert.ok(!w.query.circleBlocked(c(x),c(194)+dy,6));
 }
});
