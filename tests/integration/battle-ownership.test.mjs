import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';

const load = async (path) => (await runnerImport(resolve(path), { configFile: false })).module;
const { createCpuArena } = await load('src/memory/index.ts');
const { createMonsterRoster, MONSTER_NUMERIC_FIELDS } = await load('src/characters/index.ts');
const {
  createProjectileRoster,
  PROJECTILE_NUMERIC_FIELDS,
  swordDamage,
  inSwordArc,
  selectSwordTargets,
  steerFlight,
} = await load('src/combat/index.ts');
const { createEntities } = await load('src/application/sessions/entities.ts');

const monster = (over = {}) => ({
  x: 10,
  y: 20,
  hp: 30,
  attackCd: 0,
  hurtT: 0,
  flashT: 0,
  animT: 0,
  targetX: 10,
  targetY: 20,
  ...over,
});
const shot = (over = {}) => ({
  x: 4,
  y: 6,
  vx: 30,
  vy: 0,
  life: 1,
  trail: 0.2,
  owner: 'player',
  kind: 'fireball',
  ...over,
});
const monsterBytes = (capacity) => capacity * (16 + 8 * MONSTER_NUMERIC_FIELDS.length);
const shotBytes = (capacity) => capacity * (16 + 8 * PROJECTILE_NUMERIC_FIELDS.length);

function monsterRoster(capacity) {
  const arena = createCpuArena(monsterBytes(capacity) + 64);
  return { arena, roster: createMonsterRoster(arena, capacity) };
}
function shotRoster(capacity) {
  const arena = createCpuArena(shotBytes(capacity) + 64);
  return { arena, roster: createProjectileRoster(arena, capacity) };
}

test('monster roster keeps two games isolated even on the same slot index', () => {
  const a = monsterRoster(1);
  const b = monsterRoster(1);
  const first = a.roster.attach(monster({ x: 1, hp: 30 }));
  const second = b.roster.attach(monster({ x: 2, hp: 60 }));
  assert.throws(() => { first.x = 11; }, TypeError);
  assert.throws(() => { second.x = 22; }, TypeError);
  const move = { moveWithCollision(point, dx) { point.x += dx; } };
  a.roster.actions(first).finishHit({ dx: 10, dy: 0 }, null, move);
  b.roster.actions(second).finishHit({ dx: 20, dy: 0 }, null, move);
  assert.equal(first.x, 11);
  assert.equal(second.x, 22);
  assert.equal(a.roster.damage(first, 5).hp, 25);
  assert.equal(b.roster.damage(second, 5).hp, 55);
  assert.equal(a.roster.release(first), true);
  assert.equal(b.roster.has(second), true);
  assert.equal(second.x, 22);
  a.arena.reset();
  assert.equal(a.roster.size(), 0);
  assert.equal(b.roster.damage(second, 5).hp, 50);
});

test('monster slots recycle with a new generation and stale references stay detached', () => {
  const { roster } = monsterRoster(1);
  const old = roster.attach(monster({ x: 3, hp: 12 }));
  assert.throws(() => { old.x = 4; }, TypeError);
  roster.sync([]);
  assert.equal(roster.has(old), false);
  assert.equal(roster.damage(old, 4), null);
  assert.equal(old.hp, 12);
  const next = roster.attach(monster({ x: 70, hp: 40 }));
  assert.equal(roster.has(next), true);
  assert.equal(roster.size(), 1);
  old.x = 999;
  old.hp = 1;
  assert.equal(next.x, 70);
  assert.equal(next.hp, 40);
  assert.equal(roster.damage(old, 5), null);
  assert.equal(next.hp, 40);
  assert.equal(roster.damage(next, 5).hp, 35);
  assert.equal(old.hp, 1);
});

test('monster roster reports capacity exhaustion without overwriting live slots', () => {
  const { roster } = monsterRoster(1);
  const live = roster.attach(monster({ hp: 25 }));
  assert.throws(() => roster.attach(monster({ hp: 99 })), /capacity exceeded/);
  assert.equal(live.hp, 25);
  assert.equal(roster.size(), 1);
  assert.equal(roster.release(live), true);
  const replacement = roster.attach(monster({ hp: 99 }));
  assert.equal(replacement.hp, 99);
  assert.equal(live.hp, 25);
  assert.equal(roster.damage(live, 10), null);
  assert.equal(replacement.hp, 99);
});

