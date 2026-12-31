import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
import {load} from './load.mjs';
const {CREEK_BRIDGEKEEPER,creekBridgeDialogue,POI_BY_ID}=await load('data');
const {planTownDialogue}=await load('dialogue');
const {worldLayout}=(await runnerImport(resolve('src/world/generation/layout.ts'),{configFile:false})).module;
const p=n=>({x:n.tx*16+8,y:n.tz*16+8}),d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
test('creek bridgekeeper is an optional native resident on the original dry bank, clear of old POIs',()=>{
 for(const mode of ['base','streets','full']){
   const w=worldLayout(mode),q=w.query,origin=p(CREEK_BRIDGEKEEPER);
   assert.deepEqual(q.npcSpawns.filter(n=>n.id===CREEK_BRIDGEKEEPER.id),[CREEK_BRIDGEKEEPER]);
   assert.equal(q.tileKindAt(CREEK_BRIDGEKEEPER.tx,CREEK_BRIDGEKEEPER.tz),'grass');
   assert.ok(!q.circleBlocked(origin.x,origin.y,12));
   assert.ok(w.navigation.reachable(q.playerSpawn.x,q.playerSpawn.y,origin.x,origin.y));
   for(const id of ['camp_west','fishing_creek','stele_west','chest_west']){
     const target=p(POI_BY_ID[id]);assert.ok(d(target,origin)>90);
     assert.ok(w.navigation.reachable(origin.x,origin.y,target.x,target.y));
   }
   assert.ok(q.monsterSpawns.every(m=>d(p(m),origin)>250));
 }
});
test('old chest and stele receipts independently unlock a narrative, not a settlement',()=>{
 const idle=creekBridgeDialogue({stone:false,chest:false}),stone=creekBridgeDialogue({stone:true,chest:false}),chest=creekBridgeDialogue({stone:false,chest:true}),both=creekBridgeDialogue({stone:true,chest:true});
 assert.match(idle[1],/两边都可以先走/);assert.match(stone[1],/你见过东岸/);
 assert.match(chest[1],/旧桥另一头/);assert.match(both[1],/两头都走到了.*后来的人扶一下桥栏/);
 assert.equal(new Set([idle[1],stone[1],chest[1],both[1]]).size,4);
 for(const f of [{stone:false,chest:false},{stone:true,chest:false},{stone:false,chest:true},{stone:true,chest:true}]){
   const plan=planTownDialogue(CREEK_BRIDGEKEEPER.id,{stage:3,side:'idle',creekBridge:f});
   assert.deepEqual(plan.lines,creekBridgeDialogue(f));assert.equal(plan.after,null);
 }
});
