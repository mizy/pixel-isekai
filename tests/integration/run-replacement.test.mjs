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
      moveWithCollision() {}, isSolidAt: () => false,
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

test('only a live run with an integer slot may import, overwrite or replace a game', async t => {
  const runs = setup(t);
  const prior = runs.current().game;
  const data = { ...defaultSave(0), day: 11, prologueSeen: true };
  const text = JSON.stringify(data);
  const stale = prior.importSaveText;
  for (const key of [-1, 3, 1.1, NaN, Infinity, '0', null]) {
    assert.equal(prior.importSaveText(text, key), false);
    assert.equal(prior.loadSlot(key), false);
    prior.startNewGame(key);
    prior.debugNewGame(key, true);
    assert.throws(() => prior.collectSave(key), RangeError);
    assert.equal(runs.current().game, prior);
  }
  assert.equal(runs.created.length, 1);
  assert.equal(runs.saves.size, 0);
  assert.equal(prior.importSaveText(text, 0), true);
  const original = runs.saves.get(0);
  assert.equal(prior.loadSlot(0), true);
  const game = runs.current().game;
  assert.equal(game.day, 11);
  assert.deepEqual(game.collectSave(0).explored, original.explored);
  assert.equal(stale(JSON.stringify({ ...data, day: 3 }), 0), false);
  assert.equal(runs.saves.get(0), original);
  const { createSlotStore } = await load('saves');
  let touched = 0;
  const store = createSlotStore(() => { touched++; return null; });
  for (const key of [-1, NaN, 1.25, 3, '1']) {
    assert.equal(store.writeSlot(key, data), false);
    assert.equal(store.readSlot(key), null);
    store.deleteSlot(key);
  }
  assert.equal(touched, 0);
});

test('old shots and resolvers cannot hit across scenes, ice shares the live scoped subscriptions', t => {
  const runs = setup(t);
  const game = runs.current().game;
  const target = game.monsters[0];
  const spawn = () => {
    game.castFireball('ice');
    return game.projectiles.at(-1);
  };
  const old = spawn();
  const hp = target.hp;
  const seen = [];
  const record = e => seen.push(e);
  const off = game.onDamage(record);
  const stale = game.combatEvents.resolveFire;
  game.resetScene();
  game.onDamage(record);
  off();
  const hits = [];
  game.onFireHit(e => hits.push(e));
  const shot = spawn();
  const resolve = game.combatEvents.resolveFire;
  assert.equal(shot.element, 'ice');
  assert.equal(stale(shot, target, target, 1), false);
  game.flight.append(old);
  assert.equal(resolve(old, target, target, 1), false);
  assert.equal(target.hp, hp);
  assert.equal(seen.length + hits.length, 0);
  assert.equal(resolve(shot, target, target, 1, false, shot.element), true);
  assert.equal(resolve(shot, target, target, 1), false);
  assert.equal(target.hp, hp - 1);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].element, 'ice');
  assert.equal(seen.length, 1);
  assert.ok(Object.isFrozen(seen[0]));
  assert.equal(seen[0].arcColor, '#44bbff');
  game.offDamage(record);
  game.damageMonster(target, 1, 'sword');
  game.resetScene();
  game.damageMonster(target, 1, 'sword');
  assert.equal(seen.length, 1);
  const late = spawn();
  runs.dispose();
  runs.dispose();
  assert.equal(game.combatEvents.resolveFire(late, target, target, 1), false);
  assert.equal(hits.length, 1);
});

for (const reverse of [false, true]) {
  test('damage notification snapshots commit once and enqueue for next step, reverse=' + reverse, t => {
    const { game: g, runtime } = setup(t).current();
    const m = g.monsters[0], hp = m.hp;
    const seen = [];
    const append = () => seen.push(['B', m.hp]);
    const stale = g.onDamage(append);
    stale();
    let once = true;
    const follow = () => {
      seen.push(['A', m.hp]);
      if (!once) return;
      once = false;
      g.damageMonster(m, 1, 'sword');
      g.castFireball('ice');
    };
    for (const fn of reverse ? [append, follow] : [follow, append]) g.onDamage(fn);
    stale();
    runtime.advance(1 / 60, () => g.damageMonster(m, 1, 'sword'));
    const order = reverse ? ['B', 'A'] : ['A', 'B'];
    assert.deepEqual(seen, order.map(id => [id, hp - 1]));
    assert.equal(g.projectiles.length, 0);
    runtime.advance(2 / 60, () => {});
    assert.deepEqual(seen.slice(2), order.map(id => [id, hp - 2]));
    assert.deepEqual(g.sceneSnapshot().projectiles.map(p => p.element), ['ice']);
  });
}

