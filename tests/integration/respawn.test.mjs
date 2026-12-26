import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';

const load = async (path) => (await runnerImport(resolve(path), { configFile: false })).module;
const { createStoryFixture } = await load('src/story/index.ts');
const { createCpuArena } = await load('src/memory/index.ts');
const { createMonsterRoster, spawnMonster, MONSTER_NUMERIC_FIELDS } = await load('src/characters/index.ts');
const { createEntities } = await load('src/application/sessions/entities.ts');
const { createMonsterActivity } = await load('src/application/sessions/monsterActivity.ts');
const { createOccupation, freshStrongholds } = await load('src/world/index.ts');

const monsterBytes = (capacity) => capacity * (16 + 8 * MONSTER_NUMERIC_FIELDS.length);
function monsterRoster(capacity = 4) {
  const arena = createCpuArena(monsterBytes(capacity) + 64);
  return { arena, roster: createMonsterRoster(arena, capacity) };
}

const plainRng = { effects: () => 0, behavior: () => 0 };
function monster(over = {}) {
  const { x = 10, y = 20, role = 'normal', kind = 'slime', ...rest } = over;
  const m = spawnMonster(plainRng, kind, x, y, role);
  return Object.assign(m, { homeX: x, homeY: y }, rest);
}

function makeSession(over = {}) {
  const arena = createCpuArena(4096 * 1024);
  const strongholds = freshStrongholds();
  const narrative = createStoryFixture();
  narrative.flags.firstKill = true;
  const bursts = [];
  const calls = { erasers: [], thoughts: [], toasts: [], saves: 0 };
  const session = {
    strongholds,
    player: { x: 0, y: 0, invulnT: 0 },
    monsters: [],
    entities: createEntities(arena),
    mode: 'title',
    rng: { behavior: () => 0, effects: () => 0 },
    world: {
      moveWithCollision: (m, vx, vy) => {
        m.x += vx;
        m.y += vy;
      },
      circleBlocked: () => true,
    },
    ...narrative,
    burst: (x, y, color, count) => bursts.push({ x, y, color, count }),
    setThought: (text, t) => calls.thoughts.push({ text, t }),
    addToast: (text, color) => calls.toasts.push({ text, color }),
    saveNow: () => {
      calls.saves += 1;
    },
    damagePlayer: () => {},
    damageAnchor: () => {},
    ...over,
  };
  Object.assign(session, createMonsterActivity(session));
  const realEraser = session.updateEraser;
  session.updateEraser = (m, dt) => {
    calls.erasers.push({ m, dt });
    return realEraser(m, dt);
  };
  return { session, bursts, calls, arena };
}

test('advanceLife counts down the death timer and respawns with the original values', () => {
  const { roster } = monsterRoster();
  const m = roster.attach(monster({ x: 5, y: 6, homeX: 100, homeY: 200, hp: 0, attackCd: 0.3 }));
  m.dead = true;
  m.respawnT = 1;
  m.moving = true;
  m.stunT = 0.8;
  const waiting = roster.advanceLife(m, 0.4, false, true);
  assert.deepEqual(waiting, { outcome: 'dead', x: 5, y: 6, hp: 0, respawnT: 0.6 });
  assert.equal(Object.isFrozen(waiting), true);
  assert.throws(() => {
    waiting.hp = 99;
  }, TypeError);
  assert.equal(m.dead, true);
  assert.equal(m.hp, 0);
  assert.equal(m.respawnT, 0.6);
  const respawned = roster.advanceLife(m, 0.6, false, true);
  assert.deepEqual(respawned, { outcome: 'respawned', x: 100, y: 200, hp: 14, respawnT: 0 });
  assert.equal(Object.isFrozen(respawned), true);
  assert.deepEqual(
    [m.dead, m.hp, m.x, m.y, m.moving, m.flashT, m.attackCd, m.stunT, m.respawnT],
    [false, 14, 100, 200, false, 0.25, 0.6, 0, 0],
  );
  const parked = roster.attach(monster({ x: 3, y: 4, hp: 0 }));
  parked.dead = true;
  parked.respawnT = Infinity;
  assert.deepEqual(roster.advanceLife(parked, 10, false, true), {
    outcome: 'dead',
    x: 3,
    y: 4,
    hp: 0,
    respawnT: Infinity,
  });
  assert.deepEqual([parked.dead, parked.x, parked.y], [true, 3, 4]);
  const invalid = roster.advanceLife(m, Number.NaN, false, true);
  assert.equal(invalid, null);
});

