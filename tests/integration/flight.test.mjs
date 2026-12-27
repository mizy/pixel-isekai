import { bindFlight } from '../integration/test-flight.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';

const load = async (path) => (await runnerImport(resolve(path), { configFile: false })).module;
const { createCpuArena } = await load('src/memory/index.ts');
const {
  createProjectileRoster,
  createProjectileSweep,
  PROJECTILE_NUMERIC_FIELDS,
  FLIGHT_TRAIL_RESET,
  steerFlight,
  stepFlight,
} = await load('src/combat/index.ts');
const { createEntities } = await load('src/application/sessions/entities.ts');

const shotBytes = (capacity) => capacity * (16 + 8 * PROJECTILE_NUMERIC_FIELDS.length);
function shotRoster(capacity) {
  const arena = createCpuArena(shotBytes(capacity) + 64);
  return { arena, roster: createProjectileRoster(arena, capacity) };
}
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
const numbers = (pr) => [pr.x, pr.y, pr.vx, pr.vy, pr.life, pr.trail];

test('stepFlight is pure and keeps the original life, move, trail order', () => {
  const state = { x: 1, y: 2, vx: 3, vy: 4, life: 1, trail: 0.1 };
  const step = stepFlight(state, 0.125, null);
  assert.deepEqual(state, { x: 1, y: 2, vx: 3, vy: 4, life: 1, trail: 0.1 });
  assert.equal(Object.isFrozen(step), true);
  assert.deepEqual(step.from, { x: 1, y: 2 });
  assert.equal(step.to.x, 1 + 3 * 0.125);
  assert.equal(step.to.y, 2 + 4 * 0.125);
  assert.equal(step.life, 0.875);
  assert.equal(step.trail, FLIGHT_TRAIL_RESET);
  assert.equal(step.trailTick, true);
  const calm = stepFlight({ ...state, trail: 0.5 }, 0.125, null);
  assert.equal(calm.trailTick, false);
  assert.equal(calm.trail, 0.375);
  const dead = stepFlight({ ...state, life: 0.1 }, 0.125, null);
  assert.equal(dead.life, 0.1 - 0.125);
  assert.equal(dead.to.x, state.x + state.vx * 0.125);
});

test('advance integrates life, position and trail ticks on the enrolled shot', () => {
  const { roster } = shotRoster(2);
  const pr = roster.attach(shot({ x: 4, y: 6, vx: 30, vy: 0, life: 1, trail: 0.25 }));
  const first = roster.advance(pr, 0.125, null);
  assert.deepEqual(first.from, { x: 4, y: 6 });
  assert.deepEqual(first.to, { x: 7.75, y: 6 });
  assert.deepEqual(first.velocity, { vx: 30, vy: 0 });
  assert.equal(first.life, 0.875);
  assert.equal(first.trailTick, false);
  assert.equal(first.exhausted, false);
  assert.equal(Object.isFrozen(first), true);
  assert.deepEqual(numbers(pr), [7.75, 6, 30, 0, 0.875, 0.125]);
  const second = roster.advance(pr, 0.125, null);
  assert.equal(second.trailTick, true);
  assert.equal(second.trail, FLIGHT_TRAIL_RESET);
  assert.equal(second.exhausted, false);
  assert.deepEqual(numbers(pr), [11.5, 6, 30, 0, 0.75, 0.03]);
  const last = roster.advance(pr, 2, null);
  assert.equal(last.exhausted, true);
  assert.equal(last.to.x, 11.5 + 30 * 2);
  assert.equal(pr.x, last.to.x);
});

test('advance steers only when a homing target point is injected', () => {
  const { roster } = shotRoster(2);
  const plain = roster.attach(shot({ x: 0, y: 0, vx: 30, vy: 0 }));
  const straight = roster.advance(plain, 0.1, null);
  assert.deepEqual(straight.velocity, { vx: 30, vy: 0 });
  assert.deepEqual(plain.vx, 30);
  const homing = roster.attach(shot({ x: 0, y: 0, vx: 30, vy: 0 }));
  const toward = { x: 0, y: 100 };
  const expected = steerFlight({ vx: 30, vy: 0 }, { x: 0, y: 0 }, toward, 0.1);
  const steered = roster.advance(homing, 0.1, toward);
  assert.deepEqual(steered.velocity, expected);
  assert.equal(homing.vx, expected.vx);
  assert.equal(homing.vy, expected.vy);
  assert.ok(Math.abs(Math.hypot(homing.vx, homing.vy) - 30) < 1e-9);
  assert.deepEqual(toward, { x: 0, y: 100 });
});

