import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { createSession } = await load('application');
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile: false })).module;
const { drawAnchorPanel, ANCHOR_UI } = await load('ui');
const { ST } = await load('story');
const { STRONGHOLDS, TIDE_WAVE_COUNT, YIELD_AMOUNT, STABILITY_MAX } = await load('data');

function setup(t) {
  const runtime=createSession(32,1024*1024);
  const world={ playerSpawn:{x:80,y:100}, portal:{x:80,y:100}, miniCanvas:{},
    npcSpawns:[],monsterSpawns:[],objectInteractables:[],
    tileKindAt:()=> 'grass', circleBlocked:()=>false, navigation:{ start(){},dispose(){} } };
  const game=Game({}, {}, {}, {...runtime, region:{create:()=>world}});
  t.after(()=>{game.dispose();runtime.dispose()});
  const saves=[];game.slots={writeSlot(slot,data){saves.push(data);return true}};
  game.mode='play';game.activeSlot=0;game.quests.restore({...game.quest,stage:ST.ANCHORS});
  game.inventory.grant({coin:60,ink:20,gel:3,ear:2});
  for(const d of STRONGHOLDS){game.occupation.capture(d.id,0);game.occupation.tide(d.id,d.id==='ruins'?0:10)}
  game.occupation.adjust('ruins',-1);game.occupation.adjust('ruins',-1);
  return {game,saves};
}
test('teleport destination reports actual low stability and live tide, keeps free order, excludes lost anchors',t=>{
  const {game:g}=setup(t);
  g.startTide(); assert.equal(g.tide.strongholdId,'ruins');
  g.openAnchor('gate');g.anchorRowAction('gate',3);
  const view=g.anchorView();
  assert.deepEqual(view.rows.map(r=>r.label),['晨星镇广场','墨锚·森林营地','墨锚·月影池塘岸','墨锚·西北遗迹']);
  assert.deepEqual(view.rows.map(r=>r.cost),['免费','免费','免费','免费']);
  assert.equal(view.rows[3].detail,'稳定 1/3 · 夜潮 60 秒 · 超时失守');
  assert.equal(view.rows[3].alert,true);
  g.nightTide.damage('ruins');
  assert.equal(g.anchorView().rows[3].detail,'稳定 1/3 · 夜潮 60 秒 · 已扣不再扣');
  assert.equal(view.rows[1].detail,'稳定 3/3');
  assert.equal(view.rows[1].alert,false);
  assert.equal(view.rows[0].detail,'');
  g.occupation.lose('camp');
  assert.ok(!g.anchorView().rows.some(r=>r.label.includes('森林营地')));
  const target=g.teleportTargets('gate').find(r=>r.strongholdId==='ruins');
  const coin=g.items.coin, ink=g.items.ink;
  g.doTeleport(target);
  assert.deepEqual([g.player.x,g.player.y],[target.x,target.y]);
  assert.deepEqual([g.items.coin,g.items.ink],[coin,ink]);
});
test('budget and investment projection matches real fortification, future waves and one purchase only',t=>{
  const {game:g,saves}=setup(t);
  g.openAnchor('ruins');
  const initial=g.anchorView();
  assert.match(initial.decision[0],/金币 60 · 墨 20 · 凝胶 3 · 哥布林耳 2/);
  assert.match(initial.decision[1],/满稳 5\/5 · 以后夜潮 3→2/);
  assert.equal(initial.rows[1].label,'金币修补 1/3→2/3');
  assert.equal(initial.rows[4].label,'素材修补 1/3→2/3');
  const coin=g.items.coin, ink=g.items.ink;
  g.anchorPrimary('ruins');
  assert.deepEqual([g.items.coin,g.items.ink],[coin-20,ink-4]);
  assert.equal(g.strongholds.ruins.anchorLevel,2);
  assert.equal(g.strongholds.ruins.stability,STABILITY_MAX[2]);
  const after=g.anchorView();
  assert.match(after.decision[0],/金币 40 · 墨 16/);
  assert.match(after.decision[1],new RegExp(`夜潮 ${TIDE_WAVE_COUNT[2]} 只.*产墨 ${YIELD_AMOUNT[2].ink} 金币 ${YIELD_AMOUNT[2].coin}`));
  assert.equal(after.rows[0].disabled,true); assert.equal(after.rows[1].disabled,true); assert.equal(after.rows[4].disabled,true);
  assert.match(after.rows[1].label,/稳定度已满/); assert.match(after.rows[4].label,/稳定度已满/);
  const n=saves.length;g.anchorPrimary('ruins');g.repairStronghold('ruins',true);
  assert.deepEqual([g.items.coin,g.items.ink],[coin-20,ink-4]);assert.equal(saves.length,n);
  assert.equal(g.items.gel,3);assert.equal(g.items.ear,2);
  g.startTide();assert.equal(g.tide.strongholdId,'ruins');assert.equal(g.tide.waveTotal,TIDE_WAVE_COUNT[2]);
});
test('actual canvas projection renders status for free destinations and affordability without new input rows',t=>{
  const {game:g}=setup(t);
  const painted=[];
  const ctx={globalAlpha:1,fillRect(){},strokeRect(){},drawImage(){},strokeText(){},measureText:text=>({width:[...text].length*6}),
    fillText(text,x,y){painted.push({text,x,y})}};
  g.openAnchor('ruins');
  drawAnchorPanel(ctx,{panel:{}},g.anchorView(),0);
  assert.ok(painted.some(r=>r.text.includes('金币 60')));
  assert.ok(painted.some(r=>r.text.includes('满稳 5/5')));
  painted.length=0;
  g.startTide();g.openAnchor('gate');g.anchorRowAction('gate',3);
  const projected=g.anchorView();
  drawAnchorPanel(ctx,{panel:{}},projected,0);
  assert.ok(painted.some(r=>r.text==='稳定 1/3 · 夜潮 60 秒 · 超时失守 · 免费'));
  assert.equal(projected.rows.length,4);
  assert.equal(projected.rows.at(-1).key,'4');
  assert.ok(ANCHOR_UI.rowY0+5*ANCHOR_UI.rowStep+ANCHOR_UI.rowH <= ANCHOR_UI.py+ANCHOR_UI.ph-24);
});
