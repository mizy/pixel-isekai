import { testSession } from './test-session.mjs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createInventory } = await load('inventory');
const { SAVE_VERSION, defaultSave } = await load('saves');
const { webDevices } = await load('platform');
const session = async (file) =>
  (await runnerImport(resolve('src/application/sessions', file + '.ts'), { configFile: false })).module;
const { initialState } = await session('state');
const factories = [];
for (const file of [
  'sceneQueries', 'playerCreation', 'newAdventure', 'titleMenu', 'storyTransitions',
  'saveSlots', 'injuryAndLoot', 'menus',
]) {
  factories.push((await session(file))['create' + file[0].toUpperCase() + file.slice(1)]);
}
const noop = () => {};

function game(t, raw = null) {
  const key = 'pixel-isekai-save-slot-0';
  const writes = [];
  const storage = {
    getItem: (id) => id === key ? raw : null,
    setItem(id, value) {
      assert.equal(id, key);
      writes.push(value);
      raw = value;
    },
    removeItem: () => assert.fail('unexpected deletion'),
  };
  const devices = webDevices({ navigator: { hardwareConcurrency: 2 }, localStorage: storage });
  const world = {
    playerSpawn: { x: 80, y: 100 }, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
    tileKindAt: () => 'grass', circleBlocked: () => false,
  };
  const g = initialState(createInventory(), {}, {}, world, { takeClick: () => null },
    testSession(), () => g, undefined, undefined, devices);
  for (const create of factories) Object.assign(g, create(g, noop));
  Object.assign(g, {
    audio: { play: noop, setMusic: noop, unlock: noop },
    clearMonsterFrames: noop, addToast: noop, addFloater: noop, burst: noop,
    markExplored: noop, applyStrongholdOccupation: noop, reconcileProgress: noop,
    capturedStrongholds: () => [], clockLabel: () => '', updateWorldAmbient: noop,
  });
  t.after(() => g.dispose());
  function press(key) {
    g.pressed = (k) => k === key;
    g.updateSlots();
  }
  return { g, storage, writes, press };
}

for (const [name, raw] of [
  ['损坏 JSON', '{'],
  ['空字符串', ''],
  ['未来版本', JSON.stringify({ ...defaultSave(0), version: SAVE_VERSION + 1 })],
]) {
  test(name + '无法继续，取消新游戏保留原文，明确确认后可覆盖', (t) => {
    const { g, storage, writes, press } = game(t, raw);
    assert.equal(g.slots.inspectSlot(0).kind, 'unreadable');
    assert.match(g.slotsView().slots[0].summary, /无法读取/);
    g.openSlots('manage');
    press('enter');
    assert.equal(g.mode, 'slots');
    assert.equal(g.saveNow(), false);
    g.openSlots('new');
    press('enter');
    assert.deepEqual(g.slotConfirm, { kind: 'overwrite', slot: 0, sel: 0 });
    press('escape');
    assert.equal(g.slotConfirm, null);
    assert.equal(storage.getItem('pixel-isekai-save-slot-0'), raw);
    assert.equal(writes.length, 0);
    press('enter');
    press('arrowright');
    press('enter');
    assert.equal(g.mode, 'prologue');
    assert.equal(writes.length, 1);
    assert.equal(g.slots.readSlot(0).version, SAVE_VERSION);
  });
}

test('空槽直接开始，存储读取异常不能直接覆盖', (t) => {
  const empty = game(t);
  assert.equal(empty.g.slots.inspectSlot(0).kind, 'empty');
  assert.equal(empty.g.slotsView().slots[0].summary, null);
  empty.g.openSlots('new');
  empty.press('enter');
  assert.equal(empty.g.mode, 'prologue');
  assert.equal(empty.writes.length, 1);
  const denied = game(t);
  denied.storage.getItem = () => { throw new Error('denied'); };
  assert.equal(denied.g.slots.inspectSlot(0).kind, 'unreadable');
  denied.g.openSlots('new');
  denied.press('enter');
  assert.equal(denied.g.mode, 'slots');
  assert.equal(denied.writes.length, 0);
});

