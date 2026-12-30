import assert from 'node:assert/strict';
import { test } from 'node:test';
import {setup,VALLEY,normalizeSave,load} from './valley-fixture.mjs';
const {ATELIER_ART_SOURCES}=await load('world');
const {KNIGHT_MARK}=await load('data');
function setupRoom(t){
  const fixture=setup(t);
  const {g}=fixture;
  g.assets.atelier=Object.fromEntries(Object.keys(ATELIER_ART_SOURCES).map(k=>[k,{}]));
  const surfaces=new Set();
  g.scratchCanvas=(width,height)=>{
    const canvas={width,height,getContext:()=>new Proxy({canvas},{get:(o,k)=>o[k]??(()=>{})})};
    surfaces.add(canvas);
    return {get:()=>canvas.getContext(),dispose:()=>surfaces.delete(canvas)};
  };
  return {...fixture,surfaces};
}
for(const choice of ['lamp','memory'])test(choice+' · studio transitions commit at a stable step, survive reload, dispose on exit',t=>{
  const {g,allowWrite,writes,runtime,surfaces}=setupRoom(t);
  assert.ok(g.enterValley());
  g.motion.relocate(VALLEY.studio);
  g.quests.restore({...g.quest,valleyChoice:choice},'idle');
  assert.equal(g.crossStudio(),false);
  g.pages.defeatKnight();
  const visit=g.valley;
  allowWrite(false);
  assert.equal(g.crossStudio(),false);
  assert.equal(g.valley,visit);
  assert.equal(surfaces.size,0);
  allowWrite(true);
  const prev=g.crossStudio;
  runtime.advance(1/60,()=>g.interactValleyStory());
  assert.equal(g.valley.studio?.room.key,'foyer');
  const count=surfaces.size;
  assert.ok(count>0);
  assert.equal(prev(),false);
  assert.equal(g.valley.monsters.length,0);
  assert.ok(!g.valleyExitPrompt());
  g.motion.relocate({x:144,y:88});
  assert.ok(g.crossStudio());
  assert.equal(g.valley.studio.room.key,'gallery');
  const n=surfaces.size;
  const save=normalizeSave(writes.at(-1));
  assert.equal(save.region.studio,'gallery');
  g.applySave(save);
  assert.equal(g.valley.studio.room.key,'gallery');
  assert.equal(surfaces.size,n);
  assert.equal(g.player.x,112);
  assert.equal(g.player.y,208);
  g.motion.relocate({x:112,y:232});
  assert.ok(g.crossStudio());
  assert.equal(surfaces.size,count);
  g.motion.relocate({x:144,y:215});
  assert.ok(g.crossStudio());
  assert.equal(surfaces.size,0);
  assert.equal(g.quest.valleyChoice,choice);
  assert.equal(g.player.x,VALLEY.studio.x);
  assert.equal(g.player.y,VALLEY.studio.y);
  assert.equal(g.valley.monsters.length,1);
  assert.ok(g.pages.has(KNIGHT_MARK));
  const invalid=normalizeSave({...save,pages:[]});
  assert.equal(invalid.region.studio,undefined);
  assert.equal(invalid.region.x,VALLEY.entry.tx*16+8);
  g.assets.atelier={};
  g.applySave(save);
  assert.equal(g.valley.studio,undefined);
  assert.equal(g.player.x,VALLEY.studio.x);
});

const {fieldZones,STUDIO,VALLEY_GUARD_MARK,VALLEY_BRIDGE_MARK}=await load('data');
function trialLabels(g){
  const labels=[];
  const ctx=new Proxy({
    canvas:{width:844,height:390},
    fillText(text){if(/^◆ (挑战|再战)$/.test(text))labels.push(text)},
    createRadialGradient:()=>({addColorStop(){}}),
    createLinearGradient:()=>({addColorStop(){}}),
    measureText:()=>({width:20}),
  },{get:(target,key)=>target[key]??(()=>{})});
  g.renderOverlay(ctx);
  return labels;
}

