import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { SOUTH_ROAD_RESIDENTS, southRoadDialogue, POI_BY_ID } = await load('data');
const { planTownDialogue } = await load('dialogue');
const { worldLayout } = (await runnerImport(resolve('src/world/generation/layout.ts'), {configFile:false})).module;
const { createTownDialogue } = (await runnerImport(resolve('src/application/sessions/townDialogue.ts'), {configFile:false})).module;

const center = n => n*16+8;
const defaults = {chest:false,fishing:false,camp:false,side:'idle'};
const ids = SOUTH_ROAD_RESIDENTS.map(n=>n.id);
test('both residents are reachable at the existing dry forecourts, not inside buildings or on POIs',()=>{
 for(const mode of ['base','streets','full']){
  const w=worldLayout(mode);
  for(const expected of SOUTH_ROAD_RESIDENTS){
   const actual=w.query.npcSpawns.filter(n=>n.id===expected.id);
   assert.deepEqual(actual,[expected]);
   const x=center(expected.tx),y=center(expected.tz);
   assert.equal(w.query.circleBlocked(x,y,6),false);
   assert.ok(w.navigation.reachable(w.query.playerSpawn.x,w.query.playerSpawn.y,x,y));
   assert.ok(w.query.objectInteractables.every(o=>Math.hypot(o.x-x,o.y-y)>o.r+22));
   for(const id of ['camp_south','chest_south','fishing_river']){
    const poi=POI_BY_ID[id];
    assert.ok(w.navigation.reachable(x,y,center(poi.tx),center(poi.tz)),expected.id+' '+id);
   }
  }
  assert.equal(new Set(w.query.npcSpawns.map(n=>n.id)).size,w.query.npcSpawns.length);
 }
});

test('new optional story responds to either route, both orders and two genuine pond outcomes',()=>{
 for(const id of ids){
  const start = southRoadDialogue(id,defaults);
  const chest = southRoadDialogue(id,{...defaults,chest:true});
  const fish = southRoadDialogue(id,{...defaults,fishing:true});
  const both = southRoadDialogue(id,{...defaults,chest:true,fishing:true,camp:true});
  assert.notDeepEqual(start,chest);assert.notDeepEqual(start,fish);assert.notDeepEqual(chest,fish);
  assert.notDeepEqual(both,chest);assert.notDeepEqual(both,fish);
  assert.match(start.join(''),/旧木箱/);assert.match(start.join(''),/钓|鱼竿/);
  assert.match(both.join(''),/旧箱|旧木箱/);assert.match(both.join(''),/鱼/);
  assert.match(southRoadDialogue(id,{...defaults,side:'lit'}).at(-1),/灯/);
  assert.match(southRoadDialogue(id,{...defaults,side:'engraved'}).at(-1),/小芦/);
  assert.notDeepEqual(southRoadDialogue(id,{...defaults,side:'lit'}),southRoadDialogue(id,{...defaults,side:'engraved'}));
  assert.deepEqual(southRoadDialogue(id,defaults),start);
  assert.deepEqual(planTownDialogue(id,{side:'idle',southRoad:defaults}),{kind:'say',lines:start,after:null});
 }
 assert.equal(southRoadDialogue('mira',defaults),null);
});

test('existing session dialogue reads opened receipts (not only discovered), never grants/spends or rewrites them',()=>{
 for(const id of ids){
  const events=[];const n=SOUTH_ROAD_RESIDENTS.find(n=>n.id===id);
  const poiFound={chest_south:{found:true,opened:false,usedAbs:-999},fishing_river:{found:true,opened:true,usedAbs:14},camp_south:{found:true,opened:false,usedAbs:-999}};
  const session={quest:{stage:3,kills:0},flags:{epilogue:false,firstPageFinalized:false,fireLearned:true,rewriteUnlocked:false,tidesDefended:0},items:{coin:7},equipment:{sword:true},side:'engraved',poiFound,
    say:(name,portrait,lines,finish)=>events.push({name,portrait,lines,finish}),grantReward:()=>assert.fail('duplicate reward'),saveNow:()=>assert.fail('unnecessary save')};
  const before=structuredClone(poiFound);
  const d=createTownDialogue(session,()=>assert.fail('unexpected settlement'));
  d.openNpcDialogue(n);d.openNpcDialogue(n);
  assert.equal(events.length,2);assert.equal(events[0].name,n.name);assert.equal(events[0].finish,undefined);
  assert.deepEqual(events[0],events[1]);assert.deepEqual(events[0].lines,southRoadDialogue(id,{chest:false,fishing:true,camp:false,side:'engraved'}));
  assert.deepEqual(session.poiFound,before);assert.equal(session.items.coin,7);
 }
});