test('旧档需要确认才能覆盖，管理页可直接恢复且不回写', (t) => {
  const { g, writes, press } = game(t, JSON.stringify({ version: 1, day: 8, prologueSeen: true }));
  assert.equal(g.slots.inspectSlot(0).kind, 'readable');
  g.openSlots('new');
  press('enter');
  assert.equal(g.slotConfirm.kind, 'overwrite');
  press('escape');
  g.openSlots('manage');
  press('enter');
  assert.equal(g.mode, 'play');
  assert.equal(g.day, 8);
  assert.equal(writes.length, 0);
});

test('继续存档立即可见且新建普通敌人短暂蓄势，不授予玩家无敌', (t) => {
  const { g, writes } = game(t, JSON.stringify({ ...defaultSave(0), prologueSeen: true }));
  g.world.monsterSpawns.push({ tx: 4, tz: 6, kind: 'slime' },
    { tx: 5, tz: 6, kind: 'slime', elite: true });
  assert.equal(g.loadSlot(0), true);
  assert.equal(g.mode, 'play');
  assert.equal(g.fadeIn, 0);
  assert.equal(g.player.invulnT, 0);
  const [normal, elite, ...guards] = g.monsters;
  assert.equal(normal.attackCd, 0.6);
  assert.equal(elite.attackCd, 0);
  assert.ok(guards.length > 0);
  assert.ok(guards.every(m => m.role === 'guard' && m.attackCd === 0.6));
  assert.equal(writes.length, 0);
  assert.equal(g.resetRun(), true);
  assert.ok(g.monsters.every(m => m.attackCd === 0));
});

test('恢复中断时不写回半成品，重试成功后才允许保存', (t) => {
  const { g, writes } = game(t, JSON.stringify({ ...defaultSave(0), prologueSeen: true }));
  assert.equal(g.loadSlot(0), true);
  g.reconcileProgress = () => { throw new Error('restore failed'); };
  assert.equal(g.loadSlot(0), false);
  assert.equal(g.activeSlot, null);
  assert.equal(g.saveNow(), false);
  assert.equal(writes.length, 0);
  g.reconcileProgress = noop;
  assert.equal(g.loadSlot(0), true);
  assert.equal(g.saveNow(), true);
  assert.equal(writes.length, 1);
});

test('死亡离页保留上次存档，南街复活后自动保存位置、生命和首次死亡标记', (t) => {
  const { g, writes } = game(t);
  g.startNewGame(0);
  g.finishPrologue(true);
  g.motion.relocate({ x: 240, y: 320 });
  assert.equal(g.saveNow(), true);
  const before = writes.length;
  g.motion.relocate({ x: 400, y: 500 });
  g.damagePlayer(999, null);
  g.updateDead(1);
  assert.equal(g.mode, 'dead');
  const collect = t.mock.method(g, 'collectSave');
  assert.equal(g.saveNow(), false);
  assert.equal(collect.mock.callCount(), 0);
  assert.equal(g.saveFailed, false);
  assert.equal(writes.length, before);
  const resumed = game(t, writes.at(-1)).g;
  assert.equal(resumed.loadSlot(0), true, resumed.slotMsg);
  assert.deepEqual([resumed.player.x, resumed.player.y, resumed.flags.firstDeathSeen], [240, 320, false]);
  g.updateDead(1.01);
  assert.equal(collect.mock.callCount(), 1);
  assert.equal(writes.length, before + 1);
  const revived = game(t, writes.at(-1)).g;
  assert.equal(revived.loadSlot(0), true, revived.slotMsg);
  assert.equal(revived.mode, 'play');
  assert.deepEqual([revived.player.x, revived.player.y], [80, 100]);
  assert.equal(revived.player.hp, revived.player.maxHp);
  assert.equal(revived.flags.firstDeathSeen, true);
});
