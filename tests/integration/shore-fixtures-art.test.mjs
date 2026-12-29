import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load((process.env.PIXEL_GEOMETRY_ROOT??'.')+'/src/world/generation/layout.ts');
const {T}=await load((process.env.PIXEL_GEOMETRY_ROOT??'.')+'/src/world/generation/tiles.ts');
const {lakeNorthTiePeg,creekRailEndJobs}=await load('src/world/generation/shore-fixtures-art.ts');
const w=worldLayout('full');
const capture=(job,t=0)=>{const calls=[];job.draw({fillStyle:'',save(){},restore(){},fillRect(...r){calls.push([this.fillStyle,...r]);}},t);return calls;};
const within=(job,rects)=>rects.every(([,x,y,width,height])=>width>0&&height>0&&x>=job.x0&&y>=job.y0&&x+width<=job.x1&&y+height<=job.y1);
test('north lane tie peg keeps original grass verge and through-road unobstructed and grounded',()=>{
 const job=lakeNorthTiePeg(w,w.buildings);assert.ok(job);assert.equal(job.ground,true);assert.equal(job.radius,0);assert.equal(job.motion,'town');
 const tx=236,tz=67;assert.equal(w.query.tileKindAt(tx,tz),'grass');assert.equal(w.query.tileKindAt(tx,tz+1),'dirt');
 assert.equal(w.query.circleBlocked(tx*16+8,tz*16+8,6),false);assert.equal(w.query.circleBlocked(tx*16+8,(tz+1)*16+8,6),false);
 const a=capture(job,0),b=capture(job,1);assert.ok(within(job,a)&&within(job,b));assert.deepEqual(a.slice(0,-1),b.slice(0,-1));assert.notDeepEqual(a.at(-1),b.at(-1));
 assert.equal(lakeNorthTiePeg(w,[]),null);assert.equal(lakeNorthTiePeg({...w,getG:(x,z)=>x===tx&&z===tz?T.WATER:w.getG(x,z)},w.buildings),null);
});
test('broken rail stubs lie strictly on original bridge deck edges adjacent to blocked water; no extra path or collision',()=>{
 const jobs=creekRailEndJobs(w);assert.equal(jobs.length,2);
 for(const [i,[tx,tz,edge]] of [[121,70,-1],[125,71,1]].entries()){
  const job=jobs[i];assert.equal(job.ground,true);assert.equal(job.radius,0);
  assert.equal(w.query.tileKindAt(tx,tz),'bridge');assert.equal(w.query.tileKindAt(tx,tz+edge),'water');
  assert.equal(w.query.circleBlocked(tx*16+8,tz*16+8,6),false);assert.equal(w.query.circleBlocked(tx*16+8,(tz+edge)*16+8,6),true);
  assert.ok(job.x0>=tx*16&&job.x1<=(tx+1)*16&&job.y0>=tz*16&&job.y1<=(tz+1)*16);
  assert.ok(within(job,capture(job)));assert.deepEqual(capture(job,0),capture(job,1));
 }
 assert.equal(creekRailEndJobs({...w,getG:(x,z)=>x===121&&z===70?T.DIRT:w.getG(x,z)}).length,1);
 assert.equal(creekRailEndJobs({...w,getG:(x,z)=>x===125&&z===72?T.DIRT:w.getG(x,z)}).length,1);
});
