import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { createSession } = await load('application');
const { ST, WORLD, VALLEY } = await load('data');
const { normalizeSave, summarizeSave } = await load('saves');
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

test('choice intent cancellation takes precedence over both confirmation inputs',async()=>{
  const {valleyChoiceIntent}=await load('ui');
  assert.equal(valleyChoiceIntent(k=>k==='escape'||k==='1',{x:100,y:160}),'cancel');
  assert.equal(valleyChoiceIntent(()=>false,{x:100,y:88}),'lamp');
  assert.equal(valleyChoiceIntent(()=>false,{x:100,y:151}),'memory');
  assert.equal(valleyChoiceIntent(()=>false,{x:100,y:218}),'cancel');
});
for(const choice of ['lamp','memory'])test('zero ink and no learned strokes: '+choice+' choice is atomic, final and persisted across return',t=>{
  const {g,writes,allowWrite,runtime}=setup(t);
  const legacy=normalizeSave({...g.collectSave(0),version:7,pages:[],items:{...g.items,ink:0}});
  g.applySave(legacy);g.mode='play';
  assert.equal(g.quest.valleyChoice,undefined);assert.equal(g.items.ink,0);assert.equal(g.pages.has('learn_lamp'),false);
  assert.ok(g.enterValley());
  const p=g.valley.data.query.destination;
  // Region query verifies the ordinary southern route reaches both endpoints
  // even for a legal old save that has no optional bridge or inks.
  assert.ok(g.valley.data.query.reachable(g.player.x,g.player.y,p.x,p.y));
  g.motion.relocate(p);
  assert.equal(g.valleyStoryPrompt(),'[E] 与摆渡人交谈');
  const before=g.collectSave(0),n=writes.length,clock=[g.day,g.hours,g.nextTideAbs];
  assert.ok(g.interactValleyStory());assert.equal(g.mode,'valley_choice');
  g.pressed=k=>k==='escape';g.updateValleyChoice();g.pressed=()=>false;
  assert.equal(g.mode,'play');assert.equal(g.quest.valleyChoice,undefined);
  assert.equal(writes.length,n);assert.deepEqual(g.items,before.items);
  assert.ok(g.interactValleyStory());
  allowWrite(false);
  runtime.advance(1/60,()=>g.commitValleyChoice(choice));
  assert.equal(g.mode,'valley_choice');assert.equal(g.quest.valleyChoice,undefined);
  assert.equal(writes.length,n);assert.equal(g.saveFailed,true);
  allowWrite(true);
  runtime.advance(1/60,()=>g.commitValleyChoice(choice));
  assert.equal(g.mode,'dialogue');assert.equal(g.quest.valleyChoice,choice);
  assert.equal(writes.length,n+1);assert.deepEqual(writes[n].items,before.items);
  assert.deepEqual(writes[n].region,before.region);
  assert.equal(writes[n].quest.valleyChoice,choice);
  assert.match(summarizeSave(writes[n]),/二章已落笔/);
  assert.deepEqual([g.day,g.hours,g.nextTideAbs],clock);
  const chosen=writes.at(-1);
  assert.equal(g.commitValleyChoice(choice==='lamp'?'memory':'lamp'),false);
  assert.equal(writes.length,n+1);
  g.applySave(normalizeSave(chosen));
  assert.equal(g.quest.valleyChoice,choice);assert.equal(g.mode,'play');
  assert.equal(g.valleyStoryPrompt(),'[E] 与摆渡人重逢');
  assert.ok(g.interactValleyStory());assert.equal(g.mode,'dialogue');
  assert.equal(g.commitValleyChoice(choice==='lamp'?'memory':'lamp'),false);
  g.closeDialogue(false);
  const point=VALLEY[choice];g.motion.relocate({x:point.tx*16+8,y:point.tz*16+8});
  if(choice==='lamp'){
    g.vitals.debugHealth(8,1);
    const items={...g.items};allowWrite(false);
    assert.equal(g.restAtValleyLamp(),false);assert.equal(g.player.hp,8);
    allowWrite(true);assert.ok(g.restAtValleyLamp());
    assert.equal(g.player.hp,g.player.maxHp);assert.equal(g.player.mp,g.player.maxMp);
    assert.equal(writes.at(-1).player.hp,g.player.maxHp);
    assert.ok(g.restAtValleyLamp());assert.deepEqual(g.items,items);
  }else{
    assert.equal(g.restAtValleyLamp(),false);assert.match(g.valleyStoryPrompt(),/观看渡口记忆/);
  }
  const oldHome={x:chosen.player.x,y:chosen.player.y};
  g.motion.relocate(g.valley.data.query.exit);assert.ok(g.exitValley());
  const home=writes.at(-1);assert.equal(home.region,undefined);
  assert.equal(home.quest.valleyChoice,choice);
  assert.deepEqual([g.player.x,g.player.y],[oldHome.x,oldHome.y]);
  assert.ok(g.enterValley());assert.equal(g.quest.valleyChoice,choice);
  g.applySave(normalizeSave(legacy));assert.equal(g.quest.valleyChoice,undefined);
  assert.equal(g.areas.id(),'world');
});
test('a valley choice is accepted only from v8, completed first-page, actual portal-used saves',t=>{
  const {g}=setup(t);const base=g.collectSave(0);
  const valid={...base,quest:{...base.quest,portalUsed:true,valleyChoice:'memory'}};
  assert.equal(normalizeSave(valid).quest.valleyChoice,'memory');
  for(const bad of [
    {...valid,version:7},
    {...valid,quest:{...valid.quest,portalUsed:false}},
    {...valid,quest:{...valid.quest,stage:ST.CLEAR}},
    {...valid,quest:{...valid.quest,valleyChoice:'unknown'}},
    {...valid,flags:{...valid.flags,epilogue:false}},
  ])assert.equal(normalizeSave(bad).quest.valleyChoice,undefined);
});

