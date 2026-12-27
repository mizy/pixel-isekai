import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createSession } = await load('application');
const { createQuests, ferryMapGoal, getQuestView } = await load('quests');
const { TILE } = await load('data');
const { ST } = await load('story');
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile: false })).module;

function setup(t, seed = 41) {
  const runtime = createSession(seed, 1024 * 1024);
  const world = {
    playerSpawn: { x: 80, y: 100 }, portal: { x: 80, y: 100 }, miniCanvas: {}, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
    tileKindAt: () => 'grass', circleBlocked: () => false, navigation: { start() {}, dispose() {} },
  };
  const g = Game({}, {}, {}, { ...runtime, region: { create: () => world } });
  t.after(() => { g.dispose(); runtime.dispose(); });
  const writes = [];
  g.slots = { writeSlot(slot, data) { writes.push(data); return true; } };
  g.mode = 'play';
  g.input = { isDown: () => false };
  g.activeSlot = 0;
  return { g, runtime, writes };
}

test('side transitions reject early events, stale branches and duplicate rewards', (t) => {
  const q = createQuests();
  assert.equal(q.advanceSide('accept'), false);
  q.restore({ ...q.read(), stage: ST.CLEAR });
  for (const event of ['accept', 'search', 'slime']) assert.equal(q.advanceSide(event), true);
  const { runtime } = setup(t);
  assert.equal(q.advanceSide('light'), false);
  assert.equal(q.prepareSide('forge').valid(), false);
  const stale = q.prepareSide('light');
  const fail = { valid: () => true, apply() { throw Error('late'); }, rollback() {} };
  assert.throws(() => runtime.commit([q.prepareSide('stone'), fail]), /late/);
  assert.equal(q.readSide(), 'forge');
  assert.equal(runtime.commit([stale]), false);
  assert.equal(runtime.commit([q.prepareSide('light')]), true);
  assert.equal(q.advanceSide('defendPond'), false);
  q.restore({ ...q.read(), stage: ST.ANCHORS });
  assert.equal(q.advanceSide('defendPond'), true);
  assert.equal(q.readSide(), 'lit');
  assert.equal(q.advanceSide('defendPond'), false);
});

test('渡口支线地图目标随阶段和地点切换，未解锁或先随主线时不误导导航', () => {
  assert.equal(ferryMapGoal('idle', ST.GEAR), null);
  assert.equal(getQuestView('idle', ST.GEAR, false), '');
  assert.deepEqual(ferryMapGoal('idle', ST.CLEAR), { kind: 'npc', id: 'geln', offsetY: 0 });
  assert.equal(getQuestView('idle', ST.CLEAR, false), '镇东北铁匠铺找格伦');
  const targets = [['shore', 'pond', 0], ['hunt', 'pond', 8 * TILE], ['forge', 'anvil', 0]];
  for (const [state, id, offsetY] of targets) {
    assert.deepEqual(ferryMapGoal(state, ST.DUNGEON_DOOR), { kind: 'object', id, offsetY });
    assert.equal(ferryMapGoal(state, ST.GEAR), null);
  }
  for (const branch of ['light', 'stone']) {
    assert.equal(getQuestView(branch, ST.DUNGEON_DOOR, false), '先随主线唤醒墨锚');
    assert.equal(ferryMapGoal(branch, ST.DUNGEON_DOOR), null);
    assert.deepEqual(ferryMapGoal(branch, ST.ANCHORS), { kind: 'anchor', id: 'pond', offsetY: 0 });
  }
  for (const terminal of ['lit', 'engraved']) assert.equal(ferryMapGoal(terminal, ST.EPILOGUE), null);
});

test('Game consumes session streams, resets each run and keeps side read-only', (t) => {
  const { g, runtime } = setup(t);
  const other = setup(t, 42).g;
  const draw = ({ rng }) => [rng.combat(), rng.loot(), rng.behavior(), rng.effects()];
  assert.equal(g.rng, runtime.streams);
  const first = draw(g);
  assert.notDeepEqual(draw(other), first);
  g.quests.restore({ ...g.quest, stage: ST.CLEAR }, 'forge');
  assert.throws(() => { g.side = 'idle'; }, TypeError);
  assert.equal(other.side, 'idle');
  g.resetRun();
  assert.equal(g.side, 'idle');
  assert.deepEqual(draw(g), first);
});

