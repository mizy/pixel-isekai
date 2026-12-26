import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createCpuArena } = await load('memory');
const { spawnMonster, monsterTurn, createMonsterRoster } = await load('characters');
const { ELITE_STRIKE } = await load('data');
const sessionModule = async name => (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { createEntities } = await sessionModule('entities');
const { createMonsterActivity } = await sessionModule('monsterActivity');
const rng = { behavior: () => 0.5, effects: () => 0.5 };
const noop = () => {};
const blocked = () => false;
const collision = { moveWithCollision: noop };
const player = { x: 116, y: 100, invulnT: 0 };
const elite = (kind = 'goblin', role = 'normal') => spawnMonster(rng, kind, 100, 100, role, { elite: true });

test('overworld elite takes a full stationary warning interval and resolves once at its current radius', () => {
  for (const kind of ['goblin', 'slime']) {
    const m = elite(kind);
    const start = monsterTurn(m, player, 0.1, rng, blocked);
    assert.equal(start.hit, false);
    assert.equal(start.step, null);
    assert.equal(start.state.eliteWindup, ELITE_STRIKE.windup);
    const windup = {...m, ...start.state};
    const pre = monsterTurn(windup, player, ELITE_STRIKE.windup - 0.05, rng, blocked);
    assert.equal(pre.hit, false);
    assert.equal(pre.step, null);
    assert.ok(pre.state.eliteWindup > 0);
    for (const distance of [ELITE_STRIKE.radius - 0.01, ELITE_STRIKE.radius, ELITE_STRIKE.radius + 0.01]) {
      const strike = monsterTurn({...windup, ...pre.state}, {...player, x: m.x + distance}, 0.06, rng, blocked);
      assert.equal(strike.state.eliteWindup, 0);
      assert.equal(strike.hit, distance <= ELITE_STRIKE.radius);
      assert.equal(strike.state.attackCd, ELITE_STRIKE.cooldown);
      assert.equal(strike.state.attackT, 0.4);
      assert.equal(monsterTurn({...windup, ...strike.state}, player, 0.05, rng, blocked).hit, false);
    }
    assert.equal(monsterTurn(windup, null, ELITE_STRIKE.windup, rng, blocked).hit, false);
    assert.equal(monsterTurn(windup, {...player, x: 200}, ELITE_STRIKE.windup, rng, blocked).hit, false);
    assert.equal(monsterTurn(windup, player, NaN, rng, blocked), null);
  }
});

test('normal monsters and elite non-normal roles retain their exact old immediate melee behavior', () => {
  for (const enemy of [spawnMonster(rng, 'goblin', 100, 100), elite('goblin', 'guard'), elite('goblin', 'dungeon')]) {
    const turn = monsterTurn(enemy, player, 0.1, rng, blocked);
    assert.equal(turn.hit, true);
    assert.equal(turn.state.attackCd, 1.15);
    assert.equal(turn.state.attackT, 0.4);
    assert.equal('eliteWindup' in turn.state, false);
  }
});

test('actual world activity applies original damage exactly once during strike and not after dodge', () => {
  const make = () => {
    const entities = createEntities(createCpuArena(512 * 1024));
    const m = entities.monster(elite());
    const hits = [];
    const session = {
      entities, world: collision, monsters: [m], player, mode: 'play', rng,
      monsterSuppressed: () => false, damagePlayer: (damage, target) => hits.push({damage, target}),
    };
    const {updateMonsters} = createMonsterActivity(session);
    return {m, hits, session, updateMonsters};
  };
  const hit = make();
  hit.updateMonsters(0.1);
  assert.equal(hit.m.eliteWindup, ELITE_STRIKE.windup);
  assert.deepEqual(hit.hits, []);
  hit.updateMonsters(ELITE_STRIKE.windup - 0.05);
  assert.deepEqual(hit.hits, []);
  hit.updateMonsters(0.06);
  assert.deepEqual(hit.hits, [{damage: hit.m.dmg, target: hit.m}]);
  hit.updateMonsters(0.05);
  assert.equal(hit.hits.length, 1);
  const dodge = make();
  dodge.updateMonsters(0.1);
  dodge.session.player = {...player, x: 100 + ELITE_STRIKE.radius + 1};
  dodge.updateMonsters(ELITE_STRIKE.windup);
  assert.equal(dodge.hits.length, 0);
  assert.equal(dodge.m.eliteWindup, 0);
});

test('roster cancels warning on legitimate stun, death, suppression and respawn; stale scopes cannot reapply', () => {
  const roster = createMonsterRoster(createCpuArena(2048), 1);
  const m = roster.attach(elite());
  const action = roster.actions(m);
  let start = monsterTurn(m, player, 0.1, rng, blocked);
  assert.equal(action.worldTurn(start, collision), true);
  assert.equal(m.eliteWindup, ELITE_STRIKE.windup);
  assert.equal(action.rewrite(1, false), true);
  assert.equal(m.eliteWindup, 0);
  assert.equal(roster.consumeStun(m, 1), true);
  start = monsterTurn(m, player, 0.1, rng, blocked);
  assert.equal(action.worldTurn(start, collision), true);
  assert.equal(action.finishHit(null, 0.4, null), true);
  assert.equal(m.eliteWindup, 0);
  roster.consumeStun(m, 0.4);
  start = monsterTurn(m, player, 0.1, rng, blocked);
  action.worldTurn(start, collision);
  assert.equal(roster.defeat(m, false), true);
  assert.equal(m.eliteWindup, 0);
  assert.equal(action.worldTurn(start, collision), false);
  assert.equal(roster.advanceLife(m, 17, false, true).outcome, 'respawned');
  assert.equal(m.eliteWindup, 0);
  assert.equal(m.hp, m.maxHp);
  assert.equal(roster.actions(m).worldTurn(start, collision), true);
  assert.equal(roster.advanceLife(m, 0.1, true, true).outcome, 'suppressed');
  assert.equal(m.eliteWindup, 0);
});