test('north bridge persists a local page mark before replacing actual terrain; failures preserve the visit and history',t=>{
  const {g,writes,allowWrite,runtime}=setup(t);
  const prior=g.collectSave(0);
  const old=normalizeSave({...prior,version:7,pages:['valley_bridge','learn_lamp'],items:{...prior.items,ink:0}});
  assert.equal(old.pages.includes('valley_bridge'),false);
  g.applySave(old);g.mode='play';assert.ok(g.enterValley());
  const visit=g.valley,oldGen=g.sceneGeneration(),p=visit.data.query.bridgeWest;
  assert.equal(visit.data.query.bridgeRestored,false);
  assert.ok(visit.data.query.circleBlocked(47*16+8,49*16+8,6));
  assert.ok(visit.data.query.reachable(p.x,p.y,visit.data.query.destination.x,visit.data.query.destination.y));
  g.motion.relocate(p);
  g.pages.advance(.1,g.player);g.pages.hurt();
  assert.equal(g.pages.canUndo(),true);
  const before=g.collectSave(0),num=writes.length;
  assert.match(g.valleyStoryPrompt(),/沿残线补绘北桥/);
  allowWrite(false);runtime.advance(1/60,()=>g.repairValleyBridge());
  assert.equal(g.valley,visit);assert.equal(g.pages.has('valley_bridge'),false);
  assert.equal(g.pages.canUndo(),true);assert.equal(writes.length,num);
  assert.deepEqual([g.player.x,g.player.y],[p.x,p.y]);
  assert.equal(g.sceneGeneration(),oldGen);assert.equal(g.activeCollision().isSolidAt(47*16+8,49*16+8),true);
  allowWrite(true);runtime.advance(1/60,()=>g.repairValleyBridge());
  assert.ok(g.pages.has('valley_bridge'));assert.equal(g.valley.data.query.bridgeRestored,true);
  assert.notEqual(g.valley.data,visit.data);assert.equal(g.valley.monsters,visit.monsters);
  assert.equal(g.valley.returnPos,visit.returnPos);assert.equal(g.sceneGeneration(),oldGen);
  assert.equal(g.pages.canUndo(),true);assert.equal(g.pages.has('learn_bridge'),false);
  assert.equal(g.activeCollision().isSolidAt(47*16+8,49*16+8),false);
  assert.deepEqual([g.player.x,g.player.y],[p.x,p.y]);assert.deepEqual(g.items,before.items);
  assert.equal(writes.length,num+1);assert.equal(writes.at(-1).pages.filter(mark=>mark==='valley_bridge').length,1);
  assert.equal(g.repairValleyBridge(),false);assert.equal(writes.length,num+1);
  assert.equal(g.areas.canRestoreValleyBridge(visit,g.valley.data),false);
  assert.equal(g.areas.restoreValleyBridge(visit,g.valley.data),false);
  const collision=g.activeCollision();
  const walker={x:p.x,y:p.y};
  for(let i=0;i<100;i++)collision.moveWithCollision(walker,2,0,6);
  assert.ok(walker.x>=g.valley.data.query.bridgeEast.x);
  g.motion.relocate({x:47*16+8,y:49*16+8});
  const onBridge=g.collectSave(0);
  g.applySave(normalizeSave(onBridge));
  assert.equal(g.valley.data.query.bridgeRestored,true);
  assert.deepEqual([g.player.x,g.player.y],[onBridge.region.x,onBridge.region.y]);
  const bad=normalizeSave({...onBridge,pages:onBridge.pages.filter(mark=>mark!=='valley_bridge')});
  g.applySave(bad);
  assert.equal(g.valley.data.query.bridgeRestored,false);
  assert.equal(g.valley.data.query.circleBlocked(g.player.x,g.player.y,6),false);
  assert.deepEqual([g.player.x,g.player.y],[g.valley.data.query.entry.x,g.valley.data.query.entry.y]);
  g.applySave(normalizeSave({...onBridge,version:7}));
  assert.equal(g.areas.id(),'world');
  g.applySave(normalizeSave(onBridge));
  g.motion.relocate(walker);
  const crossed=g.collectSave(0);
  g.applySave(normalizeSave(crossed));
  assert.equal(g.valley.data.query.bridgeRestored,true);
  assert.deepEqual([g.player.x,g.player.y],[crossed.region.x,crossed.region.y]);
  g.motion.relocate(g.valley.data.query.exit);assert.ok(g.exitValley());
  const home=writes.at(-1);assert.ok(home.pages.includes('valley_bridge'));
  assert.equal(home.region,undefined);assert.ok(g.enterValley());
  assert.equal(g.valley.data.query.bridgeRestored,true);
  g.applySave(old);assert.equal(g.pages.has('valley_bridge'),false);
});
test('bridge mark cannot be manufactured through legacy or non-epilogue save migration',t=>{
  const {g}=setup(t);
  const base=g.collectSave(0), valid={...base,quest:{...base.quest,portalUsed:true},pages:['valley_bridge','valley_guard_defeated','learn_bridge']};
  assert.ok(normalizeSave(valid).pages.includes('valley_bridge'));
  assert.ok(normalizeSave(valid).pages.includes('valley_guard_defeated'));
  for(const bad of [
    {...valid,version:7},
    {...valid,quest:{...valid.quest,portalUsed:false}},
    {...valid,quest:{...valid.quest,stage:ST.CLEAR}},
    {...valid,flags:{...valid.flags,epilogue:false}},
  ])assert.deepEqual(normalizeSave(bad).pages,['learn_bridge']);
});