test('advance matches the legacy inline flight order step for step', () => {
  const { roster } = shotRoster(1);
  const target = { x: 100, y: 50, dead: false };
  const centerY = (m) => m.y - 8;
  const original = shot({ x: 12.5, y: -3.25, vx: 205, vy: -30, life: 1.15, trail: 0.2 });
  original.target = target;
  const bound = roster.attach(shot({ x: 12.5, y: -3.25, vx: 205, vy: -30, life: 1.15, trail: 0.2 }));
  const dt = 1 / 60;
  for (let i = 0; i < 40; i++) {
    target.x += 1.7;
    target.y -= 0.3;
    // legacy loop body as written before the roster owned the numeric columns
    original.life -= dt;
    const toward =
      original.target && !original.target.dead ? { x: original.target.x, y: centerY(original.target) } : null;
    if (toward) {
      const steered = steerFlight({ vx: original.vx, vy: original.vy }, original, toward, dt);
      original.vx = steered.vx;
      original.vy = steered.vy;
    }
    const legacyFrom = { x: original.x, y: original.y };
    original.x += original.vx * dt;
    original.y += original.vy * dt;
    original.trail -= dt;
    let legacyTick = false;
    if (original.trail <= 0) {
      original.trail = 0.03;
      legacyTick = true;
    }
    const step = roster.advance(bound, dt, toward);
    assert.equal(step.trailTick, legacyTick);
    assert.equal(bound.x, original.x);
    assert.equal(bound.y, original.y);
    assert.equal(bound.vx, original.vx);
    assert.equal(bound.vy, original.vy);
    assert.equal(bound.life, original.life);
    assert.equal(bound.trail, original.trail);
    assert.equal(step.from.x, legacyFrom.x);
    assert.equal(step.from.y, legacyFrom.y);
  }
});

test('advance rejects invalid steps without touching the shot', () => {
  const { roster } = shotRoster(1);
  const pr = roster.attach(shot({ x: 4, y: 6, vx: 30, vy: 0, life: 1, trail: 0.2 }));
  const before = numbers(pr);
  assert.equal(roster.advance(pr, Number.NaN, null), null);
  assert.equal(roster.advance(pr, -0.125, null), null);
  assert.equal(roster.advance(pr, Infinity, null), null);
  assert.equal(roster.advance(pr, 0.125, { x: Number.NaN, y: 0 }), null);
  assert.equal(roster.advance(pr, 0.125, { x: 0, y: Infinity }), null);
  assert.deepEqual(numbers(pr), before);
});

test('contact moves only the hit point and rejects non-finite coordinates', () => {
  const { roster } = shotRoster(1);
  const pr = roster.attach(shot({ x: 4, y: 6, vx: 30, vy: -12, life: 0.75, trail: 0.05 }));
  const point = roster.contact(pr, 10.5, 2.25);
  assert.deepEqual(point, { x: 10.5, y: 2.25 });
  assert.equal(Object.isFrozen(point), true);
  assert.deepEqual([pr.x, pr.y], [10.5, 2.25]);
  assert.deepEqual([pr.vx, pr.vy, pr.life, pr.trail], [30, -12, 0.75, 0.05]);
  assert.equal(roster.contact(pr, Number.NaN, 2), null);
  assert.equal(roster.contact(pr, 2, Infinity), null);
  assert.deepEqual([pr.x, pr.y], [10.5, 2.25]);
  const next = roster.advance(pr, 0.125, null);
  assert.equal(next.from.x, 10.5);
  assert.equal(next.to.x, 10.5 + 30 * 0.125);
  assert.equal(pr.x, next.to.x);
});