test('only uncleared rooms have a distant challenge marker, even after restoring a cleared visit',t=>{
  const {g,runtime,writes}=setupRoom(t);
  g.assets.portraitsHd={};
  const move=(x,y)=>g.motion.relocate({x,y});
  assert.ok(g.enterValley());
  g.quests.restore({...g.quest,valleyChoice:'lamp'},'idle');
  g.pages.defeatKnight();
  g.motion.relocate(VALLEY.studio);assert.ok(g.crossStudio());
  for(const [key,doorX,doorY,x,y] of [
    ['gallery',144,88,144,120],['deep',327,104,240,190],['finale',423,144,240,190],
  ]){
    move(doorX,doorY);assert.ok(g.crossStudio());
    assert.equal(g.valley.studio.room.key,key);
    move(x+24,y);
    assert.deepEqual(trialLabels(g),['◆ 挑战']);
    assert.equal(g.valleyStoryPrompt(),null);
    move(x,y);
    assert.deepEqual(trialLabels(g),[]);
    assert.match(g.valleyStoryPrompt(),/开战/);
    assert.ok(g.interactValleyStory());
    const boss=g.valley.monsters.find(m=>m.fieldBoss===STUDIO[key].boss);
    runtime.advance(1/60,()=>g.damageMonster(boss,999,'sword'));
    assert.ok(g.pages.has(STUDIO[key].mark));
    move(x+24,y);
    const cleared=trialLabels(g);
    assert.deepEqual(cleared,[]);
    g.applySave(normalizeSave(writes.at(-1)));
    assert.equal(g.valley.monsters.length,0);
    move(x+24,y);
    assert.deepEqual(trialLabels(g),cleared,key);
    assert.equal(g.valleyStoryPrompt(),null);
    move(x+23.5,y);
    assert.deepEqual(trialLabels(g),[]);
    assert.match(g.valleyStoryPrompt(),/再战/);
    assert.equal(g.valley.monsters.length,0);
    assert.ok(g.interactValleyStory());
    const rematch=g.valley.monsters.find(m=>m.fieldBoss===STUDIO[key].boss);
    assert.ok(rematch&&!rematch.dead);
    runtime.advance(1/60,()=>g.damageMonster(rematch,999,'sword'));
  }
});

test('gallery guidance distinguishes an open door and a live rematch after reload', t=>{
  const {g,runtime,writes}=setupRoom(t);
  const hint=()=>g.questView().lines[0];
  const move=(x,y)=>g.motion.relocate({x,y});
  assert.ok(g.enterValley());
  g.quests.restore({...g.quest,valleyChoice:'lamp'},'idle');
  g.pages.defeatKnight();
  g.motion.relocate(VALLEY.studio);assert.ok(g.crossStudio());
  assert.match(hint(),/北门.*展廊/);
  move(144,88);assert.ok(g.crossStudio());
  const challenge=expected=>{
    move(168,120);
    assert.equal(g.valleyStoryPrompt(),null);
    assert.equal(g.interactValleyStory(),false);
    move(144,120);
    assert.match(g.valleyStoryPrompt(),expected);
    assert.equal(g.valley.monsters.length,0);
    assert.ok(g.interactValleyStory());
    assert.equal(g.valleyStoryPrompt(),null);
    assert.equal(hint(),STUDIO.gallery.hint);
    const body=g.valley.monsters.find(m=>m.fieldBoss==='faceless_puppet');
    g.motion.advanceProtection(10);
    for(let i=0;i<67;i++)runtime.advance(1/60,()=>g.updateValleyGuard(1/60));
    const paper=g.valley.monsters.find(m=>m.echo);
    assert.ok(paper && !paper.dead);
    runtime.advance(1/60,()=>g.damageMonster(body,999,'sword'));
    assert.ok(paper.dead);
    assert.equal(g.sceneSnapshot().paperExit?.clip,'false_dissolve');
    assert.equal(g.valleyStoryPrompt(),null);
    assert.match(hint(),/东门.*深厅/);
    assert.doesNotMatch(hint(),/击破/);
  };
  challenge(/开战/);
  g.applySave(normalizeSave(writes.at(-1)));
  assert.equal(g.sceneSnapshot().paperExit,undefined);
  assert.equal(g.valley.monsters.length,0);
  assert.doesNotMatch(hint(),/击破/);
  challenge(/再战/);
});