test('valley guard telegraphs once, can be escaped to the safe southern route, and is not re-enrolled by a bridge revision',t=>{
  const {g}=setup(t);
  const old=normalizeSave({...g.collectSave(0),version:7,pages:[],items:{...g.items,ink:0}});
  g.applySave(old);g.mode='play';
  const homeCount=g.entities.monsterCount();
  assert.ok(g.enterValley());assert.equal(g.valley.monsters.length,1);
  const m=g.valley.monsters[0];
  assert.equal(g.entities.monsterCount(),homeCount+1);
  assert.equal(m.hp,42);assert.equal(m.dmg,7);assert.equal(m.elite,true);
  assert.ok(g.activeMonsters().includes(m));
  g.motion.relocate({x:m.x+7,y:m.y});
  g.motion.advanceProtection(10);
  g.updateValleyGuard(1);
  assert.ok(m.eliteWindup>0);
  const hp=g.player.hp;
  // Leave the patrol using a legal far-south point. A pending windup cannot
  // resolve against a player outside the leash and the guard has no global aggro.
  g.motion.relocate(g.valley.data.query.ridgeWest);
  g.updateValleyGuard(1);
  assert.equal(g.player.hp,hp);assert.equal(m.eliteWindup,0);
  for(let i=0;i<240;i++)g.updateValleyGuard(1/60);
  assert.ok(Math.hypot(m.x-m.homeX,m.y-m.homeY)<130);
  assert.ok(g.valley.data.query.reachable(g.player.x,g.player.y,g.valley.data.query.destination.x,g.valley.data.query.destination.y));
  g.motion.relocate(g.valley.data.query.bridgeWest);assert.ok(g.repairValleyBridge());
  assert.equal(g.valley.monsters[0],m);assert.equal(g.entities.monsterCount(),homeCount+1);
  g.motion.relocate(g.valley.data.query.destination);assert.ok(g.interactValleyStory());
  assert.ok(g.commitValleyChoice('memory'));g.closeDialogue(false);
  assert.equal(g.quest.valleyChoice,'memory');assert.equal(m.dead,false);
  g.motion.relocate(g.valley.data.query.exit);assert.ok(g.exitValley());
  assert.equal(g.entities.monsterTracked(m),false);
  assert.equal(g.entities.monsterCount(),homeCount);
  assert.ok(g.enterValley());assert.equal(g.valley.monsters.length,1);
  assert.notEqual(g.valley.monsters[0],m);
  assert.equal(g.quest.valleyChoice,'memory');
});