test('monster roster sync keeps world and dungeon lists and releases the rest', () => {
  const { roster } = monsterRoster(3);
  const world = monster({ hp: 10 });
  const dungeon = monster({ hp: 20 });
  const gone = monster({ hp: 30 });
  roster.sync([world], [gone, dungeon]);
  assert.equal(roster.size(), 3);
  roster.sync([world], [dungeon]);
  assert.equal(roster.size(), 2);
  assert.equal(roster.has(gone), false);
  assert.equal(gone.hp, 30);
  assert.equal(roster.has(world), true);
  assert.equal(roster.has(dungeon), true);
  roster.releaseAll();
  assert.equal(roster.size(), 0);
  assert.equal(world.hp, 10);
  assert.equal(dungeon.hp, 20);
  world.hp = 1;
  assert.equal(world.hp, 1);
});

test('monster damage command reports lethality and rejects repeated or invalid damage', () => {
  const { roster } = monsterRoster(1);
  const m = roster.attach(monster({ hp: 10 }));
  assert.deepEqual(roster.damage(m, 4), { damage: 4, hp: 6, lethal: false });
  assert.deepEqual(roster.damage(m, 6), { damage: 6, hp: 0, lethal: true });
  assert.equal(roster.damage(m, 2), null);
  assert.equal(roster.damage(m, 0), null);
  assert.equal(roster.damage(m, Number.NaN), null);
  assert.equal(roster.damage(monster(), 3), null);
  assert.equal(m.hp, 0);
});

test('projectile roster recycles slots, enforces the cap and isolates stale handles', () => {
  const a = shotRoster(1);
  const b = shotRoster(1);
  const first = a.roster.attach(shot({ x: 4, vx: 30 }));
  const other = b.roster.attach(shot({ x: 5, vx: 31 }));
  assert.throws(() => { first.x += 2; }, TypeError);
  a.roster.contact(first, 6, first.y);
  assert.equal(first.x, 6);
  assert.equal(other.x, 5);
  assert.throws(() => a.roster.attach(shot()), /capacity exceeded/);
  a.roster.sync([]);
  assert.equal(a.roster.has(first), false);
  assert.equal(first.x, 6);
  assert.equal(first.life, 1);
  const next = a.roster.attach(shot({ x: 80, life: 0.5 }));
  assert.equal(Reflect.set(first, 'x', 123), false);
  assert.equal(Reflect.set(first, 'life', 99), false);
  assert.deepEqual([first.x, first.life], [6, 1]);
  assert.equal(next.x, 80);
  assert.equal(next.life, 0.5);
  a.roster.contact(next, next.x, 42);
  assert.equal(next.y, 42);
  assert.equal(other.y, 6);
  b.roster.releaseAll();
  assert.equal(b.roster.size(), 0);
  assert.equal(next.y, 42);
});

test('projectile roster sync releases landed shots while keeping active ones', () => {
  const { roster } = shotRoster(2);
  const kept = shot({ x: 1 });
  const landed = shot({ x: 2 });
  roster.sync([kept, landed]);
  assert.equal(roster.size(), 2);
  roster.advance(landed, 1);
  roster.contact(landed, 9, landed.y);
  roster.sync([kept]);
  assert.equal(roster.size(), 1);
  assert.equal(roster.has(landed), false);
  assert.equal(landed.x, 9);
  assert.equal(landed.life, 0);
  assert.equal(Reflect.set(landed, 'x', 500), false);
  assert.equal(landed.x, 9);
  assert.equal(kept.x, 1);
});

test('sword damage and arc selection stay pure domain rules', () => {
  assert.equal(swordDamage(6, 1, false), 6);
  assert.equal(swordDamage(6, 1.15, false), 7);
  assert.equal(swordDamage(6, 1.7, false), 10);
  assert.equal(swordDamage(6, 1.7, true), 15);
  assert.equal(swordDamage(0, 1, false), 1);
  assert.equal(swordDamage(5, 1, true), 8);
  const strike = { x: 100, y: 100, aimX: 1, aimY: 0, range: 44, dot: 0.05 };
  const front = { x: 130, centerY: 90, boss: false };
  const behind = { x: 70, centerY: 90, boss: false, dead: false };
  const closeBehind = { x: 88, centerY: 90, boss: false };
  const dead = { x: 120, centerY: 90, boss: false, dead: true };
  const bossOut = { x: 154, centerY: 90, boss: true };
  const bossClose = { x: 78, centerY: 90, boss: true };
  assert.equal(inSwordArc(strike, front), true);
  assert.equal(inSwordArc(strike, behind), false);
  assert.equal(inSwordArc(strike, closeBehind), true);
  assert.equal(inSwordArc(strike, dead), false);
  assert.equal(inSwordArc(strike, bossOut), true);
  assert.equal(inSwordArc(strike, bossClose), true);
  const list = [dead, behind, front, bossClose, bossOut];
  assert.deepEqual(
    selectSwordTargets(strike, list, (v) => v),
    [front, bossClose, bossOut],
  );
});

