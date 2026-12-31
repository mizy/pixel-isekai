import assert from 'node:assert/strict';import {test} from 'node:test';import {resolve} from 'node:path';import fs from 'node:fs';import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {EXPLORATION_CLUES,explorationClueJobs}=await load('src/world/generation/exploration-clue-art.ts');
const manifest=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json','utf8'));
const env={props:Object.fromEntries(EXPLORATION_CLUES.map(m=>[m.asset,[{img:{naturalWidth:60,naturalHeight:42}}]]))};
test('30 reconstructed exploration cues are visible-only on original legal dry tiles across town layouts',()=>{
 assert.equal(EXPLORATION_CLUES.length,30);assert.deepEqual([...new Set(EXPLORATION_CLUES.map(m=>m.route))],[293,294,295,296,297,298]);
 for(const m of EXPLORATION_CLUES)assert.ok(manifest.props[m.asset]?.length,m.asset);
 for(const kind of ['base','streets','full']){const w=worldLayout(kind),before=JSON.stringify(w.ground);const jobs=explorationClueJobs(env,w);assert.equal(jobs.length,30);assert.equal(JSON.stringify(w.ground),before);for(const j of jobs){assert.equal(j.ground,true);assert.equal(j.radius,0);assert.equal(j.motion,undefined);const x=(j.x0+j.x1)/2,y=j.y,r=(j.x1-j.x0)/2;assert.equal(w.query.circleBlocked(x,y,r),false);assert.ok(r<=16);assert.notEqual(w.query.tileKindAt(Math.floor(x/16),Math.floor(y/16)),'water');}}
});
test('independent missing art falls back by omission, without renderer or state mutation',()=>{const w=worldLayout('full');assert.deepEqual(explorationClueJobs(null,w),[]);const props={...env.props};delete props['forest-life-mud-footprints'];const jobs=explorationClueJobs({props},w);assert.equal(jobs.length,30-EXPLORATION_CLUES.filter(m=>m.asset==='forest-life-mud-footprints').length);});

test('297 optional two forest waymarks retain original flat cues when their image fails to load',()=>{
 const w=worldLayout('full');
 const preferred=EXPLORATION_CLUES.filter(m=>m.preferred&&m.route===297);
 assert.deepEqual(preferred.map(m=>[m.route,m.tx,m.tz]),[[297,266,169],[297,284,162]]);
 assert.equal(manifest.props['exploration-forest-waymark-v1'][0].file,'exploration-waymarks/forest-waymark-v1.webp');
 const a={naturalWidth:60,naturalHeight:45};
 const original=explorationClueJobs(env,w);
 const upgraded=explorationClueJobs({props:{...env.props,'exploration-forest-waymark-v1':[{img:a}]}},w);
 assert.equal(original.length,30);assert.equal(upgraded.length,30);
 for(const m of preferred){
  const index=EXPLORATION_CLUES.indexOf(m);
  for(const [j,expected] of [[original[index],env.props[m.asset][0].img],[upgraded[index],a]]){
   const seen=[];const c={save(){},restore(){},translate(){},rotate(){},globalAlpha:1,drawImage(img){seen.push(img)}};
   j.draw(c);assert.deepEqual(seen,[expected]);assert.equal(j.radius,0);assert.equal(j.ground,true);
   assert.equal(w.query.circleBlocked((j.x0+j.x1)/2,j.y,(j.x1-j.x0)/2),false);
  }
 }
});

test('298 wet stones distinguish the fishing bend without adding or losing original route cues',()=>{
 const w=worldLayout('full'),asset='exploration-river-wet-stones-v1';
 const preferred=EXPLORATION_CLUES.filter(m=>m.route===298&&m.preferred);
 assert.deepEqual(preferred.map(m=>[m.tx,m.tz]),[[159,299],[158,307]]);
 assert.equal(manifest.props[asset][0].file,'exploration-waymarks/river-wet-stones-v1.webp');
 const fresh={naturalWidth:60,naturalHeight:24};
 const original=explorationClueJobs(env,w),upgraded=explorationClueJobs({props:{...env.props,[asset]:[{img:fresh}]}},w);
 assert.equal(original.length,30);assert.equal(upgraded.length,30);
 for(const m of preferred){const i=EXPLORATION_CLUES.indexOf(m);
  for(const [j,image] of [[original[i],env.props[m.asset][0].img],[upgraded[i],fresh]]){
   const seen=[];j.draw({save(){},restore(){},translate(){},rotate(){},globalAlpha:1,drawImage:i=>seen.push(i)});
   assert.deepEqual(seen,[image]);assert.equal(j.radius,0);assert.equal(j.ground,true);
   assert.equal(w.query.circleBlocked((j.x0+j.x1)/2,j.y,(j.x1-j.x0)/2),false);
  }
 }
});