test('valley guard defeat is permanent and pays only one explicit local reward; no home combat statistics',t=>{
  const {g,writes,runtime}=setup(t);
  g.pages.restore([]);
  const before=g.collectSave(0),coin=g.items.coin,ink=g.items.ink;
  assert.ok(g.enterValley());
  const guard=g.valley.monsters[0],xp=g.player.exp,homeStats={...g.quest};
  // Real existing attack settlement, not writing monster hp.
  runtime.advance(1/60,()=>g.damageMonster(guard,100,'sword'));
  assert.ok(guard.dead);
  assert.ok(g.pages.has('valley_guard_defeated'));
  assert.deepEqual([g.items.coin,g.items.ink],[coin+5,ink+2]);
  assert.equal(g.player.exp,xp);
  assert.deepEqual(g.quest,homeStats);
  assert.equal(g.flags.firstKill,before.flags.firstKill);
  const saved=writes.at(-1);
  assert.ok(saved.pages.includes('valley_guard_defeated'));
  assert.deepEqual(saved.items,g.items);
  g.settleValleyGuard(guard);assert.deepEqual([g.items.coin,g.items.ink],[coin+5,ink+2]);
  g.applySave(normalizeSave(saved));
  assert.equal(g.valley.monsters.length,0);
  g.motion.relocate(g.valley.data.query.exit);assert.ok(g.exitValley());
  assert.ok(g.enterValley());assert.equal(g.valley.monsters.length,0);
  assert.deepEqual([g.items.coin,g.items.ink],[coin+5,ink+2]);
  g.applySave(normalizeSave(before));
  assert.equal(g.pages.has('valley_guard_defeated'),false);assert.ok(g.enterValley());
  assert.equal(g.valley.monsters.length,1);
});

test('valley death releases its guard and preserves previously saved bridge and choice',t=>{
  const {g,writes}=setup(t);g.pages.restore([]);
  assert.ok(g.enterValley());
  const m=g.valley.monsters[0];
  g.motion.relocate(g.valley.data.query.bridgeWest);assert.ok(g.repairValleyBridge());
  g.motion.relocate(g.valley.data.query.destination);assert.ok(g.interactValleyStory());assert.ok(g.commitValleyChoice('memory'));
  g.closeDialogue(false);g.motion.advanceProtection(10);
  g.vitals.debugHealth(1,0);
  g.damagePlayer(100,m);
  assert.equal(g.mode,'dead');
  g.updateDead(2.2);
  assert.equal(g.mode,'play');assert.equal(g.areas.id(),'world');assert.equal(g.entities.monsterTracked(m),false);
  assert.deepEqual([g.player.x,g.player.y],[80,100]);
  assert.equal(writes.at(-1).region,undefined);
  assert.ok(writes.at(-1).pages.includes('valley_bridge'));
  assert.equal(writes.at(-1).quest.valleyChoice,'memory');
  assert.ok(g.enterValley());assert.equal(g.valley.monsters.length,1);
  assert.equal(g.valley.data.query.bridgeRestored,true);
});

