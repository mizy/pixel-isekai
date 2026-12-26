import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const { createMonsterRoster } = await load('characters');
const { createCpuArena } = await load('memory');
const { createCombat, createCasting } = await load('combat');
const { createTargetGrid } = await load('world');
const { ACTIVE_SKILLS, ACTIVE_SKILL_BY_ID, DEFAULT_SKILL_SLOTS, SPELL_EFFECTS } = await load('data');
const { createParticleCloud } = await load('effects');

test('aliases cannot alter actions, life or a private column, even when re-enrolled elsewhere', () => {
  const arena = createCpuArena(1024);
  const a = createMonsterRoster(arena, 1), b = createMonsterRoster(createCpuArena(1024), 1);
  const flags = { p2: false, p3: false };
  const m = { hp: 20, dead: false, x: 3, y: 3, bossSummoned: flags };
  const view = a.attach(m);
  const before = a.actions(m);
  flags.p2 = true;
  for (const ref of [m, view]) {
    assert.equal(Object.isFrozen(ref), true);
    assert.throws(() => { ref.dead = true; }, TypeError);
    assert.throws(() => { ref.bossSummoned.p2 = true; }, TypeError);
    assert.equal(Reflect.deleteProperty(ref, 'hp'), false);
    assert.equal(Reflect.defineProperty(ref, 'hp', { value: 999 }), false);
    assert.equal(ref.bossSummoned.p2, false);
    assert.equal(a.actions(ref), before);
  }
  assert.equal(a.damage(m, 1).hp, 19);
  assert.equal(view.hp, 19);
  assert.throws(() => b.attach(m));
  assert.equal(a.release(view), true);
  assert.equal(a.id(m), 0);
  m.hp = 25;
  b.attach(view);
  a.attach({ hp: 77 });
  assert.equal(before.rewrite(10, false), false);
  assert.equal(a.damage(m, 1), null);
  assert.equal(b.damage(view, 1).hp, 24);
  assert.equal(b.release(m), true);
  a.sync([m]);
  assert.ok(a.id(m) > 1);
  arena.reset();
  assert.equal(a.id(view), 0);
  assert.equal(a.actions(m), null);
  assert.throws(() => a.attach(m));
});

test('only a committed hit or explicit cancellation consumes the projectile', () => {
  const shot = {}, m = {}, p = { x: 0, y: 0 }, delivered = [], nested = [];
  let n = 0;
  const c = createCombat({
    tick: () => 6, identify: () => 7,
    damage(_, amount) {
      nested.push(c.resolveFire(shot, m, p, 9));
      if (++n === 1) throw Error('rejected');
      return n === 2 ? null : amount;
    },
  });
  c.events.onHit(e => delivered.push(e.damage));
  const fire = () => c.resolveFire(shot, m, p, 4);
  assert.throws(fire, /rejected/);
  assert.equal(fire(), false);
  assert.equal(fire(), true);
  assert.equal(fire(), false);
  const cancelled = {};
  c.cancel(cancelled);
  assert.equal(c.resolveFire(cancelled, m, p, 4), false);
  assert.deepEqual(delivered, [4]);
  assert.deepEqual(nested, [false, false, false]);
  c.destroy();
});

test('skill definitions and every stage are immutable through both public indexes', () => {
  const fire = ACTIVE_SKILL_BY_ID.fire;
  assert.equal(ACTIVE_SKILLS.find(s => s.id === 'fire'), fire);
  assert.equal(Reflect.set(fire, 'cooldown', 999), false);
  assert.equal(Reflect.set(DEFAULT_SKILL_SLOTS, 0, 'gust'), false);
  assert.equal(Reflect.set(ACTIVE_SKILL_BY_ID, 'fire', {}), false);
  for (const style of Object.values(SPELL_EFFECTS)) {
    for (const obj of [style, style.charge, style.flight, style.impact, style.impact.wave])
      assert.ok(Object.isFrozen(obj));
  }
  assert.equal(SPELL_EFFECTS[fire.presentation].charge.duration, fire.windup);
  assert.notEqual(SPELL_EFFECTS.ice.flight.texture, SPELL_EFFECTS.fire.flight.texture);
});

test('charge follows the moving hand and completion only clears the current cast', () => {
  const a = createCasting(), b = createCasting();
  const skill = { id: 'fire', t: 0.08, windup: 0.08, recover: 0, target: null };
  const cloud = createParticleCloud(createCpuArena(4096), 64);
  const off = a.onEnd(cloud.stopCharge);
  const seen = [];
  const end = cast => seen.push([a.read(), cast.t]);
  a.onEnd(end);
  const cast = a.begin(skill);
  const distances = (frame, x) => {
    const lengths = [];
    frame.visit((px, py) => lengths.push(Math.hypot(px - x, py)));
    return lengths;
  };
  cloud.charge(cast, { x: 20, y: 0 }, 'fire', false);
  const first = cloud.snapshot();
  assert.equal(cloud.size(), 6);
  assert.equal(a.advance(0.04), null);
  cloud.charge(cast, { x: 80, y: 0 }, 'fire', false);
  assert.ok(distances(cloud.snapshot(), 80).every(r => Math.abs(r - 7) < 0.001));
  assert.ok(distances(first, 20).every(r => Math.abs(r - 14) < 0.001));
  assert.equal(a.cancel(b.begin(skill)), false);
  b.dispose();
  assert.equal(cloud.size(), 6);
  assert.equal(a.advance(0.05), cast);
  assert.equal(cloud.size(), 0);
  a.offEnd(end);
  const next = a.begin(skill);
  cloud.charge(next, { x: 0, y: 0 }, 'ice', true);
  cloud.stopCharge(cast);
  assert.equal(cloud.size(), 3);
  assert.equal(a.cancel(), true);
  assert.equal(cloud.size(), 0);
  assert.equal(a.cancel(), false);
  off();
  a.dispose();
  a.dispose();
  assert.deepEqual(seen, [[null, 0]]);
  assert.equal(a.begin(skill), null);
});

test('incremental grid moves across negative cells, prunes exits and preserves a held diagnostic', () => {
  const g = createTargetGrid(16);
  const hit = () => g.first({ x: 0, y: 0 }, { x: 32, y: 0 }, () => true)?.id;
  g.begin();
  g.update(2, 17, 0, 1);
  g.update(1, 17, 0, 1);
  g.end();
  assert.equal(hit(), 1);
  const held = g.collisionView();
  g.begin();
  g.update(1, -5, 0, 1);
  g.update(2, 20, 0, 1);
  g.end();
  assert.equal(hit(), 2);
  g.begin();
  g.update(1, -5, 0, 1);
  g.end();
  assert.equal(hit(), undefined);
  assert.deepEqual(g.collisionView().cells, [{ x: -16, y: 0, count: 1 }]);
  g.clear();
  assert.deepEqual(held.cells, [{ x: 16, y: 0, count: 2 }]);
});
