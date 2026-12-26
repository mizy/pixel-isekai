import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createSession } = await load('application');
const { defaultSave } = await load('saves');
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile: false })).module;
const { ownRuns } = (await runnerImport(resolve('src/application/sessions/runs.ts'), { configFile: false })).module;

function setup(t) {
  const created = [], activated = [], saves = new Map();
  function create() {
    const runtime = createSession(99173, 192 * 1024);
    const releases = [];
    const world = {
      playerSpawn: { x: 80, y: 100 }, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
      tileKindAt: () => 'grass', circleBlocked: () => false,
      navigation: { start() {}, dispose() { releases.push('navigation'); } },
      disposeTerrain: () => releases.push('terrain'),
    };
    const game = Game({}, {}, {}, { ...runtime, region: { create: () => world } });
    game.slots = {
      readSlot: slot => saves.get(slot),
      writeSlot(slot, data) { saves.set(slot, data); return true; },
    };
    const run = { game, runtime, releases };
    created.push(run);
    return run;
  }
  const runs = ownRuns(create(), create, next => activated.push(next));
  t.after(runs.dispose);
  return { ...runs, created, activated, saves };
}

for (const entry of ['startNewGame', 'loadSlot', 'resetRun', 'applySave']) {
  test(entry + ' retires one live run before reusing entity numbers', async t => {
    const runs = setup(t);
    const old = runs.current();
    const { runtime, game } = old;
    const first = game.monsters[0], id = game.monsterId(first);
    const move = game.motion.relocate;
    const late = Promise.withResolvers(), events = [];
    const unsubscribe = game.onFireHit(() => events.push('old-hit'));
    runtime.scheduler.dispatch({
      deadline: 10, gpu: () => late.promise, cpu: () => 'late-cpu',
      commit: value => events.push(value), release: () => events.push('release'),
    });
    const data = defaultSave(1);
    data.prologueSeen = true;
    runs.saves.set(1, data);
    let calls = 0;
    runtime.enqueue('old');
    runtime.advance(5 / 60, () => {
      calls++;
      runtime.enqueue('queued');
      runtime.deferUntilStable(() => events.push('deferred'));
      if (entry === 'applySave') game.applySave(data);
      else if (entry === 'resetRun') assert.equal(game.resetRun(), true);
      else game[entry](1);
    });
    const next = runs.current();
    assert.notEqual(old, next);
    assert.equal(calls, 1);
    assert.deepEqual(old.releases, ['terrain', 'navigation']);
    assert.equal(game.combatEvents.listenerCount(), 0);
    assert.equal(runtime.arena.stats().used, 0);
    assert.equal(next.game.monsterId(next.game.monsters[0]), id);
    assert.equal(next.game.entities.monsterTracked(first), false);
    const x = next.game.player.x;
    assert.equal(move({ x: 1000, y: 1000 }), false);
    assert.equal(next.game.player.x, x);
    assert.equal(game.loadSlot(1), false);
    game.startNewGame(2);
    assert.equal(runs.activated.length, 1);
    const current = Promise.withResolvers();
    next.runtime.scheduler.dispatch({
      deadline: 1, gpu: () => current.promise, cpu: () => 'cpu',
      commit: value => events.push(value), release() {},
    });
    current.resolve('new');
    await Promise.resolve();
    late.resolve('old');
    await Promise.resolve();
    next.runtime.advance(1 / 60, (tick, _, inputs) => {
      assert.equal(tick, 1);
      assert.deepEqual(inputs, []);
    });
    assert.deepEqual(events, ['release', 'new']);
    unsubscribe();
    old.game.dispose();
    old.runtime.dispose();
    assert.equal(runtime.arena.generation(), 1);
    runs.dispose();
    runs.dispose();
    assert.deepEqual(next.releases, ['terrain', 'navigation']);
    assert.equal(next.game.resetRun(), false);
  });
}

test('empty, oversized and late restore failures preserve the running session and its queue', t => {
  const runs = setup(t);
  const { game, runtime } = runs.current();
  game.motion.relocate({ x: 111, y: 120 });
  game.onFireHit(() => {});
  runtime.enqueue(33);
  for (const bad of [undefined, { ...defaultSave(1), tide: { active: true, waveLeft: 1025 } },
    { ...defaultSave(1), player: null }]) {
    runs.saves.set(1, bad);
    assert.equal(game.loadSlot(1), false);
    assert.equal(runs.current().game, game);
    assert.equal(game.player.x, 111);
    assert.equal(game.combatEvents.listenerCount(), 1);
    assert.equal(runtime.arena.generation(), 0);
    assert.equal(runs.created.at(-1).runtime.arena.stats().used, 0);
  }
  runtime.advance(1 / 60, (_, __, inputs) => assert.deepEqual(inputs, [33]));
  assert.equal(runs.activated.length, 0);
});