test('forge pays and persists one branch, restoring the detached save does not grant again', (t) => {
  const { g, writes } = setup(t);
  g.quests.restore({ ...g.quest, stage: ST.ANCHORS }, 'forge');
  g.inventory.grant({ gel: 2, herb: 1 });
  g.transact({ kind: 'story', branch: 'light' });
  g.transact({ kind: 'story', branch: 'stone' });
  assert.equal(writes.length, 1);
  assert.deepEqual([writes[0].side, writes[0].items.gel, writes[0].items.herb], ['light', 0, 0]);
  g.quests.advanceSide('defendPond');
  assert.equal(writes[0].side, 'light');
  g.applySave(writes[0]);
  assert.equal(g.side, 'light');
  assert.equal(writes.length, 1);
});

test('unsettled writes cannot collect, export or enqueue a save, stable ticks coalesce requests', (t) => {
  const { g, runtime, writes } = setup(t);
  runtime.advance(1 / 60, () => {
    runtime.commit([{ valid: () => true, rollback() {}, apply() {
      assert.throws(() => g.collectSave(0), /稳定/);
      assert.equal(g.exportSlot(0), false);
      assert.equal(g.saveNow(), false);
    } }]);
  });
  assert.equal(writes.length, 0);
  runtime.advance(2 / 60, (tick) => {
    assert.equal(g.saveNow(), false);
    g.saveNow();
    g.playTime = tick;
  });
  assert.deepEqual(writes.map((data) => data.playTime), [2, 3]);
  assert.throws(() => runtime.advance(1 / 60, () => { g.saveNow(); throw Error('abort'); }), /abort/);
  runtime.advance(1 / 60, () => {});
  assert.equal(writes.length, 2);
  assert.equal(g.saveNow(), true);
  assert.equal(writes.length, 3);
});

test('failure keeps pause confirmation and dungeon until a synchronous write succeeds', (t) => {
  const { g, runtime } = setup(t);
  g.mode = 'pause';
  g.focus.select('pause', 2);
  g.pauseConfirm = 1;
  assert.ok(g.areas.enterDungeon({ monsters: [], data:{width:512,height:320} }));
  g.slots.writeSlot = () => { throw Error('storage'); };
  runtime.advance(1 / 60, () => g.backToTitle());
  assert.deepEqual([g.mode, g.pauseConfirm, g.inDungeon, g.saveFailed], ['pause', 1, true, true]);
  runtime.advance(1 / 60, () => g.exitDungeon());
  assert.equal(g.inDungeon, true);
  g.slots.writeSlot = () => true;
  runtime.advance(1 / 60, () => g.backToTitle());
  assert.equal(g.pauseSel, 0);
  assert.deepEqual([g.mode, g.pauseConfirm, g.inDungeon, g.saveFailed], ['title', null, false, false]);
});

test('full pool postpones the whole tide and presentation failures cannot split rewards', (t) => {
  const { g, writes } = setup(t);
  t.mock.method(console, 'error', () => {});
  g.occupation.capture('pond', 0);
  g.occupation.adjust('pond', -1);
  g.occupation.adjust('pond', -1);
  g.quests.restore({ ...g.quest, stage: ST.ANCHORS }, 'light');
  const next = g.nextTideAbs;
  while (g.entities.monsterCount() < 1022) assert.ok(g.debugSpawnMonster('slime'));
  g.startTide();
  assert.equal(g.tide.active, false);
  assert.equal(g.nextTideAbs, next);
  g.monsters.pop();
  g.entities.sync(g.monsters, []);
  g.audio = { play() { throw Error('sound'); } };
  g.addToast = () => { throw Error('toast'); };
  g.startTide();
  assert.equal(g.tide.active, true);
  assert.equal(g.entities.monsterCount(), 1024);
  assert.equal(g.debugSpawnMonster('slime'), null);
  const coins = g.items.coin;
  const n = writes.length;
  g.resolveTide(true);
  g.resolveTide(true);
  assert.equal(g.side, 'lit');
  assert.equal(g.items.coin, coins + 5);
  assert.equal(writes.length, n + 1);
  assert.ok(g.equipment.boots);
});

test('oversized save fails before replacing live state', (t) => {
  const { g } = setup(t);
  const data = g.collectSave(0);
  Object.assign(data.tide, { active: true, strongholdId: 'pond', waveLeft: 3, waveTotal: 3, timeLeft: 20 });
  g.world.monsterSpawns = Array(1024 - g.entities.monsterCount() - 1).fill({ kind: 'slime', x: 80, y: 80 });
  const before = g.player;
  assert.throws(() => g.applySave(data), /容量/);
  assert.equal(g.player, before);
  assert.equal(g.activeSlot, 0);
});