test('advanceLife blocks suppressed respawns and suppresses only allowed alive monsters', () => {
  const { roster } = monsterRoster();
  const dead = roster.attach(monster({ x: 8, y: 9, hp: 0 }));
  dead.dead = true;
  dead.respawnT = 0.1;
  const blocked = roster.advanceLife(dead, 0.2, true, true);
  assert.deepEqual(blocked, { outcome: 'dead', x: 8, y: 9, hp: 0, respawnT: Infinity });
  assert.deepEqual([dead.dead, dead.hp, dead.respawnT, dead.x, dead.y], [true, 0, Infinity, 8, 9]);

  const normal = roster.attach(monster({ x: 30, y: 40, hp: 14 }));
  const suppressed = roster.advanceLife(normal, 0.1, true, true);
  assert.deepEqual(suppressed, { outcome: 'suppressed', x: 30, y: 40, hp: 0, respawnT: Infinity });
  assert.equal(Object.isFrozen(suppressed), true);
  assert.deepEqual(
    [normal.dead, normal.hp, normal.respawnT, normal.x, normal.y],
    [true, 0, Infinity, 30, 40],
  );

  const guard = roster.attach(monster({ x: 50, y: 60, hp: 14, role: 'guard' }));
  const active = roster.advanceLife(guard, 0.1, true, false);
  assert.deepEqual(active, { outcome: 'active', x: 50, y: 60, hp: 14, respawnT: 0 });
  assert.equal(Object.isFrozen(active), true);
  assert.deepEqual([guard.dead, guard.hp, guard.respawnT], [false, 14, 0]);

  const calm = roster.advanceLife(guard, 0.1, false, true);
  assert.deepEqual(calm, { outcome: 'active', x: 50, y: 60, hp: 14, respawnT: 0 });
});

test('retire stops the respawn cycle without touching hp and both commands reject expired objects', () => {
  const { arena, roster } = monsterRoster(1);
  const first = roster.attach(monster({ x: 7, y: 6, hp: 11 }));
  assert.throws(() => { first.x = 8; }, TypeError);
  const retired = roster.retire(first);
  assert.deepEqual(retired, { outcome: 'retired', x: 7, y: 6, hp: 11, respawnT: Infinity });
  assert.equal(Object.isFrozen(retired), true);
  assert.deepEqual([first.dead, first.respawnT, first.hp], [true, Infinity, 11]);
  assert.equal(roster.advanceLife(monster({ hp: 0 }), 1, false, true), null);

  roster.sync([]);
  assert.equal(roster.advanceLife(first, 5, false, true), null);
  assert.equal(roster.retire(first), null);
  assert.deepEqual([first.dead, first.respawnT, first.hp, first.x], [true, Infinity, 11, 7]);
  const next = roster.attach(monster({ x: 70, y: 80, hp: 20 }));
  assert.equal(roster.advanceLife(first, 5, true, true), null);
  assert.deepEqual([next.dead, next.hp, next.respawnT, next.x, next.y], [false, 20, 0, 70, 80]);
  assert.equal(roster.advanceLife(next, 0.1, false, true).outcome, 'active');

  const entities = createEntities(createCpuArena(4096 * 1024));
  const live = entities.monster(monster({ hp: 0 }));
  live.dead = true;
  live.respawnT = 0.1;
  assert.equal(typeof entities.advanceMonsterLife, 'function');
  assert.equal(typeof entities.retireMonster, 'function');
  entities.dispose();
  assert.equal(entities.advanceMonsterLife(live, 1, false, true), null);
  assert.equal(entities.retireMonster(live), null);
  assert.deepEqual([live.dead, live.respawnT], [true, 0.1]);
  arena.reset();
  assert.equal(roster.has(next), false);
});

