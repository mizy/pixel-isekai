import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
import {load} from './load.mjs';
const {SOUTH_BANK_ENCOUNTER,POI_BY_ID,SOUTH_ROAD_RESIDENTS,creatureId,southRoadDialogue}=await load('data');
const {spawnMonster}=await load('characters');
const {worldLayout}=(await runnerImport(resolve('src/world/generation/layout.ts'),{configFile:false})).module;
const center=n=>n*16+8;
const distance=(a,b)=>Math.hypot(center(a.tx)-center(b.tx),center(a.tz)-center(b.tz));
test('optional south bank pocket adds three existing profiles outside the original route and keeps original boss',()=>{
 for(const mode of ['base','streets','full']){
  const w=worldLayout(mode),all=w.query.monsterSpawns,old=all.find(m=>m.fieldBoss==='stone_guardian'&&m.tx===68&&m.tz===60);
  assert.ok(old);assert.deepEqual(all.filter(m=>SOUTH_BANK_ENCOUNTER.some(s=>s.tx===m.tx&&s.tz===m.tz)),[...SOUTH_BANK_ENCOUNTER]);
  for(const m of SOUTH_BANK_ENCOUNTER){
   const x=center(m.tx),y=center(m.tz);assert.ok(!w.query.circleBlocked(x,y,24));
   assert.ok(w.navigation.reachable(center(176),center(298),x,y));assert.ok(w.navigation.reachable(x,y,center(176),center(298)));
   assert.ok(['chest_south','camp_south','fishing_river'].every(id=>distance(m,POI_BY_ID[id])>300));
   assert.ok(SOUTH_ROAD_RESIDENTS.every(n=>distance(m,n)>300));
  }
  const safe=[[171,295],[176,298],[159,298],[148,282],[146,311],[159,322]];
  assert.ok(safe.every(([tx,tz])=>SOUTH_BANK_ENCOUNTER.every(m=>distance(m,{tx,tz})>220)));
  assert.ok(safe.slice(1).every(([tx,tz],i)=>w.navigation.reachable(center(safe[i][0]),center(safe[i][1]),center(tx),center(tz))));
 }
});
test('new named encounter reuses existing creatures and exact guardian stats, no new behavior or loot',()=>{
 const rng={effects:()=>.5,behavior:()=>.5};
 const rows=SOUTH_BANK_ENCOUNTER.map(s=>spawnMonster(rng,s.kind,center(s.tx),center(s.tz),'normal',{
  ...(s.elite?{elite:true}:{}),...(s.fieldBoss?{fieldBoss:s.fieldBoss}:{}),...(s.name?{name:s.name}:{})}));
 assert.deepEqual(rows.map(m=>[creatureId(m),m.maxHp,m.dmg,m.role]),[['reed_serpent',20,8,'normal'],['marsh_crab',26,8,'normal'],['stone_guardian',148,15,'normal']]);
 assert.equal(rows[2].name,'河岸残碑守卫');assert.equal(rows[2].fieldBoss,'stone_guardian');assert.equal(rows[2].elite,true);
 assert.match(southRoadDialogue('river_netmender',{chest:false,fishing:false,camp:false,side:'idle',encounter:true}).join(''),/东南.*水蛇.*蟹.*残碑守卫.*不必/);
});