test('sweep contact resolves the actor hit and the roster stores the contact point', () => {
  const { roster } = shotRoster(1);
  const sweep = createProjectileSweep((m) => m.id);
  const monster = { id: 7, x: 20, y: 14, dead: false, kind: 'slime' };
  sweep.index([monster]);
  const pr = roster.attach(shot({ x: 4, y: 6, vx: 30, vy: 0, life: 1, trail: 0.2 }));
  const step = roster.advance(pr, 0.5, null);
  assert.equal(step.to.x, 19);
  const hit = sweep.trace(
    step.from,
    step.to,
    null,
    (id) => id === 7,
    () => false,
  );
  assert.equal(hit?.kind, 'actor');
  assert.equal(hit.id, 7);
  const saved = roster.contact(pr, hit.x, hit.y);
  assert.deepEqual(saved, { x: hit.x, y: hit.y });
  assert.ok(pr.x > 4 && pr.x < 19);
  assert.equal(pr.y, 6);
  assert.equal(pr.vx, 30);
});

test('expired, released and unenrolled shots are rejected with no writes', () => {
  const { roster } = shotRoster(1);
  const pr = roster.attach(shot({ x: 4, y: 6, vx: 30, vy: 0, life: 1, trail: 0.2 }));
  roster.sync([]);
  assert.equal(roster.has(pr), false);
  const before = numbers(pr);
  assert.equal(roster.advance(pr, 0.125, { x: 0, y: 0 }), null);
  assert.equal(roster.contact(pr, 50, 60), null);
  assert.deepEqual(numbers(pr), before);
  assert.equal(Reflect.set(pr, 'x', 999), false);
  assert.deepEqual(numbers(pr), before);
  const loose = shot({ x: 3, y: 5 });
  assert.equal(roster.advance(loose, 0.125, null), null);
  assert.equal(roster.contact(loose, 1, 2), null);
  assert.deepEqual(numbers(loose), [3, 5, 30, 0, 1, 0.2]);
});

test('arena reset rejects the old handles and slot reuse cannot redirect stale commands', () => {
  const single = shotRoster(1);
  const old = single.roster.attach(shot({ x: 1, y: 2, vx: 10 }));
  single.roster.sync([]);
  const next = single.roster.attach(shot({ x: 80, y: 90, vx: 30, vy: 0, life: 0.5, trail: 0.175 }));
  assert.equal(single.roster.advance(old, 0.125, { x: 0, y: 0 }), null);
  assert.equal(single.roster.contact(old, 500, 600), null);
  assert.deepEqual(numbers(next), [80, 90, 30, 0, 0.5, 0.175]);
  assert.ok(single.roster.advance(next, 0.125, null));
  const reset = shotRoster(1);
  const held = reset.roster.attach(shot());
  reset.arena.reset();
  assert.equal(reset.roster.has(held), false);
  assert.equal(reset.roster.size(), 0);
  assert.equal(reset.roster.advance(held, 0.125, null), null);
  assert.equal(reset.roster.contact(held, 3, 4), null);
});

test('two rosters in one frame keep their own shots isolated', () => {
  const a = shotRoster(1);
  const b = shotRoster(1);
  const pa = a.roster.attach(shot({ x: 4, y: 6, vx: 30, vy: 0, life: 1, trail: 0.2 }));
  const pb = b.roster.attach(shot({ x: 40, y: 60, vx: 0, vy: 10, life: 0.5, trail: 0.05 }));
  a.roster.advance(pa, 0.125, null);
  b.roster.contact(pb, 7, 8);
  assert.deepEqual([pa.x, pa.y], [7.75, 6]);
  assert.deepEqual([pb.x, pb.y], [7, 8]);
  assert.deepEqual([pb.vx, pb.vy, pb.life, pb.trail], [0, 10, 0.5, 0.05]);
});

test('entities forwards advance and contact commands then rejects after sync and dispose', () => {
  const entities = createEntities(createCpuArena(256 * 1024));
  const pr = entities.projectile(shot({ x: 4, y: 6, vx: 30, vy: 0, life: 1, trail: 0.2 }));
  assert.equal(entities.projectileTracked(pr), true);
  const step = entities.advanceProjectile(pr, 0.125, null);
  assert.equal(step.to.x, 7.75);
  assert.equal(pr.x, 7.75);
  assert.deepEqual(entities.contactProjectile(pr, 9, 10), { x: 9, y: 10 });
  assert.equal(pr.x, 9);
  assert.equal(entities.projectileCount(), 1);
  entities.sync([], []);
  assert.equal(entities.projectileCount(), 0);
  assert.equal(entities.projectileTracked(pr), false);
  assert.equal(entities.advanceProjectile(pr, 0.125, null), null);
  assert.equal(entities.contactProjectile(pr, 1, 2), null);
  assert.equal(pr.x, 9);
  const other = entities.projectile(shot({ x: 1, y: 1 }));
  entities.dispose();
  assert.equal(entities.projectileCount(), 0);
  assert.equal(entities.advanceProjectile(other, 0.125, null), null);
  assert.equal(entities.contactProjectile(other, 1, 2), null);
  assert.equal(entities.advanceProjectile(shot(), 0.125, null), null);
  assert.equal('rows' in entities, false);
  assert.equal('advance' in entities, false);
});