test('re-registration during dispatch invalidates the snapshot, queued damage requires scene and enrollment', t => {
  const { game: g, runtime } = setup(t).current();
  const m = g.monsters[0], hp = m.hp;
  let notices = 0;
  const report = () => notices++;
  g.onDamage(() => { g.offDamage(report); g.onDamage(report); g.damageMonster(m, 1, 'skill'); });
  const stop = g.onDamage(report);
  g.damageMonster(m, 1, 'sword');
  assert.equal(notices, 0);
  stop();
  g.entities.releaseMonster(m);
  g.entities.monster(m);
  runtime.advance(1 / 60, () => {});
  assert.equal(m.hp, hp - 1);
  g.damageMonster(m, 1, 'sword');
  g.resetScene();
  runtime.advance(1 / 60, () => {});
  assert.equal(m.hp, hp - 2);
  assert.equal(notices, 0);
});

test('invalid impact and re-enrollment during collision preserve the complete monster and rewards', t => {
  const { game: g } = setup(t).current();
  const m = g.monsters[0];
  const state = () => structuredClone([{ ...m }, g.quest, g.items, g.pickups, g.player.exp, g.particles.size()]);
  let hits = 0;
  g.onDamage(() => hits++);
  const before = state();
  for (const opts of [{ stun: Infinity }, { kb: NaN }, { stun: NaN }]) {
    assert.equal(g.damageMonster(m, m.hp, 'skill', opts), null);
    assert.deepEqual(state(), before);
  }
  g.activeCollision = () => ({ moveWithCollision() {
    g.entities.releaseMonster(m);
    g.entities.monster(m);
  } });
  assert.equal(g.damageMonster(m, m.hp, 'skill'), null);
  assert.deepEqual(state(), before);
  assert.equal(hits, 0);
  g.activeCollision = () => ({ moveWithCollision(point) { point.y = Infinity; } });
  assert.equal(g.damageMonster(m, 1, 'skill', { stun: 0.1 }), 1);
  assert.equal(hits, 1);
  assert.equal(m.stunT, 0.1);
});

test('rejected reentrant fire does not enqueue partial damage and the same projectile can retry', t => {
  const { game: g, runtime } = setup(t).current();
  g.mode = 'play';
  const m = g.monsters[0], hp = m.hp;
  g.castFireball();
  const shot = g.projectiles.at(-1);
  const seen = [], hits = [], attempts = [];
  g.onFireHit(e => hits.push([e.targetId, e.damage, m.hp]));
  const fire = () => g.combatEvents.resolveFire(shot, m, m, 2);
  g.onDamage(e => {
    seen.push(e.source);
    attempts.push([fire(), g.tryActiveSkill('fire', 0)]);
  });
  g.damageMonster(m, 1, 'sword');
  runtime.advance(1 / 60, () => {});
  assert.equal(m.hp, hp - 1);
  assert.deepEqual(attempts, [[false, 'notifying']]);
  assert.deepEqual([seen, hits], [['sword'], []]);
  assert.equal(fire(), true);
  assert.equal(fire(), false);
  runtime.advance(1 / 60, () => {});
  assert.deepEqual(attempts[1], [false, 'notifying']);
  assert.deepEqual(seen, ['sword', 'fire']);
  assert.equal(m.hp, hp - 3);
  assert.deepEqual(hits, [[g.monsterId(m), 2, hp - 3]]);
});