test('homing steering keeps speed and turns toward the target', () => {
  const still = { vx: 30, vy: 0 };
  const same = steerFlight(still, { x: 0, y: 0 }, { x: 100, y: 0 }, 0.1);
  assert.deepEqual(same, { vx: 30, vy: 0 });
  const steered = steerFlight(still, { x: 0, y: 0 }, { x: 0, y: 100 }, 0.1);
  assert.ok(steered.vx > 0 && steered.vy > 0);
  assert.ok(Math.abs(Math.hypot(steered.vx, steered.vy) - 30) < 1e-9);
  assert.ok(steered.vy > steered.vx);
  const full = steerFlight(still, { x: 0, y: 0 }, { x: 0, y: 100 }, 10);
  assert.ok(Math.abs(full.vx) < 1e-9);
  assert.ok(Math.abs(full.vy - 30) < 1e-9);
  assert.deepEqual(still, { vx: 30, vy: 0 });
});

test('createEntities adapter stays compatible and exposes only commands and counts', () => {
  const arena = createCpuArena(monsterBytes(1024) + shotBytes(1024) + 64);
  const first = createEntities(arena);
  const second = createEntities(createCpuArena(monsterBytes(1024) + shotBytes(1024) + 64));
  const m = first.monster(monster({ hp: 15, x: 55 }));
  const dungeon = monster({ hp: 18 });
  const p = first.projectile(shot({ x: 3, vx: 77 }));
  const other = second.monster(monster({ hp: 50, x: 66 }));
  assert.throws(() => { m.x = 44; }, TypeError);
  assert.throws(() => { other.hp = 1; }, TypeError);
  assert.throws(() => { p.vx = 1; }, TypeError);
  assert.equal(m.x, 55);
  assert.equal(other.x, 66);
  assert.equal(p.vx, 77);
  assert.equal(first.monsterCount(), 1);
  assert.equal(first.projectileCount(), 1);
  assert.equal(first.monsterTracked(m), true);
  assert.deepEqual(first.damageMonster(m, 5), { damage: 5, hp: 10, lethal: false });
  assert.equal(m.hp, 10);
  first.sync([m], [p], [dungeon]);
  assert.equal(first.monsterCount(), 2);
  first.sync([m], []);
  assert.equal(first.monsterCount(), 1);
  assert.equal(first.projectileCount(), 0);
  assert.equal(dungeon.hp, 18);
  assert.equal(p.x, 3);
  assert.equal(Reflect.set(p, 'x', 999), false);
  assert.equal(p.x, 3);
  dungeon.x = 888;
  assert.equal(m.x, 55);
  assert.equal(first.monsterTracked(dungeon), false);
  assert.equal(first.projectileTracked(p), false);
  first.dispose();
  assert.equal(first.monsterCount(), 0);
  assert.equal(first.projectileCount(), 0);
  assert.equal(m.x, 55);
  assert.equal(second.damageMonster(other, 5).hp, 45);
  assert.equal('rows' in first, false);
  assert.equal('columns' in first, false);
  assert.equal('handle' in first, false);
});

test('createEntities enforces the fixed session capacity and then recycles', () => {
  const arena = createCpuArena(monsterBytes(1024) + shotBytes(1024) + 64);
  const entities = createEntities(arena);
  const world = [];
  for (let i = 0; i < 1024; i++) world.push(entities.monster(monster({ hp: 10 + i })));
  assert.equal(entities.monsterCount(), 1024);
  assert.throws(() => entities.monster(monster({ hp: 1 })), /capacity exceeded/);
  assert.equal(world[1023].hp, 1033);
  const released = world.shift();
  entities.sync(world, []);
  assert.equal(entities.monsterCount(), 1023);
  const replacement = entities.monster(monster({ hp: 7 }));
  assert.equal(replacement.hp, 7);
  assert.equal(released.hp, 10);
  released.hp = 404;
  assert.equal(replacement.hp, 7);
});

test('the same object may change pools only after its owner has detached it', () => {
  for (const [factory, make] of [
    [monsterRoster, monster],
    [shotRoster, shot],
  ]) {
    const a = factory(1).roster,
      b = factory(1).roster;
    const original = a.attach(make());
    assert.throws(() => b.attach(original), /another pool/);
    assert.equal(b.size(), 0);
    a.releaseAll();
    if (factory === shotRoster) {
      assert.equal(Reflect.set(original, 'x', 71), false);
      assert.throws(() => b.attach(original));
      const replacement = a.attach(make());
      const copy = b.attach({ ...original, x: 71 });
      assert.equal(copy.x, 71);
      assert.equal(a.contact(original, 71, 0), null);
      assert.equal(b.contact(original, 71, 0), null);
      assert.throws(() => { replacement.x = 31; }, TypeError);
      continue;
    }
    original.x = 71;
    b.attach(original);
    const replacement = a.attach(make());
    assert.throws(() => { replacement.x = 31; }, TypeError);
    assert.equal(original.x, 71);
  }
});

