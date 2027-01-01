const { createAccount } = (await runnerImport(resolve('src/economy/index.ts'), { configFile: false })).module;
import { load as loadUiDomain } from './load.mjs';
const { createMenuFocus } = await loadUiDomain('ui');
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const application = async (path) =>
  (await runnerImport(resolve('src/application', path + '.ts'), { configFile: false })).module;
const { createMenus } = await application('sessions/menus');
const { createStoryTransitions } = await application('sessions/storyTransitions');
const { createSettlements } = await application('settlements/settle');
const { createConversation } = await load('dialogue');
const { createEquipment } = await load('equipment');
const { ST } = await load('story');

const { createCamera } = await load('graphics');
function menus() {
  const inventory = createAccount();
  const gear = createEquipment();
  const { commit } = createSettlements();
  const sounds = [];
  const protection = [];
  let click = null;
  let keys = [];
  const focus = createMenuFocus();
  const g = {
    inventory, gear, sounds, protection, camera: createCamera(), areas:{id:()=> 'world'},
    get items() { return inventory.read(); },
    get ownedWeapons() { return gear.read().ownedWeapons; },
    get levels() { return gear.read().levels; },
    conversation: createConversation(),
    quest: { stage: ST.CLEAR }, side: 'idle',
    mode: 'play', focus,
    get pauseSel() { return focus.read('pause'); },
    get forgeSel() { return focus.read('forge'); },
    get titleSel() { return focus.read('title'); }, pauseConfirm: null,
    sceneGeneration: () => 1, deferUntilStable: () => false,
    saves: 0, commits: 0, canSave: true,
    saveNow() { g.saves++; return g.canSave; },
    motion: { stop() {}, protect: (t) => protection.push(t) },
    audio: { play: (sound) => sounds.push(sound), setMusic() {} },
    particles: { advance() {} }, arcFx: [],
    input: { takeClick() { const point = click; click = null; return point; } },
    pressed: (key) => keys.includes(key),
    step(update, keyList = [], point = null) {
      keys = keyList;
      click = point;
      update(1);
      keys = [];
    },
  };
  Object.assign(g, createStoryTransitions(g), createMenus(g, (changes) => {
    g.commits++;
    return commit(changes);
  }), { clampPlayerToSpawn() {} });
  return g;
}

test('取消、替换和再次关闭对话不会结算旧动作或关闭后续商店', () => {
  const g = menus();
  const line = [{ speaker: '米拉', text: '你好' }];
  const stale = () => assert.fail('旧对话回调被执行');
  for (let i = 1; i <= 2; i++) {
    g.openDialogue(line, stale);
    g.cutsceneFlash = true;
    g.closeDialogue(false);
    assert.deepEqual([g.mode, g.cutsceneFlash, g.conversation.read()], ['play', false, null]);
    g.openDialogue(line, stale);
    g.openDialogue(line, () => {
      assert.equal(g.conversation.read(), null);
      assert.equal(g.mode, 'play');
      g.transact({ kind: 'potion' });
      g.openShop('mira');
    });
    g.inventory.grant({ coin: 10 });
    g.step(g.updateDialogue, ['e']);
    g.closeDialogue(true);
    g.step(g.updateDialogue, ['e']);
    assert.deepEqual([g.mode, g.shopNpc, g.items.potion, g.commits, g.saves], ['shop', 'mira', i, i, i]);
    g.step(g.updateShop, ['escape']);
  }
  assert.deepEqual(g.protection, [2, 2, 2, 2]);
});

test('商店余额不足、关闭与购买互斥，重开只结算本次输入', () => {
  const g = menus();
  g.openShop('mira');
  g.step(g.updateShop, ['1']);
  assert.ok(g.shopMsg);
  assert.deepEqual([g.commits, g.saves], [0, 0]);
  g.inventory.grant({ coin: 30 });
  for (let i = 1; i <= 2; i++) {
    g.step(g.updateShop, ['e', '1'], { x: 84, y: 88 });
    assert.deepEqual([g.mode, g.shopNpc, g.shopMsg], ['play', '', '']);
    g.step(g.updateShop, ['1']);
    g.openShop('lily');
    g.updateShop();
    assert.equal(g.shopMsg, '');
    g.step(g.updateShop, ['1'], { x: 84, y: 88 });
    g.updateShop();
    assert.deepEqual([g.commits, g.saves, g.items.potion, g.items.coin], [i, i, i, 30 - i * 10]);
  }
  assert.equal(g.sounds.filter((id) => id === 'trade').length, 2);
});