test('broken dialogue sound cannot swallow completion or complete a cancelled dialogue', (t) => {
  const { g } = setup(t);
  t.mock.method(console, 'error', () => {});
  g.audio = { play() { throw Error('audio'); } };
  let calls = 0;
  for (const complete of [false, true]) {
    g.openDialogue([{ speaker: '米拉', text: '登记' }], () => { calls++; });
    g.closeDialogue(complete);
    g.closeDialogue(true);
    assert.equal(g.mode, 'play');
    assert.equal(calls, Number(complete));
  }
});

test('disposing a session drops pending writes, including during a flush', () => {
  const runtime = createSession(73, 1024 * 1024);
  const flushed = [];
  runtime.advance(1 / 60, () => {
    assert.equal(runtime.deferUntilStable(() => { flushed.push(1); runtime.dispose(); }), true);
    assert.equal(runtime.deferUntilStable(() => flushed.push(2)), true);
  });
  assert.deepEqual(flushed, [1]);
  assert.equal(runtime.deferUntilStable(() => flushed.push(3)), false);
  assert.equal(runtime.snapshot(() => 1), undefined);
});

test('real command and scene ports preserve live queries without leaking the session', async t => {
  const { g } = setup(t);
  const read = async name => (await runnerImport(resolve('src/application/sessions/' + name + '.ts'),
    { configFile: false })).module;
  const { presentationFor, worldSceneFor } = await read('presentation');
  const { townDialoguePort } = await read('townDialogue');
  const town = townDialoguePort(g);
  const scene = worldSceneFor(g);
  const view = presentationFor(g);
  for (const port of [town, scene, view]) {
    assert.ok(Object.isFrozen(port));
    for (const key of ['entities', 'rng', 'combatEvents', 'dispose', 'commit'])
      assert.equal(key in port, false, key);
  }
  assert.equal('saveNow' in view, false);
  assert.throws(() => { town.say = () => {}; }, TypeError);
  town.bannerT = 1;
  assert.equal(g.bannerT, 1);
  g.monsterFrame = () => 'replacement';
  assert.equal(scene.monsterFrame(), 'replacement');
  assert.equal(view.playTimeLabel(), g.playTimeLabel());
  const before = scene.sceneGeneration();
  g.actions.buffer(true);
  g.casting.begin({ id: 'fire', t: 1, windup: 1, recover: 0, target: null });
  g.resetScene();
  assert.notEqual(scene.sceneGeneration(), before);
  assert.equal(g.pendingSkill, null);
  assert.equal(g.jBuffered, false);
  g.dispose();
  g.actions.buffer(true);
  assert.equal(g.jBuffered, false);
});

test('night tide expiry uses the same projected risk and never subtracts twice after contact', (t) => {
  const { g, writes } = setup(t);
  g.occupation.capture('pond', 0);
  g.quests.restore({ ...g.quest, stage: ST.ANCHORS });
  g.startTide();
  assert.equal(g.tide.active, true);
  assert.equal(g.buildHud().tideRisk, '超时稳定度 -1 · 清完可守住');
  assert.equal(g.nightTide.damage('pond'), true);
  g.occupation.adjust('pond', -1);
  const n = writes.length;
  assert.equal(g.strongholds.pond.stability, 2);
  assert.equal(g.buildHud().tideRisk, '已受损 · 超时不再扣 · 守住恢复');
  g.resolveTide(false);
  assert.equal(g.strongholds.pond.stability, 2);
  assert.equal(g.tide.active, false);
  assert.equal(g.buildHud().tideRisk, '');
  assert.match(g.bannerSub, /结算不再扣/);
  assert.equal(writes.length, n + 1);
  g.resolveTide(false);
  assert.equal(g.strongholds.pond.stability, 2);
  assert.equal(writes.length, n + 1);

  const last = setup(t, 99).g;
  last.occupation.capture('pond', 0);
  last.occupation.adjust('pond', -1);
  last.occupation.adjust('pond', -1);
  last.quests.restore({ ...last.quest, stage: ST.ANCHORS });
  last.startTide();
  assert.equal(last.tide.damaged, false);
  assert.equal(last.buildHud().tideRisk, '超时失守 · 清完可守住');
  last.resolveTide(false);
  assert.equal(last.strongholds.pond.captured, false);
  assert.equal(last.flags.strongholdsLost, 1);
  assert.equal(last.tide.active, false);
  assert.equal(last.buildHud().tideRisk, '');
  last.resolveTide(false);
  assert.equal(last.flags.strongholdsLost, 1);
});
