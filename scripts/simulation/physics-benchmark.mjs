// Pure simulation, no browser or drawing. Bodies and targets are arranged in
// lanes with different ranges. Every lane has one independently known hit.
// Full motion/settlement is timed. World construction and checks are outside.
import assert from 'node:assert/strict';
import { cpus } from 'node:os';
import { world, data } from './rules.mjs';
const { createPhysicsScene, STEP_SECONDS } = world;

function wave(count, spacing = 32) {
  const scene = createPhysicsScene(count);
  const actors = [],
    times = [],
    receipts = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const x = 96 + (i % 64) * 130,
      y = 96 + Math.floor(i / 64) * spacing;
    const ref = scene.spawn(data.BODIES.stone, { x, y });
    assert.ok(scene.impulse(ref, { x: 180, y: 0, z: 108 }, i));
    const from = { x: x + 52 + (i % 39), y, z: 19 };
    actors.push({ target: i, part: 'head', from, to: from, radius: 6 });
  }
  let possible = 0,
    tick = 0;
  const host = {
    actors,
    blocked: () => false,
    eligible: () => true,
    settle(owner, target, hit, damage) {
      assert.equal(owner, target);
      assert.equal(receipts[target], 0);
      assert.equal(hit.part, 'head');
      assert.ok(damage > 0);
      receipts[target] = (tick << 8) + damage;
    },
  };
  while (scene.active() && ++tick <= 60) {
    const { moving } = scene.stats();
    possible += moving * (count + moving - 1);
    const start = performance.now();
    scene.advance(STEP_SECONDS, host);
    times.push(performance.now() - start);
  }
  const { narrow, bytes, live } = scene.stats();
  assert.equal(live, 0);
  assert.ok(receipts.every((n) => n !== 0));
  assert.ok(narrow < possible);
  scene.dispose();
  return { times, narrow, possible, receipts, bytes };
}

function profile(count, spacing) {
  const times = [];
  const expected = wave(count, spacing);
  for (let i = 0; i < 4; i++) {
    const next = wave(count, spacing);
    assert.deepEqual(next.receipts, expected.receipts);
    assert.equal(next.narrow, expected.narrow);
    times.push(...next.times);
  }
  const { narrow, possible, bytes } = expected;
  times.sort((a, b) => a - b);
  const percentile = (q) => +times[Math.ceil(times.length * q) - 1].toFixed(3);
  return {
    moving: count,
    targets: count,
    spacing,
    hitsPerWave: count,
    samples: times.length,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95),
    peakMs: percentile(1),
    narrowPerWave: narrow,
    unfilteredPairsPerWave: possible,
    prunedFraction: +(1 - narrow / possible).toFixed(6),
    arenaBytes: bytes,
  };
}
const results = [
  [128, 32],
  [1024, 32],
  [4096, 32],
  [1024, 12],
].map(([n, spacing]) => profile(n, spacing));
console.log(
  JSON.stringify(
    {
      node: process.version,
      cpu: cpus()[0]?.model,
      stepSeconds: STEP_SECONDS,
      description: 'One warmup and four measured waves per layout, identical tick and damage per target required.',
      results,
    },
    null,
    2,
  ),
);