test('updateMonsters respawns through the roster, fires the burst and shows first-respawn story once', () => {
  const { session, bursts, calls } = makeSession();
  const m = session.entities.monster(monster({ x: 10, y: 20, homeX: 40, homeY: 50, hp: 0 }));
  m.dead = true;
  m.respawnT = 0.5;
  m.moving = true;
  session.monsters.push(m);
  session.updateMonsters(0.25);
  assert.deepEqual([m.dead, m.respawnT, m.x, m.y], [true, 0.25, 10, 20]);
  assert.deepEqual(bursts, []);
  assert.equal(session.flags.firstRespawnSeen, false);
  session.updateMonsters(0.25);
  assert.deepEqual(
    [m.dead, m.hp, m.x, m.y, m.moving, m.flashT, m.attackCd, m.stunT],
    [false, 14, 40, 50, false, 0.25, 0.6, 0],
  );
  assert.deepEqual(bursts, [
    { x: 40, y: 42, color: '#b58cff', count: 8 },
    { x: 40, y: 42, color: '#b58cff', count: 12 },
  ]);
  assert.equal(session.flags.firstRespawnSeen, true);
  assert.equal(calls.saves, 1);
  assert.deepEqual(calls.thoughts, [{ text: '我怎么没被刷回去？', t: 3.6 }]);
  assert.equal(calls.toasts.length, 1);

  session.updateMonsters(0.1);
  assert.equal(m.attackCd, 0.5);
  assert.equal(session.entities.defeatMonster(m, false), true);
  m.respawnT = 0.1;
  session.updateMonsters(0.2);
  assert.equal(m.dead, false);
  assert.equal(bursts.length, 3);
  assert.deepEqual(bursts[2], { x: 40, y: 42, color: '#b58cff', count: 8 });
  assert.equal(calls.saves, 1);
  assert.equal(calls.thoughts.length, 1);
});

test('first-respawn story requires firstKill and a normal or guard role', () => {
  const noKill = makeSession();
  noKill.session.flags.firstKill = false;
  const slime = noKill.session.entities.monster(monster({ hp: 0 }));
  slime.dead = true;
  slime.respawnT = 0.1;
  noKill.session.monsters.push(slime);
  noKill.session.updateMonsters(0.2);
  assert.equal(slime.dead, false);
  assert.deepEqual(noKill.bursts, [{ x: 10, y: 12, color: '#b58cff', count: 8 }]);
  assert.equal(noKill.session.flags.firstRespawnSeen, false);
  assert.equal(noKill.calls.saves, 0);

  const dungeon = makeSession();
  const delver = dungeon.session.entities.monster(monster({ role: 'dungeon', hp: 0 }));
  delver.dead = true;
  delver.respawnT = 0.1;
  dungeon.session.monsters.push(delver);
  dungeon.session.updateMonsters(0.2);
  assert.equal(delver.dead, false);
  assert.equal(dungeon.bursts.length, 1);
  assert.equal(dungeon.session.flags.firstRespawnSeen, false);
  assert.equal(dungeon.calls.saves, 0);

  const guard = makeSession();
  guard.session.strongholds.pond.captured = false;
  const sentinel = guard.session.entities.monster(monster({ role: 'guard', strongholdId: 'pond', hp: 0 }));
  sentinel.dead = true;
  sentinel.respawnT = 0.1;
  guard.session.monsters.push(sentinel);
  guard.session.updateMonsters(0.2);
  assert.equal(sentinel.dead, false);
  assert.equal(guard.session.flags.firstRespawnSeen, true);
  assert.equal(guard.calls.saves, 1);
  assert.deepEqual(
    guard.bursts.map((b) => b.count),
    [8, 12],
  );
});