test('query order, intervening views and respawn never allocate actor IDs or change equal-time hits', t => {
  const results = [];
  for (const captures of [0, 1, 4]) {
    const { game: g } = setup(t).current();
    g.mode = 'play';
    g.monsters = [];
    const a = g.debugSpawnMonster('goblin', 0, 8, 30);
    const b = g.debugSpawnMonster('goblin', 0, 8, 30);
    const hits = [];
    g.onFireHit(e => hits.push([e.targetId, e.damage]));
    g.entities.defeatMonster(a, false);
    assert.equal(a.dead, true);
    for (let i = 0; i < captures; ++i) g.sceneSnapshot();
    assert.equal(g.entities.advanceMonsterLife(a, 17, false, true).outcome, 'respawned');
    if (captures === 4) g.monsters.reverse();
    g.castFireball();
    g.updateProjectiles(1 / 60);
    assert.ok(a.hp < b.hp);
    assert.equal(hits.length, 1);
    assert.equal(hits[0][0], g.monsterId(a));
    results.push([a.hp, b.hp, hits, g.monsterId(b), g.quest.totalKills]);
    g.resetScene();
    assert.deepEqual(g.collisionView().cells, []);
  }
  assert.deepEqual(results[1], results[0]);
  assert.deepEqual(results[2], results[0]);
});

test('stale scene on/off cannot change current damage or fire listeners, even with the same function', async t => {
  const runs = setup(t);
  const g = runs.current().game, m = g.monsters[0];
  const facts = [];
  const damage = event => facts.push(event.source);
  const fire = event => facts.push(event.element);
  const old = g.combatEvents.events;
  const { onDamage, offDamage, onFireHit, offFireHit } = g;
  const dropDamage = onDamage(damage), dropFire = onFireHit(fire);
  g.resetScene();
  const current = g.combatEvents.events;
  assert.notEqual(current, old);
  g.onDamage(damage);
  g.onFireHit(fire);
  await Promise.resolve();
  for (const obsolete of [dropDamage, dropFire, () => offDamage(damage), () => offFireHit(fire),
    () => old.offHit(fire), () => old.offFireHit(fire)]) obsolete();
  for (const stale of [old.onFireHit, old.onHit, onFireHit, onDamage]) stale(() => facts.push('stale'));
  g.castFireball();
  const shot = g.projectiles.at(-1);
  assert.equal(g.combatEvents.resolveFire(shot, m, m, 1), true);
  assert.deepEqual(facts, ['fire', 'fire']);
  g.offDamage(damage);
  current.offHit(fire);
  g.damageMonster(m, 1, 'sword');
  assert.equal(facts.length, 2);
  runs.dispose();
  runs.dispose();
  current.onFireHit(fire);
  assert.equal(g.combatEvents.listenerCount(), 0);
});

test('in-flight and retired projectile queries cannot change authoritative contact or expose guidance', t => {
  const g = setup(t).current().game, m = g.monsters[0];
  g.actions.lock(m, 1);
  g.castFireball();
  const shots = g.projectiles, shot = shots.at(-1);
  assert.ok(Object.isFrozen(shots) && Object.isFrozen(shot));
  assert.equal(shot.target, undefined);
  assert.equal(g.entities.guidedTarget(shot), m);
  const before = { ...shot };
  for (const key of ['life', 'x', 'y', 'vx', 'vy', 'trail', 'owner', 'element', 'crit', 'target', 'dmg']) {
    assert.equal(Reflect.set(shot, key, 700), false);
    assert.equal(Reflect.defineProperty(shot, key, { value: 700 }), false);
  }
  assert.deepEqual({ ...shot }, before);
  assert.ok(g.entities.advanceProjectile(shot, 1/60));
  assert.notEqual(shot.life, before.life);
  const last = { ...shot };
  g.resetScene();
  g.entities.sync(g.monsters, g.projectiles);
  g.castFireball('ice');
  const next = g.projectiles.at(-1);
  assert.equal(g.entities.contactProjectile(shot, 0, 0), null);
  assert.equal(Reflect.set(shot, 'owner', 'enemy'), false);
  assert.ok(g.entities.advanceProjectile(next, 1/60));
  assert.deepEqual({ ...shot }, last);
  assert.equal(next.element, 'ice');
});

