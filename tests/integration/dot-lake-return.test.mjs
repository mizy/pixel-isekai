import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
import {load} from './load.mjs';
const {POI_BY_ID,POIS}=await load('data');
const {normalizeSave,defaultSave}=await load('saves');
const {createExploration}=(await runnerImport(resolve('src/application/sessions/exploration.ts'),{configFile:false})).module;
const {worldLayout}=(await runnerImport(resolve('src/world/generation/layout.ts'),{configFile:false})).module;
const id='stele_lake_return',def=POI_BY_ID[id];
function scene(discoveries={}){
 const rewards=[],say=[],saves=[];let pending;
 const session={mode:'play',poiFound:structuredClone(discoveries),absTime:()=>25,heroPortrait:()=>0,audio:{play(){}},addToast(){},addFloater(){},burst(){},saveNow(){saves.push(structuredClone(session.poiFound))},grantReward(r){rewards.push({...r});return JSON.stringify(r)},say(name,portrait,lines,done){say.push({name,lines});session.mode='dialogue';pending=done;}};
 Object.assign(session,createExploration(session));
 return {session,rewards,say,saves,finish(run){session.mode='play';const cb=pending;pending=undefined;if(run)cb?.();}};
}
test('new village return mark keeps existing lake fishing and all three legal map approaches',()=>{
 assert.equal(def.kind,'stele');assert.deepEqual([def.tx,def.tz],[228,77]);assert.deepEqual(def.oneTimeReward,{ink:1});assert.equal(def.repeatReward,undefined);assert.equal(def.cooldownHours,undefined);
 assert.equal(POIS.filter(p=>p.id===id).length,1);
 assert.deepEqual([POI_BY_ID.fishing_lake.tx,POI_BY_ID.fishing_lake.tz,POI_BY_ID.fishing_lake.cooldownHours],[202,66,2]);
 for(const mode of ['base','streets','full']){
  const w=worldLayout(mode),points=w.query.objectInteractables.filter(o=>o.id==='poi_'+id);assert.equal(points.length,1);
  const p=points[0],home=w.query.playerSpawn,fish=w.query.objectInteractables.find(o=>o.id==='poi_fishing_lake');
  assert.equal(w.query.circleBlocked(p.x,p.y,6),false);assert.ok(w.navigation.reachable(home.x,home.y,p.x,p.y));
  assert.ok(w.navigation.reachable(p.x,p.y,fish.x,fish.y));assert.ok(w.navigation.reachable(p.x,p.y,home.x,home.y));
 }
});
test('new record starts absent in old save; abandoned reading, repeat and reload cannot mint another ink',()=>{
 const old=normalizeSave(defaultSave());assert.ok(!old.discoveries[id]?.opened);
 const f=scene(old.discoveries);f.session.handlePoi(id);assert.ok(f.session.poiFound[id].found);assert.ok(!f.session.poiFound[id].opened);assert.match(f.say.at(-1).lines.join(''),/西北.*钓鱼点/);
 f.finish(false);assert.deepEqual(f.rewards,[]);assert.ok(!f.session.poiFound[id].opened);
 f.session.handlePoi(id);f.finish(true);assert.deepEqual(f.rewards,[{ink:1}]);assert.ok(f.session.poiFound[id].opened);
 f.session.handlePoi(id);assert.deepEqual(f.say.at(-1).lines,[def.doneText]);f.finish(true);assert.deepEqual(f.rewards,[{ink:1}]);
 const saved=defaultSave();saved.discoveries=f.session.poiFound;const round=normalizeSave(JSON.parse(JSON.stringify(saved)));assert.ok(round.discoveries[id].opened);
 const reload=scene(round.discoveries);reload.session.handlePoi(id);assert.deepEqual(reload.say.at(-1).lines,[def.doneText]);reload.finish(true);assert.deepEqual(reload.rewards,[]);
});
