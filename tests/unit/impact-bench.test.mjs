import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventEmitter } from 'node:events';
import { runInNewContext } from 'node:vm';
import { load } from '../integration/load.mjs';
import { compareImpacts, frameStats, runImpacts, summarizeImpact } from '../performance/impacts.mjs';

const { createCombat } = await load('combat');
const { createCharacters } = await load('characters');
const { createParticleCloud } = await load('effects');
const { createCpuArena } = await load('memory');
const { createRandomStreams } = await load('application');

function sample(casts, { split = false, duplicate = false, seed = 91 } = {}) {
  let tick = 1;
  const actors = createCharacters(1);
  const target = actors.spawn(500, 30, 12);
  const pool = createParticleCloud(createCpuArena(4096), 64);
  const rng = createRandomStreams(seed);
  const seedSignature = ['combat', 'loot', 'behavior', 'effects'].map(key => rng[key]());
  const combat = createCombat({ identify: id => id.slot, tick: () => tick, damage: actors.applyDamage });
  const events = [];
  const off = combat.events.onFireHit(event => {
    events.push({ ...event, frame: 0 });
    pool.spawn({ ...event.position, vx: rng.effects(), vy: 0, life: 0.1, maxLife: 0.1,
      gravity: 0, size: 2, color: '#ffa' }, 'impact');
  });
  try {
    const shot = { owner: 'player', kind: 'fireball' };
    for (let i = 0; i < casts; i++) {
      if (split && i === 1) tick++;
      combat.resolveFire(duplicate ? shot : { ...shot }, target, actors.position(target), 3);
    }
    const particles = Array.from({ length: 20 }, () => {
      const n = pool.size();
      pool.advance(1 / 60);
      return n;
    });
    return {
      events, casts, hpLost: 500 - actors.health(target), seedSignature, startTick: 0, endTick: 20,
      particles, intervals: Array.from({ length: 20 }, (_, i) => 20 - i),
      environment: { backend: 'webgpu', lowDetail: false, dpr: 1, width: 960, height: 540,
        targets: [{ width: 480, height: 270 }] },
    };
  } finally {
    off();
    combat.destroy();
    pool.dispose();
    actors.dispose();
  }
}
const series = () => [sample(0), sample(1), sample(10)];

test('median averages the middle pair and nearest-rank p95 ignores a single worst frame in twenty', () => {
  const values = Object.freeze(Array.from({ length: 20 }, (_, i) => 20 - i));
  assert.deepEqual(frameStats(values), { frames: 20, medianMs: 10.5, p95Ms: 19 });
  assert.deepEqual(frameStats([...values, 100]), { frames: 21, medianMs: 11, p95Ms: 20 });
  for (const invalid of [0, NaN, Infinity, -1]) assert.throws(() => frameStats([...values, invalid]));
  assert.throws(() => frameStats(values.slice(1)));
});

test('real fire notifications, target health and live particle pool distinguish 0/1/10', () => {
  const data = series();
  assert.equal(data[2].particles.at(-1), 0);
  const rows = compareImpacts(data);
  assert.equal(rows[0].scenario, 'no-hit-control');
  assert.deepEqual(rows.map(row => [row.hits, row.hitTick, row.hpLost, row.peakActiveParticles]),
    [[0, null, 0, 0], [1, 1, 3, 1], [10, 1, 30, 10]]);
});

test('a single presentation frame cannot hide split simulation ticks or deduplicated projectiles', () => {
  assert.throws(() => summarizeImpact(sample(10, { split: true }), 10), /one tick/);
  assert.throws(() => summarizeImpact(sample(10, { duplicate: true }), 10), /1 hits/);
  assert.throws(() => summarizeImpact(sample(1), 0), /expected 0/);
  for (const change of [{ frame: 1 }, { element: 'ice' }, { damage: 0 }, { id: 1 }]) {
    const data = sample(10);
    Object.assign(data.events[1], change);
    assert.throws(() => summarizeImpact(data, 10), /unique real fire/);
  }
  assert.throws(() => summarizeImpact({ ...sample(1), hpLost: 0 }, 1), /HP/);
  assert.throws(() => summarizeImpact({ ...sample(1), particles: Array(20).fill(0) }, 1), /particles/);
});