test('three fights lock warnings, echo cannot unlock door, endings persist only on successful write',t=>{
  const {g,runtime,allowWrite,writes,surfaces}=setupRoom(t);
  const step=(n=1)=>{for(let i=0;i<n;i++)runtime.advance(1/60,()=>g.updateValleyGuard(1/60))};
  const move=(x,y)=>g.motion.relocate({x,y});
  const kill=m=>runtime.advance(1/60,()=>g.damageMonster(m,999,'sword'));
  assert.ok(g.enterValley());
  g.quests.restore({...g.quest,valleyChoice:'memory'},'idle');
  g.pages.defeatKnight();
  g.motion.relocate(VALLEY.studio);assert.ok(g.crossStudio());
  move(144,88);assert.ok(g.crossStudio());
  move(327,104);assert.equal(g.crossStudio(),false);
  move(144,120);assert.ok(g.challengeStudio());
  assert.equal(g.challengeStudio(),false);
  g.motion.advanceProtection(10);step();
  const m=g.valley.monsters[0];
  assert.ok(m.castT>0);
  move(144,144);step(65);
  assert.equal(g.valley.monsters.length,1);
  step();
  const echo=g.valley.monsters[1];
  assert.equal(echo.name,'纸影');
  assert.deepEqual([echo.echo,echo.fieldBoss,echo.x,echo.y,echo.hp,echo.dmg,echo.speed],
    [true, undefined, 180,120,1,0,0]);
  assert.equal(g.sceneSnapshot().paperExit,undefined);
  const hp=m.hp, hero=g.player.hp;
  kill(echo);assert.ok(echo.dead);
  const first=g.sceneSnapshot();
  assert.ok(!first.actors.some(a=>a.echo));
  assert.ok(Object.isFrozen(first.paperExit));
  assert.deepEqual(first.paperExit,{x:echo.x,y:echo.y,dir:echo.dir,clip:'false_dissolve',frame:0,alpha:.48});
  assert.deepEqual([m.hp,g.player.hp],[hp,hero]);
  assert.equal(g.damageMonster(echo,10,'sword'),null);
  const paper=g.valley.studio.paper;
  const mid=paper.read(first.time+8/28);
  assert.ok(mid.alpha>0 && mid.alpha<.48);
  assert.equal(mid.frame,8);
  assert.equal(paper.read(first.time+16/28).frame,16);
  assert.equal(paper.read(first.time+17/28),undefined);
  assert.deepEqual(first.paperExit,g.sceneSnapshot().paperExit);
  assert.equal(g.collectSave(0).region.paperExit,undefined);
  step(150);
  assert.equal(g.valley.monsters.length,2);
  assert.ok(echo.dead);
  assert.ok(!g.pages.has(STUDIO.gallery.mark));
  assert.equal(g.questView().lines[0],STUDIO.gallery.hint);
  kill(m);
  assert.ok(g.pages.has(STUDIO.gallery.mark));
  move(327,104);assert.ok(g.crossStudio());
  assert.equal(g.valley.studio.room.key,'deep');
  assert.equal(g.sceneSnapshot().paperExit,undefined);
  move(240,190);assert.ok(g.challengeStudio());
  const beast=g.valley.monsters[0];
  g.motion.advanceProtection(10);step();
  assert.equal(fieldZones(beast.fieldBoss,beast)[0].outer,60);
  g.damageMonster(beast,120,'sword');
  assert.equal(fieldZones(beast.fieldBoss,beast)[0].outer,60);
  step(180);
  assert.equal(fieldZones(beast.fieldBoss,beast)[0].outer,84);
  g.executeRewrite();
  assert.ok(beast.stunT>0);
  assert.equal(beast.castT,0);
  kill(beast);
  assert.equal(g.questView().lines[0],'东门通往终厅');
  move(423,144);assert.ok(g.crossStudio());
  move(240,190);assert.ok(g.challengeStudio());
  const self=g.valley.monsters[0];
  assert.match(self.name,/剑/);
  kill(self);assert.ok(g.pages.has('studio_self'));
  const before=normalizeSave(writes.at(-1));
  assert.equal(before.region.studio,'finale');
  g.applySave(before);
  assert.equal(g.valley.monsters.length,0);
  assert.match(g.questView().lines[0],/北侧画布/);
  move(240,104);
  assert.equal(g.chooseEnding('studio_beyond'),false);
  g.pages.restore([...before.pages,VALLEY_GUARD_MARK,VALLEY_BRIDGE_MARK]);
  allowWrite(false);assert.equal(g.chooseEnding('studio_beyond'),false);
  assert.ok(!g.pages.has('studio_beyond'));
  assert.match(g.questView().lines[0],/北侧画布/);
  allowWrite(true);assert.ok(g.chooseEnding('studio_beyond'));
  const after=normalizeSave(writes.at(-1));
  assert.ok(after.pages.includes('studio_beyond'));
  g.applySave(after);
  assert.match(g.questView().progress,/画布之外/);
  assert.match(g.questView().lines[0],/南门.*深厅/);
  move(240,190);
  assert.match(g.valleyStoryPrompt(),/再战/);
  assert.equal(g.valley.monsters.length,0);
  move(240,104);
  assert.match(g.valleyStoryPrompt(),/回看结局/);
  move(176,104);assert.equal(g.chooseEnding('studio_home'),false);
  assert.equal(g.quest.valleyChoice,'memory');
  assert.ok(g.discardValley());
  assert.equal(surfaces.size,0);
});

