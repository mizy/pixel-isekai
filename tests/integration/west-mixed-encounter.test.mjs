import assert from 'node:assert/strict';import{test}from'node:test';import{resolve}from'node:path';import{runnerImport}from'vite';import{load}from'./load.mjs';
const{WEST_MIXED_ENCOUNTER,monsterBase,POIS,ST}=await load('data');const{planTownDialogue}=await load('dialogue');const{worldLayout}=(await runnerImport(resolve('src/world/generation/layout.ts'),{configFile:false})).module;
const point=n=>({x:n.tx*16+8,y:n.tz*16+8}),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
test('west meadow mixed group occupies original open grass, all native aggro ranges overlap, main road stays safe',()=>{
 for(const mode of['base','streets','full']){const w=worldLayout(mode),q=w.query,group=WEST_MIXED_ENCOUNTER,center=point({tx:99,tz:141}),road=point({tx:100,tz:160});assert.equal(q.monsterSpawns.length,46);
  assert.deepEqual(q.monsterSpawns.slice(-6,-3),group);assert.ok(!q.circleBlocked(center.x,center.y,24));assert.ok(w.navigation.reachable(q.playerSpawn.x,q.playerSpawn.y,road.x,road.y));assert.ok(w.navigation.reachable(road.x,road.y,center.x,center.y));for(const m of group){const p=point(m),stats=monsterBase(m.kind);assert.equal(q.tileKindAt(m.tx,m.tz),'grass');assert.ok(!q.circleBlocked(p.x,p.y,24));assert.ok(distance(p,center)<stats.aggroR);assert.ok(160*16+8-p.y>stats.aggroR+180);assert.ok(POIS.every(o=>distance(p,point(o))>300));assert.ok(q.monsterSpawns.filter(o=>!group.some(m=>m.tx===o.tx&&m.tz===o.tz)).every(o=>distance(p,point(o))>300));}}
});
test('Roland gives nonmandatory accurate group advice only to prepared players with the actual spawn group',()=>{
 const f={stage:ST.ANCHORS,kills:3,epilogue:false,westMixedEncounter:true};const yes=planTownDialogue('roland',f);assert.match(yes.lines.join(''),/二十八格.*二十格.*甲壳虫.*野猪.*提灯幽灵.*向南撤回官道.*不是主线必经/);assert.equal(yes.after,null);assert.doesNotMatch(planTownDialogue('roland',{...f,westMixedEncounter:false}).lines.join(''),/西郊有一处/);assert.doesNotMatch(planTownDialogue('roland',{...f,stage:ST.CLEAR}).lines.join(''),/西郊有一处/);
});