test('expired or dead monsters receive neither damage nor presentation side effects', async () => {
  const { createInjuryAndLoot } = await load('src/application/sessions/injuryAndLoot.ts');
  const entities = createEntities(createCpuArena(256 * 1024));
  const { damageMonster } = createInjuryAndLoot({ entities });
  const target = entities.monster(monster());
  entities.dispose();
  const next = entities.monster(monster({ dead: true }));
  for (const m of [target, next]) {
    assert.equal(damageMonster(m, 5, 'fire'), null);
    assert.deepEqual([m.hp, m.hurtT, m.flashT], [30, 0, 0]);
  }
});

test('guidance belongs to one enrollment, even when the identical target is reattached', () => {
  let generation = 7;
  const a = createEntities(createCpuArena(192 * 1024), () => generation);
  const b = createEntities(createCpuArena(192 * 1024));
  const target = a.monster(monster());
  const retained = a.projectile(shot({ target }));
  const other = b.projectile(shot({ target }));
  const actions = a.monsterActions(target);
  assert.equal(a.guidedTarget(retained), target);
  assert.equal(b.guidedTarget(other), null);
  a.releaseMonster(target);
  assert.equal(a.guidedTarget(retained), null);
  const next = a.monster(monster({ x: 80 }));
  assert.equal(a.guidedTarget(retained), null);
  a.releaseMonster(next);
  a.monster(target);
  assert.notEqual(a.monsterActions(target), actions);
  assert.equal(a.guidedTarget(retained), null);
  assert.equal(actions.receiveHit({ hurtT: 1, flashT: 1, crit: true }), false);
  const fresh = a.projectile(shot({ target }));
  assert.equal(a.guidedTarget(fresh), target);
  generation++;
  assert.equal(a.currentShot(fresh), false);
  a.dispose();
  b.dispose();
});

test('incoming foreign, frozen, oversized and partially bindable rows cannot evict current enrollments', () => {
  for (const [make, row, fields] of [[monsterRoster, monster, MONSTER_NUMERIC_FIELDS],
    [shotRoster, shot, PROJECTILE_NUMERIC_FIELDS]]) {
    const a = make(1).roster, b = make(1).roster;
    const live = a.attach(row()), other = b.attach(row());
    const before = { ...live }, actions = a.actions?.(live);
    assert.throws(() => fields.splice(0, 1), TypeError);
    for (const input of [[other], [Object.freeze(row())], [row(), row()],
      [Object.defineProperty(row(), 'y', { configurable: false })]]) {
      assert.throws(() => a.sync(input));
      assert.equal(a.size(), 1);
      assert.equal(a.has(live) && b.has(other), true);
      assert.deepEqual({ ...live }, before);
      assert.equal(a.actions?.(live), actions);
    }
    a.release(live);
    const broken = new Proxy(row(), { defineProperty(target, key, d) {
      if (key === 'y' && d.get) throw Error('binding failed');
      return Reflect.defineProperty(target, key, d);
    } });
    const original = Object.getOwnPropertyDescriptors(broken);
    assert.throws(() => a.attach(broken), /binding failed/);
    assert.deepEqual(Object.getOwnPropertyDescriptors(broken), original);
    assert.throws(() => a.attach(Object.freeze(row())), TypeError);
    const next = a.attach(row());
    for (const key of fields) assert.equal(Reflect.set(next, key, 777), false);
  }
});

test('movement refuses invalid positions before updating any field, including cooldowns', () => {
  const { roster } = monsterRoster(1);
  const m = roster.attach(monster({ idleT: 2, dir: 'up' }));
  const cmd = roster.actions(m), before = { ...m };
  const state = { idleT: 5, attackCd: 1, targetX: 3, targetY: 6, attackT: 1, dir: 'left' };
  const step = { vx: 3, vy: 4, animation: 1, radius: 4 };
  for (const y of [NaN, Infinity]) {
    const collision = { moveWithCollision(point) { point.y = y; } };
    assert.equal(cmd.worldTurn({ state, step }, collision), false);
    assert.deepEqual({ ...m }, before);
    assert.equal(cmd.dungeonTurn({ kind: 'walk', dx: 1, dy: 1, attackCd: 8 }, 1, collision), false);
    assert.deepEqual({ ...m }, before);
  }
  assert.ok(cmd.worldTurn({ state, step }, { moveWithCollision(p) { p.x++; } }));
  assert.equal(m.attackCd, 1);
  assert.equal(m.x, before.x + 1);
});