test('valley transitions and terrain handles expire with their visit, including a return to the same gate', t => {
  const { g, writes, runtime } = setup(t);
  const firstEnter = g.enterValley;
  assert.ok(firstEnter());
  const firstExit = g.exitValley, oldRepair = g.repairValleyBridge;
  const first = g.valley.data.surface;
  g.motion.relocate(g.valley.data.query.exit);
  assert.ok(firstExit());
  assert.deepEqual(first.visibleTerrainChunks(0, 0, 32, 32), []);
  assert.equal(firstEnter(), false);
  assert.equal(g.areas.id(), 'world');
  assert.ok(g.enterValley());
  const second = g.valley;
  const count = writes.length;
  g.motion.relocate(second.data.query.exit);
  assert.equal(firstExit(), false);
  assert.equal(g.valley, second);
  g.motion.relocate(second.data.query.bridgeWest);
  assert.equal(oldRepair(), false);
  assert.equal(writes.length, count);
  assert.equal(g.pages.has('valley_bridge'), false);
  runtime.advance(1 / 60, () => assert.ok(g.repairValleyBridge()));
  assert.equal(writes.length, count + 1);
  assert.equal(g.valley.data.query.bridgeRestored, true);
  assert.deepEqual(second.data.surface.visibleTerrainChunks(0, 0, 32, 32), []);
  const restored = g.valley.data.surface, exit = g.exitValley;
  g.dispose();
  assert.equal(exit(), false);
  assert.deepEqual(restored.visibleTerrainChunks(0, 0, 32, 32), []);
});

test('六处支线在桥梁两态可达，实杀不结算守卫或一章击杀，读档再战不重复发墨',async t=>{
  const {VALLEY_HUNTS}=await load('data');
  const {g,runtime,writes}=setup(t);
  assert.ok(g.enterValley());
  const guard=g.valley.monsters[0],quest=g.quest,ink=g.items.ink;
  const encounters=[];
  for(const repaired of [false,true]){
    if(repaired){
      g.motion.relocate(g.valley.data.query.bridgeWest);
      assert.ok(g.repairValleyBridge());
    }
    const q=g.valley.data.query;
    for(const {kind,tx,tz} of VALLEY_HUNTS){
      const x=16*tx+8,y=16*tz+8;
      assert.ok(q.reachable(q.entry.x,q.entry.y,x,y));
      if(repaired)continue;
      g.motion.relocate({x,y});
      g.updateValleyGuard(1/60);
      const m=g.valley.monsters.find(m=>m.kind===kind);
      assert.ok(m&&!m.dead,kind);
      assert.ok(Math.hypot(m.x-x,m.y-y)>48);
      assert.ok(!q.circleBlocked(m.x,m.y,6));
      runtime.advance(1/60,()=>g.damageMonster(m,99,'sword'));
      assert.ok(m.dead);
      assert.ok(g.pages.has('seen_'+kind));
      assert.ok(!g.pages.has('valley_guard_defeated'));
      assert.ok(!guard.dead);
      encounters.push(m);
    }
  }
  assert.equal(g.valley.monsters.length,7);
  assert.equal(g.items.ink,ink+10);
  assert.equal(g.quest.totalKills,quest.totalKills);
  const saved=writes.at(-1);
  g.applySave(normalizeSave(saved));g.mode='play';
  for(const m of encounters)assert.ok(!g.entities.monsterTracked(m));
  const {kind,tx,tz}=VALLEY_HUNTS[0];
  g.motion.relocate({x:16*tx+28,y:16*tz+8});g.updateValleyGuard(1/60);
  const m=g.valley.monsters.find(m=>m.kind===kind);
  runtime.advance(1/60,()=>g.damageMonster(m,99,'sword'));
  assert.equal(g.items.ink,ink+10);
  assert.ok(!g.pages.has('valley_guard_defeated'));
});

test('河谷水蛭免伤不吸血，实扣后仅回复四点，受击时序不受地牢计时器影响',t=>{
  const {g}=setup(t);
  assert.ok(g.enterValley());
  const x=37*16+8,y=26*16+8;
  g.motion.relocate({x:x+120,y});g.updateValleyGuard(1/60);
  const m=g.valley.monsters.find(m=>m.kind==='chroma_leech');
  g.entities.damageMonster(m,8);
  g.motion.advanceProtection(10);
  g.motion.relocate({x:m.x+20,y:m.y});
  g.updateValleyGuard(1/60);
  const hp=g.player.hp;
  for(let i=0;i<50;i++)g.updateValleyGuard(1/60);
  assert.equal(g.player.hp,hp);
  g.updateValleyGuard(1/60);
  assert.equal(g.player.hp,hp-8);
  assert.equal(m.hp,m.maxHp-4);
  g.motion.relocate({x:m.x+20,y:m.y});
  g.motion.advanceProtection(10);
  g.motion.barrier(3);
  for(let i=0;i<152;i++)g.updateValleyGuard(1/60);
  assert.equal(g.player.hp,hp-8);
  assert.equal(m.hp,m.maxHp-4);
});