for(const room of ['knight','gallery'])test(room+' · 死亡不发首胜，清场复活后原路线再次开战',t=>{
  const {g,writes,surfaces}=setupRoom(t);
  g.quests.restore({...g.quest,valleyChoice:'lamp'},'idle');
  if(room==='gallery')g.pages.defeatKnight();
  function start(){
    assert.ok(g.enterValley());
    if(room==='gallery'){
      g.motion.relocate(VALLEY.studio);assert.ok(g.crossStudio());
      g.motion.relocate({x:144,y:88});assert.ok(g.crossStudio());
      g.motion.relocate({x:144,y:120});assert.ok(g.challengeStudio());
    }else{
      g.motion.relocate({x:VALLEY.knightBanner.tx*16+8,y:VALLEY.knightBanner.tz*16+8});
      assert.ok(g.challengeKnight());
    }
    return g.valley.monsters.find(m=>m.fieldBoss);
  }
  const enemy=start(),kit=g.equipment.kit;
  g.motion.advanceProtection(10);
  g.vitals.debugHealth(1,0);
  g.damagePlayer(100,enemy);
  assert.equal(g.mode,'dead');
  g.updateDead(2.2);
  assert.equal(g.areas.id(),'world');assert.equal(g.entities.monsterTracked(enemy),false);
  assert.equal(surfaces.size,0);
  const after=normalizeSave(writes.at(-1));
  assert.equal(after.region,undefined);assert.equal(after.quest.valleyChoice,'lamp');
  assert.equal(after.pages.includes(KNIGHT_MARK),room==='gallery');
  assert.ok(!after.pages.includes(STUDIO.gallery.mark));
  assert.deepEqual(g.equipment.kit,kit);
  const retry=start();
  assert.equal(retry.hp,retry.maxHp);assert.equal(retry.dead,false);
});
