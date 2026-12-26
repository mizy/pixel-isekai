import test from 'node:test';
import assert from 'node:assert/strict';
import { assess, batchCount, cpuP95 } from '../performance/stability.mjs';

function fixture() {
  return {
    backend: 'webgpu', errors: [],
    batches: [0, 1, 2].map(i => ({
      hits: 1, waveDraws: 4, sparks: 6, frames: 64, cameraPx: 400, cpuP95Ms: 8,
      buffers: { created: 10 + i, destroyed: 3 + i, live: 7, peak: 9 },
      textures: { created: 7, destroyed: 2, live: 5, peak: 6 },
    })),
    recovery: { reason: 'destroyed', renderer: 'webgpu', canvases: 2, mode: 'play', scene: 'world', moved: true },
  };
}

test('nearest rank CPU P95 uses numeric order and rejects missing or invalid timings', () => {
  const samples = Array.from({ length: 20 }, (_, i) => 20 - i);
  assert.equal(cpuP95(samples), 19);
  assert.equal(samples[0], 20);
  assert.equal(cpuP95([0.5, 0, 1.125]), 1.125);
  for (const invalid of [[], [-1], [NaN], [Infinity]]) assert.throws(() => cpuP95(invalid));
});

test('requires all requested batches and at least three returns', () => {
  assert.equal(batchCount(), 3);
  assert.equal(batchCount('5'), 5);
  for (const value of ['2', '', 'abc', '3.5']) assert.throws(() => batchCount(value));
  assert.equal(assess(fixture(), 4).ok, false);
});

test('balanced churn and reuse pass, even with a higher transient peak', () => {
  const data = fixture();
  data.batches[2].buffers.peak = 10;
  assert.deepEqual(assess(data, 3), { ok: true, failures: [] });
});

test('rejects a single extra outstanding object even if the next batch releases it', () => {
  for (const kind of ['buffers', 'textures']) {
    const data = fixture();
    const second = data.batches[1][kind];
    second.created++;
    second.live++;
    data.batches[2][kind].created++;
    data.batches[2][kind].destroyed++;
    assert.deepEqual(assess(data, 3).failures, [kind + ' growth 2']);
  }
});

test('rejects double accounting, missing instrumentation, stale peaks and decreasing totals', () => {
  for (const patch of [
    { destroyed: 6 }, { created: 0, destroyed: 0, live: 0, peak: 0 },
    { peak: 8 }, { created: 10, destroyed: 3 }, { peak: 13 },
  ]) {
    const data = fixture();
    Object.assign(data.batches[2].buffers, patch);
    assert.deepEqual(assess(data, 3).failures, ['buffers counters 3']);
  }
});

test('rejects missing scene activity, duplicate hits and unusable timings', () => {
  for (const patch of [{ cameraPx: 0 }, { hits: 2 }, { hits: 0 }, { waveDraws: 0 },
    { sparks: 0 }, { frames: 1 }, { cpuP95Ms: NaN }]) {
    const data = fixture();
    Object.assign(data.batches[0], patch);
    assert.deepEqual(assess(data, 3).failures, ['batch 1']);
  }
});

test('requires real WebGPU first, clean browser and a responsive single Canvas after loss', () => {
  for (const patch of [{ reason: 'unknown' }, { renderer: 'canvas' }, { canvases: 1 },
    { mode: 'title' }, { scene: 'dungeon' }, { moved: false }]) {
    const data = fixture();
    Object.assign(data.recovery, patch);
    assert.deepEqual(assess(data, 3).failures, ['recovery']);
  }
  const data = fixture();
  data.backend = 'canvas';
  data.errors.push('HTTP 404');
  assert.deepEqual(assess(data, 3).failures, ['initial backend', 'browser errors']);
});
