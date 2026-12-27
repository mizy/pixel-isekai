import { load as loadUiDomain } from './load.mjs';
const { createMenuFocus } = await loadUiDomain('ui');
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const scenes = await load('scenes');
const { W, H } = await load('data');
const { TITLE_UI: T, SLOTS_UI: S, ENDING_UI: E } = await load('ui');
const { decideEnding } = await load('story');
const { createTitleMenu } = (
  await runnerImport(resolve('src/application/sessions/titleMenu.ts'), { configFile: false })
).module;
const forbidden = () => assert.fail('此路径不应触发查询或绘制');

function menu(times = [null, null, null]) {
  const calls = [];
  let keys = [];
  let click = null;
  const focus = createMenuFocus();
  const state = {
    mode: 'title', focus,
    get titleSel() { return focus.read('title'); },
    get slotSel() { return focus.read('slots'); },
    input: { takeClick() { const point = click; click = null; return point; } },
    pressed: (key) => keys.includes(key),
    audio: { unlock: () => calls.push('unlock'), play: (sound) => calls.push(sound) },
    loadSlot: (slot) => calls.push(['load', slot]),
    startNewGame: (slot) => calls.push(['start', slot]),
    exportSlot: (slot) => calls.push(['export', slot]),
    triggerImport: (slot) => calls.push(['import', slot]),
  };
  Object.assign(state, createTitleMenu(state), {
    buildTitleMenu: () => scenes.titleMenu(state.titleSel, times, (slot) => String(slot)),
    slotOccupied: (slot) => times[slot] !== null,
  });
  function frame(pressed = [], point = null) {
    keys = pressed;
    click = point;
    if (state.mode === 'title') state.updateTitle();
    else state.updateSlots();
    assert.equal(click, null);
  }
  return { state, frame, calls };
}

test('标题只查询最新槽位，同时间保留首槽，键盘确认与触摸均可进入', () => {
  const empty = scenes.titleMenu(2, [null, null, null], forbidden);
  assert.equal(empty.view.sel, 1);
  assert.equal(empty.latest, null);
  const game = menu([8, 8, 5]);
  game.frame(['enter']);
  assert.deepEqual(game.calls, ['unlock', 'menu', ['load', 0]]);
  game.frame([], { x: T.x, y: T.y + T.h + 1 });
  assert.equal(game.calls.length, 3);
  game.frame(['arrowup', 'space'], { x: T.x + T.w, y: T.y + T.h + T.gap });
  assert.equal(game.state.slotMode, 'new');
  assert.equal(game.state.mode, 'slots');
  assert.deepEqual(game.calls.slice(3), ['menu', 'unlock', 'menu', 'menu']);
});

test('两行与三行标题只响应可见行，存档卡片、按钮与行间空隙互不抢占', () => {
  for (const saved of [false, true]) {
    const menu = scenes.titleMenu(0, [null, saved ? 8 : null, null], () => '存档');
    const count = menu.view.items.length;
    const hit = (y) => scenes.titleNavigation(menu, scenes.titleKeys(() => false), { x: W / 2, y }).action;
    const actions = saved ? [1, 'new', 'manage'] : ['new', 'manage'];
    assert.ok(T.rowY(0, count) > 82 && T.rowY(count - 1, count) + T.h < 226);
    actions.forEach((action, i) => {
      const top = T.rowY(i, count);
      assert.equal(hit(top - 1), null);
      assert.equal(hit(top + T.h / 2), action);
      assert.equal(hit(top + T.h + 1), null);
    });
  }
  const hit = (x, y) => scenes.slotNavigation('manage', 0, null, () => false, { x, y });
  const y = S.cardY0 + S.cardStep;
  assert.deepEqual(hit(S.mainBtnX, y + 1), [{ kind: 'select', slot: 1 }]);
  assert.deepEqual(hit(S.mainBtnX, y + S.btnOffY), [{ kind: 'activate', slot: 1 }]);
  assert.deepEqual(hit(S.delBtnX, y + S.cardH + 1), []);
  assert.deepEqual(hit(S.footX[2], S.footY + S.footH - 1), [{ kind: 'back' }]);
  assert.deepEqual(hit(S.footX[2], S.footY + S.footH + 1), []);
});

