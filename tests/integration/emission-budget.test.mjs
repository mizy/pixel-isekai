import { bindFlight } from '../integration/test-flight.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createParticleCloud, spawnSwingSparks } = await load('effects');
const { IMPACT_SPARKS, PROJECTILE_TRAIL } = await load('data');
const { createCpuArena } = await load('memory');
const sessionModule = async name =>
  (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { createEntities } = await sessionModule('entities');
const { createNightTides } = await sessionModule('nightTides');
const { createAttackResolution } = await sessionModule('attackResolution');
const { createBattleControls } = await sessionModule('battleControls');
const { cpu } = IMPACT_SPARKS;
const cloud = (n = 512) => createParticleCloud(createCpuArena(n * 32), n);
const particle = (color, life = 1) =>
  ({ color, x: 0, y: 0, vx: 0, vy: 0, gravity: 0, size: 2, life, maxLife: life });
function rows(pool) {
  const result = [];
  pool.visit((x, y, size, color) => result.push({ x, y, size, color }));
  return result;
}
const colors = pool => rows(pool).map(p => p.color);
const segment = (x, to, trailTick = false) => ({
  from: { x, y: 0 }, to: { x: to, y: 0 }, velocity: { vx: 205, vy: 0 }, trailTick,
});
const fire = () => Object.freeze({ owner: 'player', kind: 'fireball' });
const half = () => 0.5;

test('stable eviction and compaction keep warnings and impacts ahead of trails and sparks', () => {
  const pool = cloud(5);
  pool.setDetail(false);
  for (const kind of ['impact', 'trail', 'spark', 'warning', 'distant']) {
    pool.spawn(particle(kind, kind === 'impact' ? 0.1 : 1), kind);
  }
  pool.spawn(particle('new'), 'impact');
  assert.deepEqual(colors(pool), ['impact', 'trail', 'spark', 'warning', 'new']);
  pool.spawn(particle('far'), 'distant');
  pool.spawn(particle('second'), 'trail');
  assert.deepEqual(colors(pool), ['impact', 'trail', 'warning', 'new', 'second']);
  pool.advance(0.2);
  pool.spawn(particle('hit'), 'impact');
  pool.spawn(particle('ring'), 'warning');
  pool.spawn(particle('junk'));
  assert.deepEqual(colors(pool), ['warning', 'new', 'second', 'hit', 'ring']);
  pool.retain(2);
  pool.spawn(particle('tiny'));
  assert.deepEqual(colors(pool), ['hit', 'ring', 'tiny']);
});

test('per-step limits reset on advance and clear, detail changes keep high priority rows', () => {
  for (const name of ['normal', 'low']) {
    const pool = cloud();
    pool.setDetail(name === 'low');
    assert.ok(Object.isFrozen(cpu[name]));
    for (const kind of ['distant', 'spark', 'trail']) {
      assert.ok(cpu.low[kind] < cpu.normal[kind]);
      for (let i = 0; i < 200; i++) pool.spawn(particle(kind), kind);
      assert.equal(pool.size(), cpu[name][kind]);
      pool.advance(0.01);
      pool.spawn(particle(kind), kind);
      assert.equal(pool.size(), cpu[name][kind] + 1);
      pool.clear();
    }
  }
  const pool = cloud();
  pool.setDetail(false);
  pool.spawn(particle('keep'), 'warning');
  for (let i = 0; i < 200; i++) pool.spawn(particle('hit'), 'impact');
  assert.equal(pool.size(), 140);
  pool.setDetail(true);
  assert.equal(pool.size(), 70);
  assert.equal(colors(pool)[0], 'keep');
});

test('fireballs carry distance around turns and across short steps without extra random draws', () => {
  const pool = cloud();
  pool.setDetail(false);
  let calls = 0;
  const rng = () => { calls++; return 0.5; };
  const shot = fire();
  const s = PROJECTILE_TRAIL.sampleDistance;
  pool.sampleTrail(shot, segment(0, 3, true), rng);
  pool.sampleTrail(fire(), segment(0, 4), rng);
  assert.equal(pool.size(), 0);
  pool.sampleTrail(shot, { ...segment(3, 3), to: { x: 3, y: s * 5 - 3 } }, rng);
  assert.deepEqual(rows(pool).map(p => [p.x, p.y]), [1, 2, 3, 4, 5].map(i => [3, i * s - 3]));
  assert.equal(calls, 3);
  pool.clear();
  pool.sampleTrail(shot, segment(0, 5), rng);
  pool.clear();
  pool.sampleTrail(shot, segment(5, 8), rng);
  assert.equal(pool.size(), 0);
  const orb = { owner: 'enemy', kind: 'orb' };
  pool.sampleTrail(orb, segment(0, 70), rng);
  assert.equal(pool.size(), 0);
  pool.sampleTrail(orb, segment(70, 140, true), rng);
  assert.deepEqual(rows(pool).map(p => p.x), [140]);
  assert.equal(calls, 6);
});

test('rewrite cancels only cleared projectiles, disposal prevents late effects across scenes', () => {
  const particles = cloud();
  const hero = { ...fire(), x: 14, y: 0 };
  const enemy = { owner: 'enemy', kind: 'orb', x: 10, y: 0 };
  for (const shot of [hero, enemy]) particles.sampleTrail(shot, segment(0, shot.x, true), half);
  const noop = () => {};
  const session = {
    particles, motion: { barrier: noop }, lowDetail: true, player: { x: 0, y: 10 }, projectiles: [enemy, hero],
    rewriteBarrierDur: () => 1, rewriteStunDur: () => 1, activeMonsters: () => [],
    spawnSlashArc: noop, addFloater: noop, addToast: noop, story: { tryRewrite: noop }, audio: { play: noop },
  };
  bindFlight(session);
  createBattleControls(session).executeRewrite();
  assert.deepEqual(session.projectiles, [hero]);
  assert.deepEqual(rows(particles).filter(p => p.size === 2).map(p => p.x), [7, 14]);
  assert.equal(particles.size(), 18);
  const next = cloud();
  next.sampleTrail(hero, segment(0, 7), half);
  particles.dispose();
  particles.dispose();
  particles.sampleTrail(hero, segment(0, 21), half);
  particles.spawn(particle('late'), 'warning');
  assert.equal(particles.size(), 0);
  assert.equal(next.size(), 1);
});

test('real burst classifies distant particles and exhausted budgets consume the same effects stream', () => {
  for (const lowDetail of [false, true]) {
    const particles = cloud();
    let draws = 0;
    const random = () => { draws++; return 0.25; };
    const session = { particles, lowDetail, player: { x: 0, y: 0 }, viewW: 320, viewH: 180,
      rng: { effects: random } };
    const { burst } = createNightTides(session);
    burst(500, 0, 'far', 100);
    const limit = lowDetail ? cpu.low : cpu.normal;
    assert.equal(particles.size(), limit.distant);
    burst(10, 0, 'local', 100);
    assert.equal(colors(particles).filter(c => c === 'local').length, limit.spark + cpu.feedback);
    spawnSwingSparks(particles, random, 0, 0, 1, 0, 'miss', lowDetail);
    assert.ok(!colors(particles).includes('miss'));
    assert.equal(draws, 812);
  }
});

test('real sweep clips samples at contact and preserves damage, crit and RNG with a saturated pool', () => {
  for (const saturated of [false, true]) {
    const particles = cloud();
    const entities = createEntities(createCpuArena(256 * 1024));
    const pr = entities.projectile({ ...fire(), x: 4, y: 6, vx: 100, vy: 0, life: 0.5, trail: 0, crit: true });
    const target = { x: 40, y: 14, dead: false };
    const hits = [];
    let draws = 0;
    const session = {
      particles, entities, lowDetail: saturated, projectiles: [pr], player: { x: 0, y: 0 },
      viewW: 320, viewH: 180, monsterIds: new WeakMap(), nextMonsterId: 1,
      activeMonsters: () => [target], activeCollision: () => ({ isSolidAt: () => false }),
      combatEvents: { resolveFire: (...args) => hits.push(args) }, fireballDamage: () => 12,
      audio: { play() {} }, rng: { effects: () => { draws++; return 0.75; } },
    };
    session.burst = createNightTides(session).burst;
    if (saturated) {
      particles.setDetail(true);
      for (let i = 0; i < 70; i++) particles.spawn(particle('older'), 'impact');
    }
    bindFlight(session);
    const { updateProjectiles } = createAttackResolution(session);
    updateProjectiles(0.5);
    updateProjectiles(0.5);
    assert.deepEqual(hits, [[pr, target, { x: 26, y: 6 }, 12, true, pr.element]]);
    assert.deepEqual(session.projectiles, []);
    assert.equal(draws, 43);
    const xs = rows(particles).filter(p => p.color === '#7fe7ff').map(p => p.x);
    assert.deepEqual(xs, saturated ? [] : [11, 18, 25]);
    assert.equal(colors(particles).filter(c => c === '#ffb066').length, saturated ? 4 : 10);
  }
});

test('low detail distributes a partial trail allowance over the whole flight and skips backlog', () => {
  const particles = cloud();
  particles.setDetail(true);
  const shot = fire();
  const length = PROJECTILE_TRAIL.sampleDistance * cpu.low.trail * 2;
  particles.sampleTrail(shot, segment(0, length, true), half);
  const xs = rows(particles).map(p => p.x);
  assert.equal(xs.length, cpu.low.trail);
  assert.equal(xs.at(-1), length);
  assert.ok(xs.every((x, i) => x - (xs[i - 1] ?? 0) === 2 * PROJECTILE_TRAIL.sampleDistance));
  particles.sampleTrail(shot, segment(length, length + 16), half);
  assert.equal(particles.size(), cpu.low.trail);
  particles.advance(0.3);
  particles.sampleTrail(shot, segment(length + 16, length + 21), half);
  assert.deepEqual(rows(particles).map(p => p.x), [length + 21]);
});
