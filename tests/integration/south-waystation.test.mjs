import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {NS,T}=await load('src/world/generation/tiles.ts');
const {SOUTH_WAYSTATION,SOUTH_LANES,SOUTH_PADS,southWaystationKind,placeSouthWaystation}=await load('src/world/generation/south-waystation.ts');
const {southWaystationBuildingJob,southWaystationWorkJobs}=await load('src/world/generation/south-waystation-art.ts');
const {nearbySaveLanding}=await load('src/application/sessions/saveLanding.ts');
const w=worldLayout('full'),center=n=>n*16+8,free=(x,z,q=w)=>!q.query.circleBlocked(center(x),center(z),6);
const road=(x,z,q=w)=>{assert.ok(free(x,z,q),`blocked ${x},${z}`);assert.ok([T.DIRT,T.DIRT_DARK,T.WOOD].includes(q.getG(x,z)),`not dry path ${x},${z}`);};
test('both closed wayside buildings and clear street network make the same physical station in three layouts',()=>{
 for(const mode of ['base','streets','full']){
  const q=mode==='full'?w:worldLayout(mode);
  const shops=q.buildings.filter(b=>southWaystationKind(b));
  assert.equal(shops.length,2);assert.deepEqual(shops.map(southWaystationKind),['inn','shed']);
  let n=0;
  for(const b of shops){
   assert.equal(b.kind,'house');assert.equal(b.doorX,(b.tx+b.tw/2)*16);assert.equal(b.doorY,(b.tz+b.th)*16);
   for(let z=b.tz;z<b.tz+b.th;z++)for(let x=b.tx;x<b.tx+b.tw;x++){assert.ok(!free(x,z,q));n++;}
  }
  assert.equal(n,44);
  for(const [x,z,a,b] of [...SOUTH_LANES,...SOUTH_PADS])
   for(let j=z;j<z+b;j++)for(let i=x;i<x+a;i++)road(i,j,q);
  for(let z=205;z<=238;z++)for(let x=158;x<=160;x++){road(x,z,q);assert.equal(q.getG(x,z),T.DIRT);}
  for(const [x,z] of [[163,216],[169,216],[177,216],[163,222],[174,222],[173,225],[175,225]])assert.ok(!free(x,z,q),`existing tree ${x},${z}`);
  assert.ok(q.props.some(p=>p.kind==='sign'&&p.variant===3&&Math.abs(p.x-2592)<12&&Math.abs(p.y-center(210))<20));
  const local=q.query.objectInteractables.filter(o=>o.x>=155*16&&o.x<180*16&&o.y>=210*16&&o.y<232*16);
  assert.deepEqual(local,[]);
  assert.deepEqual(q.query.monsterSpawns.filter(o=>o.tx>=155&&o.tx<180&&o.tz>=210&&o.tz<232),[]);
  assert.deepEqual(q.query.npcSpawns.filter(o=>o.tx>=155&&o.tx<180&&o.tz>=210&&o.tz<232).map(o=>[o.id,o.tx,o.tz]),[['south_keeper',166,224]]);
  const before=q.navigation.reachable(center(159),center(210),center(159),center(232));assert.equal(before,true);
  for(const [x,z] of [[162,217],[169,220],[166,222],[173,222],[176,220],[168,225],[148,281],[175,298],[146,311],[159,322]]){
   assert.ok(q.navigation.reachable(center(159),center(210),center(x),center(z)),`route to ${x},${z}`);
  }
 }
});
test('44 covered centers and 12 boundary save samples recover to old connected ground within 64px',()=>{
 const terrain={...w.query,navigation:w.navigation};
 const points=[];
 for(const b of SOUTH_WAYSTATION){
  for(let z=b.tz;z<b.tz+b.th;z++)for(let x=b.tx;x<b.tx+b.tw;x++)points.push([center(x),center(z)]);
  for(const y of [b.tz*16+.5,(b.tz+b.th)*16-.5,center(b.tz+2)])for(const x of [b.tx*16+.5,(b.tx+b.tw)*16-.5])points.push([x,y]);
 }
 assert.equal(points.length,56);
 for(const [x,y] of points){
  assert.ok(w.query.circleBlocked(x,y,6));
  const landed=nearbySaveLanding(terrain,x,y);
  assert.ok(landed&&Math.hypot(landed.x-x,landed.y-y)<=64,`recovery ${x},${y}`);
  assert.ok(!w.query.circleBlocked(landed.x,landed.y,6));
  assert.ok(w.navigation.reachable(w.query.playerSpawn.x,w.query.playerSpawn.y,landed.x,landed.y));
 }
});
test('station placement is transactional: protected road, original occupied dry land, building, pad or paths reject all new work',()=>{
 for(const variant of ['valid','inn','shed','north','central','threshold','workpad','water','crop','road','duplicate']){
  const solid=new Uint8Array(NS**2),buildings=variant==='duplicate'?[{tx:163,tz:218,tw:6,th:4}]:[],marks=[],lamps=[],paint=[];
  const bad={inn:[166,219],shed:[172,219],north:[169,217],central:[169,220],threshold:[172,222],workpad:[165,225]}[variant];
  if(bad)solid[bad[1]*NS+bad[0]]=1;
  const getG=(x,z)=>{
   if(x>=158&&x<=160)return variant==='road'&&x===159&&z===220?T.WATER:T.DIRT;
   if(variant==='water'&&x===176&&z===223)return T.WATER;
   if(variant==='crop'&&x===165&&z===220)return T.CROP;
   return T.GRASS;
  };
  const ok=placeSouthWaystation({getG,solid,buildings,markSolid:(...v)=>marks.push(v),addLamp:(...v)=>lamps.push(v),setG:(...v)=>paint.push(v)});
  assert.equal(ok,variant==='valid',variant);
  if(ok){
   assert.deepEqual(marks,[[163,218,6,4],[171,218,5,4]]);assert.equal(lamps.length,3);assert.equal(buildings.length,2);
   assert.ok(paint.every(([x,z])=>x>160&&!solid[z*NS+x]));
  }else{
   assert.deepEqual([marks.length,lamps.length,paint.length],[0,0,0]);assert.equal(buildings.length,variant==='duplicate'?1:0);
  }
 }
});
test('two native low silhouettes at the real house footprints, closed doors and no out-of-bounds draw jobs',()=>{
 const jobs=w.buildings.filter(b=>southWaystationKind(b)).map(b=>[b,southWaystationBuildingJob(b)]);
 const colors=[];
 for(const [b,job] of jobs){
  const x0=b.tx*16,y0=b.tz*16,x1=x0+b.tw*16,y1=y0+b.th*16,styles=new Set();
  assert.equal(job.y,y1);assert.equal(job.radius,b.tw*8);
  assert.ok(job.x0>=x0-2&&job.x1<=x1+5&&job.y0>=y0-14&&job.y1<=y1+3);
  const ctx={fillStyle:'',fillRect(x,y,a,h){
   assert.ok(a>0&&h>0&&x>=job.x0&&y>=job.y0&&x+a<=job.x1&&y+h<=job.y1,JSON.stringify({x,y,a,h,job}));
   styles.add(this.fillStyle);
  }};
  job.draw(ctx,0);assert.ok(styles.size>=12);colors.push([...styles].sort());
 }
 assert.notDeepEqual(colors[0],colors[1]);
});
test('four flat working-pad marks only appear when both real buildings exist, no new interactive collision',()=>{
 assert.equal(southWaystationWorkJobs([]).length,0);
 assert.equal(southWaystationWorkJobs(w.buildings.filter(b=>southWaystationKind(b)==='inn')).length,0);
 const jobs=southWaystationWorkJobs(w.buildings);assert.equal(jobs.length,4);
 for(const j of jobs){
  const x=Math.floor((j.x0+j.x1)/32),z=Math.floor(j.y/16);
  assert.equal(j.ground,true);assert.equal(j.radius,0);assert.ok(free(x,z));assert.equal(w.getG(x,z),T.WOOD);
  let calls=0;
  j.draw({fillStyle:'',fillRect(a,b,c,d){assert.ok(a>=j.x0&&b>=j.y0&&a+c<=j.x1&&b+d<=j.y1);calls++;}});assert.ok(calls>=2);
 }
});