test('reject missing cases, changed RNG streams, backend, detail and backing size', () => {
  assert.throws(() => compareImpacts(series().slice(1)), /incomplete/);
  assert.throws(() => compareImpacts([sample(0), sample(1, { seed: 92 }), sample(10)]), /RNG/);
  for (const change of [{ backend: 'canvas' }, { lowDetail: true }, { dpr: 2 },
    { targets: [{ width: 960, height: 540 }] }]) {
    const data = series();
    Object.assign(data[2].environment, change);
    assert.throws(() => compareImpacts(data), /resolution/);
  }
});

test('caller-owned page retains its listeners, emulation is labeled and failures clean up', async () => {
  const page = new EventEmitter();
  const external = () => {};
  page.on('pageerror', external);
  const navigations = [];
  page.goto = async url => navigations.push(url);
  page.waitForFunction = async () => {};
  page.evaluate = async (_, { count }) => sample(count);
  const result = await runImpacts(page, 'http://localhost/', { device: 'emulated-phone', frames: 20 });
  assert.equal(result.device, 'emulated-phone');
  assert.equal(result.effectsDisabled, false);
  assert.equal(navigations.length, 3);
  page.evaluate = async () => { throw Error('interrupted'); };
  await assert.rejects(runImpacts(page, 'http://localhost/'), /interrupted/);
  assert.deepEqual(page.eventNames(), ['pageerror']);
  assert.deepEqual(page.listeners('pageerror'), [external]);
});

test('serialized sampler measures RAF gaps and releases the real combat subscription on scene loss', async () => {
  const page = new EventEmitter();
  page.goto = page.waitForFunction = async () => {};
  let hidden = false;
  page.evaluate = async (fn, args) => {
    let tick = 0;
    const actors = createCharacters(1);
    const id = actors.spawn(5000, 30, 0);
    const target = { get hp() { return actors.health(id); } };
    const combat = createCombat({ damage: actors.applyDamage, identify: actor => actor.slot, tick: () => tick });
    const shots = [];
    const game = {
      rng: createRandomStreams(123), debugNewGame() {}, debugWarp() {}, mode: 'play',
      debugSpawnMonster: () => target, lockTarget: target, activeSceneId: () => 'world',
      projectiles: shots, castFireball: () => shots.push({ owner: 'player', kind: 'fireball' }),
      get simTick() { return tick; }, onFireHit: combat.events.onFireHit,
      particles: { size: () => 5000 - actors.health(id) },
    };
    const context = {
      window: { __pixelIsekai: { game } }, innerWidth: 960, innerHeight: 540, devicePixelRatio: 1,
      navigator: { userAgent: 'node fixture' }, setTimeout, clearTimeout, performance,
      document: {
        hidden, body: { dataset: { renderer: 'canvas' } },
        querySelectorAll: () => [{ checkVisibility: () => true, clientWidth: 960, clientHeight: 540,
          width: 480, height: 270 }],
      },
      requestAnimationFrame: callback => queueMicrotask(() => {
        tick++;
        for (const shot of shots.splice(0)) combat.resolveFire(shot, id, actors.position(id), 1);
        callback(tick * 17);
      }),
    };
    try {
      return structuredClone(await runInNewContext('(' + fn.toString() + ')', context)(args));
    } finally {
      assert.equal(combat.listenerCount(), 0);
      combat.destroy();
      actors.dispose();
    }
  };
  const result = await runImpacts(page, 'http://localhost/');
  assert.deepEqual(result.rows.map(r => [r.hits, r.medianMs, r.p95Ms]), [[0, 17, 17], [1, 17, 17], [10, 17, 17]]);
  await assert.rejects(runImpacts(page, 'http://localhost/', { impactsOff: true }), /toggle/);
  hidden = true;
  await assert.rejects(runImpacts(page, 'http://localhost/'), /conditions changed/);
});