test('session skips stale shots and settles a final-step hit at first contact only once', async () => {
  const { createAttackResolution } = await load('src/application/sessions/attackResolution.ts');
  const entities = createEntities(createCpuArena(256 * 1024));
  const stale = entities.projectile(shot({ trail: 0 }));
  entities.sync([], []);
  const live = entities.projectile(shot({ life: 0.5, vx: 100, trail: 0.6 }));
  const target = entities.monster({ x: 40, y: 14, dead: false });
  const calls = [];
  const session = {
    entities,
    projectiles: [stale, live],
    activeMonsters: () => [target],
    activeCollision: () => ({ isSolidAt: () => false }),
    combatEvents: { resolveFire: (pr, m, where, amount) => calls.push([pr, m, where, amount]) },
    fireballDamage: () => 12,
    burst: (x, y) => calls.push([x, y]),
    audio: { play: (name) => calls.push(name) },
  };
  bindFlight(session);
  const { updateProjectiles } = createAttackResolution(session);
  updateProjectiles(0.5);
  updateProjectiles(0.5);
  assert.deepEqual(session.projectiles, []);
  assert.deepEqual(calls, [[live, target, { x: 26, y: 6 }, 12], [26, 6], 'explode']);
  assert.equal(live.x, 26);
  assert.equal(stale.x, 4);
});

test('inherited defaults, accessors and malformed rows cannot partially enroll a volley', () => {
  const { roster } = shotRoster(3);
  const original = roster.attach(shot());
  const entities = createEntities(createCpuArena(192 * 1024));
  const defaults = { owner: 'player', dmg: 7, element: 'fire' };
  const inherited = Object.assign(Object.create(defaults), numbersOnly());
  let reads = 0;
  function numbersOnly() { return { x: 4, y: 6, vx: 30, vy: 0, life: 1, trail: 0 }; }
  for (const invalid of [inherited, shot({ dmg: { valueOf: () => 91 } }),
    { ...shot(), get target() { reads++; return {}; } }, shot({ life: '1' })]) {
    const good = shot({ dmg: 7 });
    assert.throws(() => roster.attach(invalid), TypeError);
    assert.throws(() => roster.sync([good, invalid]), TypeError);
    assert.ok(roster.has(original));
    assert.equal(roster.size(), 1);
    assert.throws(() => entities.spawnProjectiles(2, i => i ? invalid : good), TypeError);
    assert.equal(entities.projectileCount(), 0);
    assert.equal(Object.isFrozen(good), false);
  }
  assert.equal(reads, 0);
  const input = { ...numbersOnly(), ...defaults };
  const [live] = entities.spawnProjectiles(1, () => input);
  defaults.owner = input.owner = 'enemy';
  defaults.dmg = input.dmg = 91;
  assert.deepEqual([live.owner, live.element, live.dmg], ['player', 'fire', 7]);
  assert.equal(Reflect.set(live, 'dmg', 91), false);
  assert.equal(entities.projectileCount(), 1);
  roster.releaseAll();
  entities.dispose();
});

test('遗迹石侍石片仅可由敌方登记，不与光弹或玩家火球混用',()=>{
  const {roster}=shotRoster(2);
  assert.throws(()=>roster.attach(shot({kind:'shard'})),/Invalid projectile/);
  assert.throws(()=>roster.attach(shot({kind:'shard',owner:undefined})),/Invalid projectile/);
  const pair=[-19,19].map(y=>roster.attach(shot({kind:'shard',owner:'enemy',y})));
  assert.deepEqual(pair.map(p=>[p.kind,p.owner,p.y]),[['shard','enemy',-19],['shard','enemy',19]]);
});
