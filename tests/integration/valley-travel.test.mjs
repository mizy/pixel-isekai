import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { createSession } = await load('application');
const { ST, WORLD, VALLEY } = await load('data');
const { normalizeSave } = await load('saves');
const { valleyGateIntent } = await load('ui');
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile: false })).module;
const { createActiveArea } = (await runnerImport(resolve('src/application/sessions/activeArea.ts'), { configFile: false })).module;
const noop = () => {};
function setup(t) {
  const old = globalThis.document;
  globalThis.document = { createElement: () => ({ width:0,height:0,getContext:()=>({drawImage:noop,fillRect:noop}) }) };
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old});
  const runtime=createSession(42,1024*1024);
  const world={
    playerSpawn:{x:80,y:100}, portal:{x:80,y:100}, miniCanvas:{}, npcSpawns:[],monsterSpawns:[],objectInteractables:[],
    tileKindAt:()=> 'grass',circleBlocked:()=>false,isSolidAt:()=>false,moveWithCollision:noop,
    navigation:{start:noop,dispose:noop},
  };
  const input={ takeClick:()=>null,axis:()=>({x:0,y:0,mag:0}), isSprinting:()=>false,isDown:()=>false,wasPressed:()=>false };
  const g=Game({tileset:{naturalWidth:128}}, {}, input, {...runtime,region:{create:()=>world}});
  t.after(()=>{g.dispose();runtime.dispose()});
  g.mode='play';g.activeSlot=0;g.prologueSeen=true;
  g.quests.restore({...g.quest,stage:ST.EPILOGUE},'idle');
  g.story.restore({...g.flags,epilogue:true,endingSeen:true,bossDefeated:true});
  g.motion.relocate(world.portal);
  g.pages.restore(['learn_lamp','ring']);
  g.pages.advance(.1,g.player);g.pages.advance(3,g.player);g.pages.hurt();
  const writes=[];let success=true;
  g.slots={writeSlot(slot,data){if(!success)return false;writes.push(structuredClone(data));return true;}};
  return {g,writes,allowWrite:yes=>{success=yes},runtime};
}
test('area selection is exclusive and bounds belong to the selected region',()=>{
  const area=createActiveArea();
  const dungeon={data:{width:512,height:320},monsters:[]};
  const visit={data:{query:{width:1536,height:1536}},returnPos:{x:80,y:100},monsters:[]};
  assert.equal(area.id(),'world');
  assert.deepEqual(area.bounds(),{width:WORLD,height:WORLD});
  assert.ok(area.enterDungeon(dungeon));
  assert.equal(area.enterValley(visit),false);
  assert.deepEqual(area.bounds(),{width:512,height:320});
  assert.ok(area.leave('dungeon'));
  assert.ok(area.enterValley(visit));
  assert.equal(area.dungeon(),null);
  assert.equal(area.enterDungeon(dungeon),false);
  assert.equal(area.leave('dungeon'),false);
  assert.deepEqual(area.bounds(),{width:1536,height:1536});
  assert.ok(area.leave(VALLEY.id));
  assert.equal(area.id(),'world');
});
test('gate cancel and failed entry preserve pages and first-page location; successful visits persist and return',t=>{
  const {g,writes,allowWrite}=setup(t);
  assert.ok(g.pages.canUndo());
  assert.ok(g.openValleyGate());
  assert.equal(g.mode,'valley_gate');
  g.pressed=k=>k==='escape';g.updateValleyGate();g.pressed=()=>false;
  assert.equal(g.mode,'play');assert.equal(g.areas.id(),'world');assert.equal(writes.length,0);
  assert.ok(g.pages.canUndo());
  allowWrite(false);assert.equal(g.enterValley(),false);
  assert.equal(g.areas.id(),'world');assert.equal(g.quest.portalUsed,false);
  assert.ok(g.pages.canUndo());assert.equal(writes.length,0);
  assert.deepEqual([g.player.x,g.player.y],[80,100]);
  allowWrite(true);assert.ok(g.enterValley());
  assert.equal(g.areas.id(),VALLEY.id);assert.equal(g.inDungeon,false);assert.equal(g.quest.portalUsed,true);
  const entered=writes.at(-1);
  assert.deepEqual(entered.region,{id:VALLEY.id,x:248,y:1016});
  assert.deepEqual([entered.player.x,entered.player.y],[80,100]);
  assert.deepEqual([g.player.x,g.player.y],[248,1016]);
  assert.equal(g.pages.canUndo(),false);
  assert.equal(g.sceneSnapshot().sceneId,VALLEY.id);
  assert.equal(g.activeCollision().isSolidAt(47*16+8,49*16+8),true);
  const clock=[g.day,g.hours,g.nextTideAbs];
  g.updateValleyPlay(.1);
  assert.deepEqual([g.day,g.hours,g.nextTideAbs],clock);
  g.motion.relocate({x:264,y:1032});
  const saved=g.collectSave(0);
  assert.deepEqual(saved.region,{id:VALLEY.id,x:264,y:1032});
  assert.deepEqual([saved.player.x,saved.player.y],[80,100]);
  g.applySave(normalizeSave(saved));
  assert.equal(g.areas.id(),VALLEY.id);
  assert.deepEqual([g.player.x,g.player.y],[264,1032]);
  g.motion.relocate(g.valley.data.query.exit);
  g.pages.advance(.1,g.player);g.pages.hurt();
  assert.ok(g.pages.canUndo());
  allowWrite(false);assert.equal(g.exitValley(),false);
  assert.equal(g.areas.id(),VALLEY.id);assert.ok(g.pages.canUndo());
  allowWrite(true);assert.ok(g.exitValley());
  assert.equal(g.areas.id(),'world');assert.equal(g.pages.canUndo(),false);
  assert.deepEqual([g.player.x,g.player.y],[80,100]);
  assert.equal(writes.at(-1).region,undefined);
  assert.deepEqual([g.day,g.hours,g.nextTideAbs],clock);
});
test('legacy/invalid region never relocates a first-page save into a different coordinate space',t=>{
  const {g}=setup(t);
  const base=g.collectSave(0), region={id:VALLEY.id,x:248,y:1016};
  assert.deepEqual(normalizeSave({...base,region}).region,region);
  for(const bad of [
    {...base,version:7,region},
    {...base,region:{...region,id:'other'}},
    {...base,region:{...region,x:1536}},
    {...base,region:{...region,y:NaN}},
    {...base,region,flags:{...base.flags,epilogue:false}},
  ])assert.equal(normalizeSave(bad).region,undefined);
  assert.equal(valleyGateIntent(k=>k==='escape'||k==='enter',null),'cancel');
  assert.equal(valleyGateIntent(()=>false,{x:50,y:170}),'enter');
  assert.equal(valleyGateIntent(()=>false,{x:250,y:170}),'cancel');
});