test('updateMonsters suppression keeps the guard exception and the tide special case', () => {
  const { session, bursts, calls } = makeSession();
  session.strongholds.pond.captured = true;
  const normal = session.entities.monster(
    monster({ x: 30, y: 40, homeX: 30, homeY: 40, strongholdId: 'pond' }),
  );
  const guard = session.entities.monster(
    monster({ x: 50, y: 60, homeX: 50, homeY: 60, role: 'guard', strongholdId: 'pond' }),
  );
  guard.stunT = 0.5;
  session.monsters.push(normal, guard);
  session.updateMonsters(0.1);
  assert.deepEqual(
    [normal.dead, normal.hp, normal.respawnT, normal.x, normal.y],
    [true, 0, Infinity, 30, 40],
  );
  assert.deepEqual(bursts, [{ x: 30, y: 32, color: '#7fe7ff', count: 6 }]);
  assert.deepEqual([guard.dead, guard.hp, guard.respawnT, guard.stunT], [false, 14, 0, 0.4]);

  const { session: blocked, bursts: blockedBursts, calls: blockedCalls } = makeSession();
  blocked.strongholds.pond.captured = true;
  const corpse = blocked.entities.monster(monster({ role: 'guard', strongholdId: 'pond', hp: 0 }));
  corpse.dead = true;
  corpse.respawnT = 0.1;
  blocked.monsters.push(corpse);
  blocked.updateMonsters(0.2);
  assert.deepEqual([corpse.dead, corpse.hp, corpse.respawnT], [true, 0, Infinity]);
  assert.deepEqual(blockedBursts, []);
  assert.equal(blocked.flags.firstRespawnSeen, false);
  assert.equal(blockedCalls.saves, 0);

  const { session: tide, calls: tideCalls, bursts: tideBursts } = makeSession();
  const eraser = tide.entities.monster(
    monster({ kind: 'eraser', role: 'tide', strongholdId: 'pond', x: 60, y: 70 }),
  );
  tide.monsters.push(eraser);
  tide.updateMonsters(0.1);
  assert.equal(tideCalls.erasers.length, 1);
  assert.deepEqual([eraser.dead, eraser.respawnT, eraser.hp], [true, Infinity, 20]);
  tide.updateMonsters(0.1);
  assert.equal(tideCalls.erasers.length, 1);
  eraser.dead = true;
  eraser.respawnT = 5;
  tide.updateMonsters(1);
  assert.deepEqual([eraser.dead, eraser.respawnT], [true, 5]);
  assert.deepEqual(tideBursts, []);
});

test('updateMonsters keeps state timing and rejects expired monsters without side effects', () => {
  const { session, bursts, calls } = makeSession();
  const waiting = session.entities.monster(monster({ x: 10, y: 20, hp: 0, attackCd: 0.3, flashT: 0.75, hurtT: 0.4 }));
  waiting.dead = true;
  waiting.respawnT = 1;
  waiting.stunT = 0.8;
  session.monsters.push(waiting);
  session.updateMonsters(0.5);
  assert.deepEqual(
    [waiting.dead, waiting.respawnT, waiting.stunT, waiting.attackCd, waiting.flashT, waiting.hurtT],
    [true, 0.5, 0.8, 0.3, 0.25, 0],
  );

  const { session: stale, bursts: staleBursts, calls: staleCalls } = makeSession();
  const ghost = stale.entities.monster(monster({ x: 10, y: 20, homeX: 90, homeY: 90, hp: 0, flashT: 0.5 }));
  ghost.dead = true;
  ghost.respawnT = 0.1;
  stale.monsters.push(ghost);
  stale.entities.sync([], []);
  stale.updateMonsters(0.2);
  assert.equal(ghost.flashT, 0.5);
  assert.deepEqual([ghost.dead, ghost.respawnT, ghost.x, ghost.y], [true, 0.1, 10, 20]);
  assert.deepEqual(staleBursts, []);
  assert.equal(stale.flags.firstRespawnSeen, false);
  assert.equal(staleCalls.saves, 0);

  const { session: reset, bursts: resetBursts } = makeSession();
  const orphan = reset.entities.monster(monster({ hp: 0 }));
  orphan.dead = true;
  orphan.respawnT = 0.1;
  reset.monsters.push(orphan);
  reset.entities.dispose();
  reset.updateMonsters(0.2);
  assert.deepEqual([orphan.dead, orphan.respawnT], [true, 0.1]);
  assert.deepEqual(resetBursts, []);
});