test('two presentation readers cannot change membership, interaction state or discoveries', async t => {
  const { presentationFor } = (await runnerImport(resolve('src/application/sessions/presentation.ts'), { configFile: false })).module;
  const { game: g } = setup(t).current();
  const point = g.poiState('camp_north');
  const view = presentationFor(g), second = presentationFor(g);
  const first = view.monsters, before = view.poiFound;
  const prior = g.collectSave(0).discoveries;
  const events = [];
  g.onDamage(e => events.push(e));
  assert.equal(first, view.monsters);
  assert.equal(Reflect.set(first, 'length', 0), false);
  assert.equal(Reflect.set(first, 0, first[1]), false);
  assert.equal(Reflect.deleteProperty(second.monsters, '0'), false);
  assert.equal(Reflect.set(view.interactables[0], 'x', -1), false);
  assert.equal(Reflect.set(before, 'camp_north', {}), false);
  assert.equal(Reflect.set(second.poiFound.camp_north, 'opened', true), false);
  assert.equal(Reflect.deleteProperty(before, 'camp_north'), false);
  assert.deepEqual(g.collectSave(0).discoveries, prior);
  assert.deepEqual(g.activeMonsters(), first);
  assert.deepEqual(events, []);
  point.opened = true;
  assert.equal(before.camp_north.opened, false);
  assert.equal(view.poiFound.camp_north.opened, true);
  assert.equal(second.poiFound.camp_north.opened, true);
  g.monsters.reverse();
  assert.equal(first[0], view.monsters.at(-1));
  assert.notEqual(first[0], view.monsters[0]);
});

test('returning to an identical roster never revives combat commands or queued target actions', async t => {
  const { game: g, runtime } = setup(t).current();
  const m = g.monsters[0], hp = m.hp, original = g.monsters;
  const hit = g.damageMonster, kill = g.killMonster, cast = g.castFireball, skill = g.tryActiveSkill;
  const action = g.entities.monsterActions(m);
  const state = () => [m.hp, m.dead, g.player.exp, g.quest.totalKills, g.items.ink, g.projectiles.length];
  const events = [];
  g.onDamage(() => events.push('old'));
  const before = state();
  g.monsters = original.slice(1);
  g.resetScene();
  assert.equal(g.damageMonster(m, 50, 'sword'), null);
  g.killMonster(m);
  g.monsters = original;
  g.resetScene();
  g.onDamage(e => events.push(e.dmg));
  await Promise.resolve();
  assert.equal(hit(m, 50, 'sword'), null);
  assert.equal(skill('fire', 0), 'inactive');
  kill(m);
  cast('ice');
  assert.equal(action.rewrite(2, false), false);
  assert.deepEqual(state(), before);
  assert.deepEqual(events, []);
  g.onDamage(() => g.damageMonster(m, 50, 'skill'));
  assert.equal(g.damageMonster(m, 1, 'sword'), 1);
  g.monsters = original.slice(1);
  runtime.advance(1 / 60, () => {});
  assert.deepEqual(events, [1]);
  assert.equal(m.hp, hp - 1);
});

test('first visit commits once despite failed feedback and lets later simulation continue', t => {
  const { game: g } = setup(t).current();
  const log = t.mock.method(console, 'error', () => {});
  let visits = 0;
  g.addToast = text => { if (text.startsWith('首次踏足')) { visits++; throw Error('toast'); } };
  g.updateExploration(1);
  g.updateExploration(1);
  assert.equal(g.seenRegions.length, 1);
  assert.equal(visits, 1);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(g.damageMonster(g.monsters[0], 1, 'sword'), 1);
});

test('v6 and v7 loads reveal the player neighborhood before a tick, including absent and empty rows', t => {
  for (const version of [6, 7]) for (const missing of [true, false]) {
    const runs = setup(t);
    const data = defaultSave(1);
    data.version = version;
    data.player.x = data.player.y = 320;
    if (missing) delete data.explored;
    runs.saves.set(1, data);
    assert.ok(runs.current().game.loadSlot(1));
    const g = runs.current().game;
    assert.equal(g.simTick, 0);
    const rows = g.collectSave(1).explored;
    assert.equal(rows.reduce((n, bits) => n + bits.toString(2).split('1').length - 1, 0), 9);
    assert.equal(g.markExplored(), false);
    assert.deepEqual(g.collectSave(1).explored, rows);
  }
});