test('覆盖弹窗隔离输入，取消不启动，退出与另一实例均不继承确认', () => {
  const a = menu([1, null, null]);
  const b = menu();
  a.state.openSlots('new');
  a.frame(['delete', 'e', 'i']);
  assert.deepEqual(a.calls, ['menu']);
  a.frame(['enter']);
  assert.deepEqual(a.state.slotConfirm, { kind: 'overwrite', slot: 0, sel: 0 });
  b.frame(['enter']);
  b.frame(['arrowup', 'space']);
  assert.deepEqual(b.calls.at(-1), ['start', 2]);
  assert.equal(a.state.slotConfirm.sel, 0);
  a.frame(['arrowright', 'enter']);
  assert.equal(a.state.slotConfirm.sel, 1);
  a.frame(['enter'], { x: 0, y: 0 });
  assert.equal(a.state.slotConfirm, null);
  assert.ok(a.calls.every((call) => call === 'menu'));
  a.frame(['escape']);
  assert.equal(a.state.mode, 'title');
  a.state.openSlots('new');
  a.frame([], { x: S.mainBtnX, y: S.cardY0 + S.btnOffY });
  a.frame([], {
    x: (W - S.confirmW) / 2 + S.confirmBtnX + S.confirmBtnW + S.confirmBtnGap,
    y: (H - S.confirmH) / 2 + S.confirmBtnY,
  });
  assert.deepEqual(a.calls.slice(-2), ['quest', ['start', 0]]);
  assert.equal(a.state.slotConfirm, null);
});

test('管理模式按顺序移动、导出、导入，删除空槽或取消时不写存档', () => {
  const { state, frame, calls } = menu([null, 1, null]);
  frame(['w', 'enter']);
  assert.equal(state.slotMode, 'manage');
  frame(['delete']);
  assert.equal(state.slotMsg, '槽位 1 为空，无需删除');
  frame(['s', 'e', 'i']);
  assert.deepEqual(calls.slice(-3), ['menu', ['export', 1], ['import', 1]]);
  frame([], { x: S.delBtnX, y: S.cardY0 + S.cardStep + S.btnOffY });
  assert.deepEqual(state.slotConfirm, { kind: 'delete', slot: 1, sel: 0 });
  frame(['escape', 'enter']);
  assert.equal(state.slotConfirm, null);
  frame(['enter']);
  assert.deepEqual(calls.at(-1), ['load', 1]);
  frame([], { x: S.footX[2], y: S.footY });
  assert.equal(state.mode, 'title');
  assert.equal(state.titleSel, 0);
});

test('终章按钮间隙不命中，story 处理确认、取消与触摸优先级', () => {
  const left = (W - 2 * E.btnW - E.btnGap) / 2;
  const decide = (keys, x) => decideEnding(0, {
    ...scenes.endingKeys((key) => keys.includes(key)),
    clicked: scenes.endingButton({ x, y: E.btnY + E.btnH }),
  });
  assert.equal(decide([], left + E.btnW + E.btnGap / 2).action, null);
  assert.deepEqual(decide(['d', 'e'], 0), { selection: 1, action: 'title' });
  assert.equal(decide(['escape', 'enter'], left).action, 'epilogue');
  assert.equal(decide([], left + E.btnW + E.btnGap).action, 'title');
});

test('横屏震动按设备像素取整，竖屏短地牢居中，切回大地图重新限位', () => {
  const facts = Object.freeze({
    renderScale: 2, portrait: false, screenH: H, width: 960, height: 320,
    player: { x: 959, y: 5 }, cam: { x: 20, y: 8 }, shake: { x: 0.26, y: -0.26 },
  });
  assert.deepEqual(scenes.sceneCamera(facts), { viewX: 20.5, viewY: 7.5, viewW: W, viewH: H, zoom: 2 });
  const wide = { ...facts, screenW: 600, shake: { x: 0, y: 0 } };
  assert.deepEqual(scenes.sceneCamera(wide), { viewW:600,viewH:H,zoom:2,viewX:360,viewY:8 });
  assert.equal(scenes.sceneCamera({ ...wide, width:512 }).viewX,-44);
  const interior = {...wide,player:{x:501,y:151},cam:{x:260,y:16}};
  assert.equal(scenes.sceneCamera(interior).viewX,200);
  assert.equal(scenes.sceneCamera({...interior, screenH:360}).viewY,-20);
  const vertical = { ...facts, portrait: true, screenH: 1140 };
  const dungeon = scenes.sceneCamera(vertical);
  assert.equal(dungeon.viewH, 570);
  assert.equal(dungeon.viewY, -125);
  assert.equal(dungeon.viewX, 960 - dungeon.viewW);
  assert.equal(scenes.sceneCamera({ ...vertical, height: 2048 }).viewY, 0);
  assert.deepEqual(scenes.sceneCamera(vertical), dungeon);
});

