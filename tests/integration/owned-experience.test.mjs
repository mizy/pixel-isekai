import { testSession } from './test-session.mjs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createProgression, practiceAction, skillUnlocked } = await load('progression');
const { createInventory } = await load('inventory');
const { parseSaveJson } = await load('saves');
const sessionModule = async name =>
  (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { initialState } = await sessionModule('state');
const { createAdvancement } = await sessionModule('advancement');
const factories = [];
for (const name of ['sceneQueries', 'playerCreation', 'newAdventure', 'saveSlots', 'advancement', 'playerActions', 'npcActivity']) {
  const module = await sessionModule(name);
  factories.push(module['create' + name[0].toUpperCase() + name.slice(1)]);
}

const noop = () => {};
function game(t) {
  t.mock.getter(navigator, 'hardwareConcurrency', () => 2);
  const world = {
    playerSpawn: { x: 80, y: 100 }, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
    tileKindAt: () => 'grass', circleBlocked: () => false,
  };
  const g = initialState(createInventory(), {}, {}, world, {}, testSession(), () => g);
  for (const create of factories) Object.assign(g, create(g));
  Object.assign(g, {
    audio: { play: t.mock.fn(), setMusic: noop }, addToast: t.mock.fn(), burst: t.mock.fn(),
    markExplored: noop, applyStrongholdOccupation: noop, reconcileProgress: noop, clearMonsterFrames: noop,
  });
  g.resetRun();
  t.after(() => g.dispose());
  return g;
}

function reload(g, save = g.collectSave(0)) {
  const parsed = parseSaveJson(JSON.stringify(save), 0);
  assert.equal(parsed.ok, true);
  g.applySave(parsed.data);
}

function progress(g) {
  const { level, exp, expNext } = g.player;
  return [level, exp, expNext, g.skillPoints];
}

test('independent instances and skill-only restores preserve the current experience curve', () => {
  const a = createProgression();
  const b = createProgression();
  const plan = a.prepareExperience(41);
  plan.commit();
  assert.throws(plan.commit, /Stale/);
  const { skills, skillSlots } = b.read();
  a.restore({ skills, skillSlots, skillPoints: 3 });
  const { level, exp, expNext, skillPoints } = a.read();
  assert.deepEqual([level, exp, expNext, skillPoints], [2, 1, 66, 3]);
  assert.deepEqual(b.read(), createProgression().read());
  a.reset();
  assert.deepEqual(a.read(), b.read());
});

test('fresh and restored players share the 40 XP threshold and expose only getters', t => {
  const g = game(t);
  assert.deepEqual(progress(g), [1, 0, 40, 0]);
  const view = g.player;
  for (const key of ['level', 'exp', 'expNext']) {
    assert.equal(Reflect.set(view, key, 100), false);
    assert.equal(Reflect.defineProperty(view, key, { value: 100 }), false);
  }
  g.gainExp(39);
  assert.equal(view.exp, 39);
  assert.equal(g.addToast.mock.callCount(), 0);
  const save = g.collectSave(0);
  assert.equal('expNext' in save.player, false);
  g.gainExp(80);
  reload(g, save);
  assert.deepEqual(progress(g), [1, 39, 40, 0]);
  g.gainExp(1);
  assert.deepEqual(progress(g), [2, 0, 66, 1]);
  reload(g);
  assert.deepEqual(progress(g), [2, 0, 66, 1]);
});

test('legacy level-one saves carry surplus and award once across repeated loads', t => {
  const g = game(t);
  for (const exp of [40, 47]) {
    g.resetRun();
    const save = g.collectSave(0);
    save.player.exp = exp;
    save.player.hp = 8;
    save.skillPoints = 3;
    reload(g, save);
    assert.deepEqual(progress(g), [2, exp - 40, 66, 4]);
    assert.equal(g.player.hp, 8);
    assert.equal(g.player.maxHp, g.maxHpAt(2));
    reload(g);
    assert.deepEqual(progress(g), [2, exp - 40, 66, 4]);
    g.gainExp(66 - (exp - 40));
    assert.deepEqual(progress(g), [3, 0, 84, 5]);
  }
});

test('multi-level gains update vitals and emit rewards per level, reset detaches previous commands', t => {
  const g = game(t);
  const { maxHp, maxMp } = g.player;
  const old = g.progression;
  const before = old.read();
  g.gainExp(107);
  assert.deepEqual(progress(g), [3, 1, 84, 2]);
  assert.equal(g.player.maxHp, maxHp + 30);
  assert.equal(g.player.maxMp, maxMp + 10);
  assert.deepEqual(g.audio.play.mock.calls.map(c => c.arguments[0]), ['levelup', 'levelup']);
  assert.equal(g.burst.mock.callCount(), 2);
  assert.equal(g.addToast.mock.callCount(), 2);
  assert.match(g.addToast.mock.calls[0].arguments[0], /Lv.2.*星辉护体/);
  assert.doesNotMatch(g.addToast.mock.calls[1].arguments[0], /星辉护体/);
  assert.deepEqual(before, createProgression().read());
  g.resetRun();
  old.prepareExperience(40).commit();
  assert.deepEqual(progress(g), [1, 0, 40, 0]);
  assert.equal(g.player.maxHp, maxHp);
  assert.equal(g.player.maxMp, maxMp);
});

test('升级提示只列实际习惯增减，星辉护体为主动招式，跨级不重复记成长', t => {
  const g = game(t);
  g.progression.training.credit(practiceAction('spell'));
  g.gainExp(40);
  assert.equal(g.addToast.mock.calls[0].arguments[0], 'Lv.2 · 技能点 +1 · 施法 +1 · 格伦与露娜可教新招 · 星辉护体等');
  for (let i=0;i<6;i++) {
    g.progression.training.credit(practiceAction('weapon'));
    g.gainExp(1);
  }
  assert.equal(g.addToast.mock.callCount(),1);
  g.progression.training.credit(practiceAction('weapon'));
  g.gainExp(60+84);
  assert.equal(skillUnlocked('frost', {level:2}), false);
  assert.equal(skillUnlocked('frost', {level:g.player.level}), false);
  assert.equal(skillUnlocked('frost', {level:g.player.level,lessons:['frost']}), true);
  assert.equal(g.addToast.mock.calls[1].arguments[0], 'Lv.3 · 技能点 +1 · 找露娜学习冰环');
  assert.equal(g.addToast.mock.calls[2].arguments[0], 'Lv.4 · 技能点 +1 · 武技 +2');
});

test('rejected vitals, invalid amounts and stale plans cannot partially award experience', t => {
  const g = game(t);
  const before = g.progression.read();
  assert.ok(Object.isFrozen(before));
  const rejected = createAdvancement({
    player: g.player, progression: g.progression, vitals: { levelUp: () => false },
    audio: g.audio, addToast: g.addToast, burst: g.burst,
  });
  rejected.gainExp(106);
  for (const amount of [-1, 1.5, NaN]) assert.throws(() => g.gainExp(amount), RangeError);
  assert.equal(g.progression.read(), before);
  assert.equal(g.addToast.mock.callCount(), 0);
  const plan = g.progression.prepareExperience(40);
  g.progression.grantPoints(1);
  assert.throws(plan.commit, /Stale/);
  assert.deepEqual(progress(g), [1, 0, 40, 1]);
});