test('monsterActivity delegates death, respawn and suppression writes to roster commands', () => {
  const source = readFileSync(resolve('src/application/sessions/monsterActivity.ts'), 'utf8');
  for (const pattern of [
    'm.dead =',
    'm.respawnT =',
    'm.respawnT -=',
    'm.hp =',
    'm.x = m.homeX',
    'm.y = m.homeY',
    'm.flashT = 0.25',
    'm.attackCd = 0.6',
    'm.stunT = 0;',
  ]) {
    assert.equal(source.includes(pattern), false, pattern);
  }
  const { roster } = monsterRoster();
  assert.equal(roster.advanceLife.length, 4);
  assert.equal(roster.retire.length, 1);
});

test('only the owning roster can defeat, suppress or resume one monster', () => {
  const { roster } = monsterRoster();
  for (const [role, delay] of [
    ['guard', 12],
    ['normal', 17],
    ['tide', Infinity],
    ['boss', Infinity],
  ]) {
    const target = roster.attach(monster({ role, dead: false, hp: 24 }));
    assert.equal(roster.defeat(target, false), true);
    assert.deepEqual([target.hp, target.dead, target.respawnT], [0, true, delay]);
    assert.equal(roster.defeat(target, false), false);
    assert.equal(roster.suppress(target), false);
    assert.equal(target.respawnT, Infinity);
    assert.equal(roster.resumeRespawn(target, 3), role === 'normal');
    roster.release(target);
    assert.equal(roster.resumeRespawn(target, 4), false);
    assert.equal(roster.defeat(target, false), false);
  }
});

test('boss stun interrupts the telegraph and dungeon timers leave casting alone', () => {
  const { roster } = monsterRoster();
  const boss = roster.attach(
    monster({
      role: 'boss',
      castT: 2,
      attackT: 0.5,
      hurtT: 1,
      flashT: 0.1,
      stunT: 0.3,
      bossTelegraph: 1,
      bossMove: 'slam',
    }),
  );
  assert.equal(roster.advanceTimers(boss, 0.25, 'dungeon'), true);
  assert.deepEqual([boss.attackT, boss.hurtT, boss.flashT, boss.castT], [0.25, 0.75, 0, 2]);
  assert.equal(roster.consumeStun(boss, 0.5), true);
  assert.deepEqual([boss.stunT, boss.bossTelegraph, boss.bossMove], [0, 0, null]);
  assert.equal(roster.consumeStun(boss, 0.5), false);
  roster.releaseAll();
  assert.equal(roster.advanceTimers(boss, 1, 'world'), false);
  assert.equal(boss.castT, 2);
});

test('a lost anchor uses the behavior stream regardless of particle quality', async () => {
  const { createNightTides } = await load('src/application/sessions/nightTides.ts');
  const { STRONGHOLDS, strongholdAnchorPos } = await load('src/data/index.ts');
  const def = STRONGHOLDS[0], pos = strongholdAnchorPos(def);
  const noop = () => {};
  for (const lowDetail of [true, false]) {
    const delays = [];
    const session = {
      lowDetail, occupation: createOccupation(),
      monsters: [{ dead: true, role: 'normal', homeX: pos.x, homeY: pos.y, respawnT: Infinity }],
      story: { loseStronghold: noop }, tide: { active: false }, clearTideErasers: noop,
      nextTideAbsTime: () => 21, openSpawnPos: () => pos, createGuard: () => ({}),
      entities: { canSpawnMonsters: () => true, resumeMonsterRespawn: (_, delay) => delays.push(delay) },
      rng: { behavior: () => 0.5, effects: () => lowDetail ? 0 : 1 }, audio: { play: noop },
      burst: noop, addToast: noop, reconcileProgress: noop, saveNow: noop,
    };
    session.strongholds = session.occupation.view;
    session.occupation.capture(def.id, 0);
    createNightTides(session).loseStronghold(def.id);
    assert.deepEqual(delays, [3.5]);
  }
});
