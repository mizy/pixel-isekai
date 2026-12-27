import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createCpuArena } = await load('memory');
const { createMonsterRoster, monsterTurn, spawnMonster, eraserTurn } = await load('characters');
const sessionModule = async name =>
  (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { createEntities } = await sessionModule('entities');
const { createMonsterActivity } = await sessionModule('monsterActivity');
const { createInjuryAndLoot } = await sessionModule('injuryAndLoot');
const { createDungeonEncounter } = await sessionModule('dungeonEncounter');
const rng = { behavior: () => 0.5, effects: () => 0.5 };
const noop = () => {};
const player = { x: 40, y: 10, invulnT: 0 };
const spawn = (role = 'normal') => spawnMonster(rng,
  role === 'boss' ? 'goblin_king' : role === 'tide' ? 'eraser' : 'slime', 10, 10, role,
  { speed: 20, aggroR: 100 });
const entitiesForGame = () => createEntities(createCpuArena(512 * 1024));
const rosterForGame = () => createMonsterRoster(createCpuArena(1024), 1);

test('world pursuit commits timers after scratch collision and advances only actual steps', () => {
  const entities = entitiesForGame();
  const m = entities.monster(spawn());
  let blocked = true;
  let retained;
  const world = {
    moveWithCollision(point, dx, dy, radius) {
      assert.notEqual(point, m);
      assert.deepEqual(point, { x: 10, y: 10 });
      assert.deepEqual([dx, dy, radius], [5, 0, 4.5]);
      assert.equal(m.idleT, blocked ? 1 : 0.75);
      retained = point;
      if (!blocked) point.x += 2;
      point.hp = 0;
    },
  };
  const s = { entities, world, monsters: [m], player, mode: 'play', rng, monsterSuppressed: () => false };
  const { updateMonsters } = createMonsterActivity(s);
  updateMonsters(0.25);
  assert.deepEqual([m.x, m.moving, m.dir, m.animT], [10, false, 'down', 1.5]);
  blocked = false;
  updateMonsters(0.25);
  assert.equal(m.idleT, 0.5);
  retained.x = 888;
  assert.deepEqual([m.x, m.moving, m.dir, m.animT, m.hp], [12, true, 'right', 1.8, m.maxHp]);
  s.player = { ...player, x: 20 };
  let hits = 0;
  s.damagePlayer = (damage, target) => {
    assert.equal(target, m);
    assert.deepEqual([damage, m.attackCd, m.attackT, m.moving], [m.dmg, 1.15, 0.4, false]);
    hits++;
  };
  updateMonsters(0.1);
  updateMonsters(0.1);
  assert.equal(hits, 1);
});

test('hit feedback follows knockback and stun at the original hit position, and collision cannot change monster fields', () => {
  const entities = entitiesForGame();
  const m = entities.monster(spawn());
  const order = [];
  const s = {
    entities, player, rng, spawnSlashArc: noop, burst: noop,
    audio: { play() { order.push([m.hp, m.hurtT, m.flashT, m.lastCrit, m.x, m.stunT]); } },
    addFloater(x) { order.push(x); },
    activeCollision: () => ({
      moveWithCollision(point, dx, dy, radius) {
        assert.deepEqual(point, { x: 10, y: 10 });
        order.push([dx, dy, radius, m.stunT]);
        point.x += dx;
        point.dead = true;
      },
    }),
  };
  const { damageMonster } = createInjuryAndLoot(s);
  assert.equal(damageMonster(m, 2, 'sword', { kb: 4, stun: 1, crit: true }), 2);
  assert.deepEqual(order, [[-4, 0, 4.5, 0], [m.maxHp - 2, 0.24, 0.2, true, 6, 1], 10]);
  assert.deepEqual([m.x, m.y, m.stunT, m.dead, m.animT], [6, 10, 1, false, 1.5]);
});

test('a knockback callback cannot stun or defeat a replacement in the same slot', () => {
  const entities = entitiesForGame();
  const m = entities.monster(spawn());
  let next;
  const { damageMonster } = createInjuryAndLoot({
    entities, player, rng, audio: { play: noop }, addFloater: noop, burst: noop, spawnSlashArc: noop,
    killMonster: () => assert.fail('expired kill'),
    activeCollision: () => ({
      moveWithCollision(point) {
        entities.sync([], []);
        next = entities.monster(spawn());
        point.x = 999;
      },
    }),
  });
  assert.equal(damageMonster(m, m.hp, 'sword', { kb: 4, stun: 2 }), null);
  assert.deepEqual([m.x, m.stunT, next.x, next.hp, next.stunT], [10, 0, 10, next.maxHp, 0]);
});

test('continuous enrollment survives sync, release and reattach invalidate even the same object', () => {
  const roster = rosterForGame();
  const other = rosterForGame();
  const m = roster.attach(spawn());
  const old = roster.actions(m);
  assert.equal(other.actions(m), null);
  assert.equal(old.bossActions(), null);
  roster.sync([m]);
  assert.equal(roster.actions(m), old);
  const turn = monsterTurn(m, player, 0.1, rng, noop);
  assert.equal(old.worldTurn(turn, {
    moveWithCollision(point) {
      roster.release(m);
      roster.attach(m);
      point.x = 88;
    },
  }), false);
  assert.deepEqual([m.x, m.moving, m.animT], [10, false, 1.5]);
  assert.equal(old.rewrite(2, true), false);
  const next = roster.actions(m);
  assert.notEqual(next, old);
  assert.equal(next.rewrite(1, false), true);
  roster.sync([]);
  roster.sync([m]);
  assert.equal(next.rewrite(3, false), false);
  assert.equal(m.stunT, 1);
  const last = roster.actions(m);
  roster.releaseAll();
  other.attach(m);
  assert.equal(last.rewrite(5, false), false);
  assert.equal(m.stunT, 1);
});

test('world state ignores unrelated fields and rejects invalid movement, death and reset', () => {
  const arena = createCpuArena(1024);
  const roster = createMonsterRoster(arena, 1);
  const m = roster.attach(spawn());
  const actions = roster.actions(m);
  const turn = monsterTurn(m, player, 0.1, rng, noop);
  Object.assign(turn.state, { hp: 0, x: 99, bossActive: true, dead: true });
  assert.equal(actions.worldTurn(turn, { moveWithCollision(point) { point.y = NaN; } }), false);
  assert.deepEqual([m.x, m.y, m.hp, m.dead, m.bossActive], [10, 10, m.maxHp, false, undefined]);
  assert.equal(actions.rewrite(NaN, true), false);
  assert.equal(roster.defeat(m, false), true);
  assert.equal(actions.rewrite(5, true), false);
  assert.equal(roster.actions(m), null);
  roster.advanceLife(m, 17, false, true);
  const live = roster.actions(m);
  assert.notEqual(live, actions);
  assert.equal(actions.rewrite(5, true), false);
  assert.equal(m.stunT, 0);
  arena.reset();
  assert.equal(live.worldTurn(turn, { moveWithCollision: () => assert.fail('expired move') }), false);
  assert.equal(live.rewrite(2, false), false);
  assert.throws(() => m.stunT, /Expired row/);
});

test('eraser touch commits first, invalidation during damage prevents the following step', () => {
  const roster = rosterForGame();
  const m = roster.attach(spawn('tide'));
  const turn = eraserTurn(m, { x: 11, y: 10 }, player, 0.1);
  const actions = roster.actions(m);
  assert.ok(turn.touch && turn.step);
  assert.equal(actions.beginEraser(turn), true);
  assert.deepEqual([m.attackT, m.attackCd], [0.35, 1.3]);
  roster.releaseAll();
  assert.equal(actions.finishEraser(turn, { moveWithCollision: () => assert.fail('expired') }), false);
});

test('dungeon walk, melee and boss blocked stride preserve their different movement rules', () => {
  const entities = entitiesForGame();
  const enemy = entities.monster(spawn('dungeon'));
  const boss = entities.monster(spawn('boss'));
  const radii = [];
  const data = {
    rooms: [{}, {}, { x: 0 }],
    moveWithCollision(point, dx, dy, radius) {
      assert.deepEqual(Object.keys(point), ['x', 'y']);
      radii.push(radius);
      if (radius === 4.5) point.x += dx;
    },
  };
  const hits = [];
  const s = {
    entities, mode: 'play', player, dungeon: { monsters: [enemy], data }, rng,
    damagePlayer: (damage, m) => hits.push([damage, m.attackT, m.attackCd]),
  };
  Object.assign(s, createDungeonEncounter(s));
  s.updateDungeonMonsters(0.25);
  assert.deepEqual([enemy.x, enemy.animT, enemy.dir, enemy.moving], [15, 1.8, 'right', true]);
  s.player = { ...player, x: 16 };
  s.updateDungeonMonsters(0.1);
  assert.deepEqual(hits, [[enemy.dmg, 0.4, 1.15]]);
  s.player = { ...player, x: 135 };
  entities.monsterActions(boss).bossActions().activate();
  s.dungeon.monsters = [boss];
  s.updateDungeonMonsters(0.25);
  assert.deepEqual(radii, [4.5, 14]);
  assert.deepEqual([boss.x, boss.animT, boss.dir, boss.moving], [10, 1.775, 'right', true]);
  entities.sync([], []);
  s.updateBoss(boss, 0.25, false);
  assert.equal(radii.length, 2);
});

test('boss windup and rewrite interruption are scoped to the current enrollment', () => {
  const roster = rosterForGame();
  const m = roster.attach(spawn('boss'));
  const actions = roster.actions(m);
  const boss = actions.bossActions();
  const move = { bossMove: 'charge', bossChargeX: 190, bossChargeY: 0, bossTelegraph: 0.45, bossActT: 1.6, hp: 0 };
  assert.equal(boss.act({ kind: 'windup', delta: { dx: 1, dy: 0 }, move }, 0.1, {}), true);
  assert.deepEqual([m.bossMove, m.bossChargeX, m.bossChargeY, m.hp], ['charge', 190, 0, m.maxHp]);
  assert.equal(actions.rewrite(2, true), true);
  assert.equal(actions.rewrite(1, false), true);
  assert.deepEqual([m.bossMove, m.bossTelegraph, m.stunT], [null, 0, 2]);
  roster.release(m);
  roster.attach(m);
  assert.equal(boss.activate(), false);
  assert.equal(boss.debugHealth(1), false);
  assert.equal(boss.charge({ x: 0, y: 1, bossChargeT: 2 }, true), false);
  assert.deepEqual([m.bossActive, m.x, m.hp], [false, 10, m.maxHp]);
});

test('invalid knockback coordinates do not strand a lethal hit before defeat', () => {
  const entities = entitiesForGame();
  const m = entities.monster(spawn());
  const { damageMonster } = createInjuryAndLoot({
    entities, player, rng, audio: { play: noop }, addFloater: noop, spawnSlashArc: noop, burst: noop,
    activeCollision: () => ({ moveWithCollision(point) { point.y = Infinity; } }),
    killMonster: target => assert.equal(entities.defeatMonster(target, false), true),
  });
  assert.equal(damageMonster(m, m.hp, 'sword', { kb: 6 }), m.maxHp);
  assert.deepEqual([m.x, m.y, m.dead, m.hp, m.respawnT], [10, 10, true, 0, 17]);
});

test('a new wander destination survives a blocked step, then eraser stops before hitting its anchor', () => {
  const roster = rosterForGame();
  const m = roster.attach({ ...spawn(), idleT: 0 });
  const turn = monsterTurn(m, null, 0.1, rng, () => false);
  const collision = { moveWithCollision: noop };
  assert.equal(roster.actions(m).worldTurn(turn, collision), true);
  assert.deepEqual([m.targetX, m.idleT, m.moving, m.x], [-3, 2.8, false, 10]);
  roster.release(m);
  const eraser = roster.attach(spawn('tide'));
  const actions = roster.actions(eraser);
  const attack = eraserTurn(eraser, player, { x: 8, y: 10 }, 0.1);
  assert.ok(attack.hitAnchor && !attack.touch);
  assert.equal(actions.beginEraser(attack), true);
  assert.equal(eraser.attackCd, 0);
  assert.equal(actions.finishEraser(attack, collision), true);
  assert.deepEqual([eraser.attackT, eraser.attackCd, eraser.dir, eraser.moving], [0.4, 1.25, 'left', false]);
});

test('perception cadence preserves patrol collisions and behavior samples before engagement', () => {
  function run(distance) {
    const entities = entitiesForGame();
    const m = entities.monster({ ...spawn(), idleT: 0.125 });
    let samples = 0, collisions = 0, hits = 0;
    const s = {
      entities, player: { ...player, x: distance }, monsters: [m], mode: 'play',
      world: {
        circleBlocked: x => x < 0,
        moveWithCollision(point, dx, dy) {
          collisions++;
          point.x = Math.min(15, point.x + dx);
          point.y += dy;
        },
      },
      rng: { behavior: () => (++samples * 0.17) % 1 },
      monsterSuppressed: () => false,
      damagePlayer() { hits++; },
    };
    const { updateMonsters } = createMonsterActivity(s);
    for (let i = 0; i < 600; i++) updateMonsters(1 / 60);
    const before = { ...m };
    s.player.x = m.x + 5;
    s.player.y = m.y;
    updateMonsters(1 / 60);
    const result = { before, after: { ...m }, samples, collisions, hits };
    entities.dispose();
    return result;
  }
  const full = run(210);
  assert.ok(full.samples > 0 && full.collisions > 0);
  assert.equal(full.hits, 1);
  assert.deepEqual(run(600), full);
  assert.deepEqual(run(1800), full);
});