test('地牢叠加层保留灯光和预警，跳过底图和角色，死亡后不再预警', () => {
  const calls = [];
  const ctx = {
    drawImage: (image, x, y) => calls.push([image, x, y]),
    fillRect() {}, beginPath() {}, stroke() {}, fill() {},
    arc: (x, y, radius, start, end) => calls.push(['slam-circle', x, y, radius, start, end]),
    createRadialGradient(x, y) {
      calls.push(['light', x, y]);
      return { addColorStop() {} };
    },
  };
  const boss = Object.freeze({ x: 20, y: 50, bossPhase: 3, bossMove: 'slam', bossTelegraph: 1 });
  const level = Object.freeze({
    camX: 5, camY: 10, viewW: W, viewH: H, height: 320, time: 0, portrait: false,
    lamps: [{ x: -100, y: 5, r: 10 }, { x: 45, y: 30, r: 10, color: [1, 2, 3], intensity: 1 }],
    boss, player: { x: 25, y: 62, barrierT: 0 }, monsters: [{ dead: true }],
    staticCanvas: forbidden, overlay: true,
  });
  scenes.drawDungeonLevel(ctx, level, forbidden);
  assert.deepEqual(calls, [['light', 20, 40], ['light', 40, 20], ['light', 20, 40], ['slam-circle', 15, 40, 54, 0, 2 * Math.PI]]);
  assert.equal(ctx.globalCompositeOperation, 'source-over');
  calls.length = 0;
  scenes.drawDungeonLevel(ctx, {
    ...level, staticCanvas: () => 'floor', overlay: false, boss: { ...boss, dead: true },
  }, () => calls.push('hero'));
  assert.deepEqual(calls, [['floor', -5, -10], ['light', 20, 40], ['light', 40, 20], ['light', 20, 40], 'hero']);
});

test('地牢 HUD 区分键盘和触摸，暂停不查出口，隐藏未激活或死亡的 Boss', () => {
  const facts = Object.freeze({
    player: { hp: 4.5, mp: 7.9, comboT: 1, comboNext: 0, skillCd: { fire: 2 } },
    enemy: { hp: 3, maxHp: 10, bossActive: true, dead: false },
    roomName: '入口', playing: true, touch: false, potions: 2, hintBarT: 0.25,
    dungeonExitPrompt: () => true, weaponName: () => undefined,
    skillSlots: ['fire', 'rewrite', 'gust', 'crescent'],
    skillCooldown: () => 3, activeSkillUnlocked: (id) => id === 'fire',
  });
  const hud = scenes.dungeonHud(facts);
  assert.equal(hud.prompt, '[E] 离开地牢');
  assert.equal(hud.showKeybar, true);
  assert.equal(hud.potions, 2);
  assert.deepEqual([hud.hp, hud.mp, hud.comboStage, hud.keybarAlpha, hud.boss.phase], [5, 7, 2, 0.5, 1]);
  assert.deepEqual(hud.skillSlots.map((s) => [s.cd, s.locked]), [[2, false], [0, true], [0, true]]);
  const touch = scenes.dungeonHud({ ...facts, touch: true, potions: 0, enemy: { ...facts.enemy, bossActive: false } });
  assert.equal(touch.prompt, '点击「交互」离开地牢');
  assert.equal(touch.showKeybar, false);
  assert.equal(touch.potions, 0);
  assert.equal(touch.boss, null);
  const paused = scenes.dungeonHud({
    ...facts, playing: false, dungeonExitPrompt: forbidden, enemy: { ...facts.enemy, dead: true },
  });
  assert.equal(paused.prompt, null);
  assert.equal(paused.boss, null);
});

test('应用按当前区域尺寸变换镜头，叠加层绘制中断后恢复原画布', async () => {
  const { createScenePainting } = (
    await runnerImport(resolve('src/scenes/index.ts'), { configFile: false })
  ).module;
  const transforms = [];
  const original = { setTransform: (...args) => transforms.push(args) };
  const overlay = { setTransform: forbidden };
  const state = {
    assets: { sprites: {} }, ctx: original, portrait: true, renderScale: 2, screenH: 1140,
    cam: { x: 0, y: 0 }, player: { x: 0, y: 0 }, shakeOffset: () => ({ x: 0, y: 0 }),
    drawFrame(isOverlay) {
      assert.equal(isOverlay, true);
      assert.equal(state.ctx, overlay);
      throw new Error('场景被替换');
    },
  };
  const paint = createScenePainting(state);
  paint.worldTransform(960, 320);
  assert.equal(state.viewY, -125);
  assert.throws(() => paint.renderOverlay(overlay), /场景被替换/);
  assert.equal(state.ctx, original);
  paint.worldTransform();
  assert.equal(state.viewY, 0);
  assert.deepEqual(transforms, [[4, 0, 0, 4, 0, 0], [4, 0, 0, 4, 0, 0]]);
  paint.clearMonsterFrames();
});