test('锻造切换、取消、重开不会重复扣料，支线仍定位到原配方', () => {
  const g = menus();
  g.inventory.grant({ herb: 3, gel: 3 });
  for (let i = 1; i <= 2; i++) {
    g.openForge();
    g.step(g.updateForge, ['enter'], { x: 34, y: 72 });
    assert.equal(g.forgeSel, 1);
    g.step(g.updateForge, ['escape', 'enter']);
    assert.deepEqual([g.mode, g.forgeSel, g.commits], ['play', 0, i - 1]);
    g.step(g.updateForge, ['enter']);
    g.openForge();
    g.step(g.updateForge, ['enter']);
    assert.ok(g.forgeMsg);
    g.step(g.updateForge, ['escape']);
    assert.deepEqual([g.mode, g.forgeMsg, g.commits, g.saves], ['play', '', i, i]);
    assert.deepEqual([g.items.herb, g.items.gel, g.items.potion], [3 - i, 3 - i, i]);
  }
  g.side = 'forge';
  g.openForge();
  assert.equal(g.forgeSel, 5);
});

test('暂停确认可逐层取消，恢复后不响应旧输入，保存失败保留确认框', () => {
  const g = menus();
  for (let i = 0; i < 2; i++) {
    g.mode = 'pause';
    g.step(g.updatePause, [], { x: 130, y: 175 });
    assert.equal(g.pauseConfirm, 0);
    g.step(g.updatePause, ['arrowright']);
    assert.equal(g.pauseConfirm, 1);
    g.step(g.updatePause, ['escape'], { x: 119, y: 156 });
    assert.deepEqual([g.mode, g.pauseConfirm], ['pause', null]);
    g.step(g.updatePause, ['escape']);
    g.step(g.updatePause, [], { x: 130, y: 175 });
    assert.deepEqual([g.mode, g.pauseSel, g.pauseConfirm, g.saves], ['play', 0, null, 0]);
  }
  g.mode = 'pause';
  g.step(g.updatePause, [], { x: 130, y: 175 });
  g.step(g.updatePause, ['arrowright']);
  g.canSave = false;
  g.step(g.updatePause, ['space']);
  assert.deepEqual([g.mode, g.pauseConfirm, g.saves], ['pause', 1, 1]);
  g.canSave = true;
  g.step(g.updatePause, ['space']);
  g.step(g.updatePause, ['space']);
  assert.deepEqual([g.mode, g.pauseSel, g.pauseConfirm, g.saves], ['title', 0, null, 2]);
});

test('暂停中短提示到期，通知和飘字仅在恢复后继续计时', () => {
  const g = menus();
  Object.assign(g, {
    mode: 'pause', panelMsg: '提示', panelMsgT: 0.5, reviveFxT: 0.5,
    toasts: [{ t: 1 }], floaters: [{ y: 20, life: 1 }],
  });
  g.setThought('思考', 0.5);
  g.updateEffectsInMenus(1);
  assert.deepEqual([g.panelMsg, g.thought, g.reviveFxT], [null, null, 0.5]);
  assert.deepEqual([g.toasts[0].t, g.floaters[0].life, g.floaters[0].y], [1, 1, 20]);
  g.step(g.updatePause, ['escape']);
  g.updateEffectsInMenus(0.5);
  assert.equal(g.reviveFxT, 0);
  assert.deepEqual([g.toasts[0].t, g.floaters[0].life, g.floaters[0].y], [0.5, 0.5, 14]);
  g.updateEffectsInMenus(0.5);
  assert.deepEqual([g.toasts, g.floaters], [[], []]);
});

test('暂停和二级帮助只推进界面时钟，恢复不追赶暂停时间', async () => {
  const { createControls } = await application('sessions/controls');
  const g = {
    areas:{id:()=> 'world'}, mode: 'pause', time: 1, uiTime: 1, simTick: 0, playTime: 0, saveTimer: 9,
    input: { isDown: () => false, wasPressed: () => false, takeClick: () => null, endFrame() {} },
    audio: { updateMusic() {} }, updateEffectsInMenus() {}, updatePause() {}, updatePlay() {},
  };
  Object.assign(g, createControls(g));
  g.update(1);
  g.mode = 'help';
  g.update(1);
  assert.deepEqual([g.time, g.uiTime], [1, 3]);
  g.mode = 'play';
  g.update(0.125);
  assert.deepEqual([g.time, g.uiTime], [1.125, 3.125]);
});

test('序章按实际画面切换工厂配乐，不使用底层地图位置',async()=>{
  const {createControls}=await application('sessions/controls');
  const scenes=[];
  const g={
    mode:'prologue',prologue:{arrival:null},areas:{id:()=>'world'},
    time:0,uiTime:0,simTick:0,saveTimer:9,
    audio:{updateMusic:scene=>scenes.push(scene)},updatePrologue(){},
    input:{endFrame(){}},updateEffectsInMenus(){},
  };
  const controls=createControls(g);
  controls.update(1/60);
  const {creditStart}=await application('../scenes/index');
  for(const checkpoint of ['street','meet','inn','sign']){
    g.prologue.arrival={state:{creditFrame:creditStart(checkpoint)}};
    controls.update(1/60);
  }
  assert.deepEqual(scenes,['indoor','town','town','indoor','guild']);
});
