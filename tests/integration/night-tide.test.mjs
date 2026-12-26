import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const { createNightTide, nextTideTime, tideExpiryImpact } = (
  await runnerImport(resolve('src/world/index.ts'), { configFile: false })
).module;
const anchors = Object.freeze({
  pond: { lastTideAbs: 18, stability: 1, anchorLevel: 1 },
  camp: { lastTideAbs: 10, stability: 2, anchorLevel: 2 },
});

test('tide scheduler skips the current hour and handles midnight', () => {
  assert.equal(nextTideTime(1, 20), 21);
  assert.equal(nextTideTime(1, 21), 23);
  assert.equal(nextTideTime(1, 23), 25);
  assert.equal(nextTideTime(2, 27), 45);
});
test('tide selection honors pond priority, owner isolation, stability and single damage', () => {
  const a = createNightTide(),
    b = createNightTide();
  const ids = Object.freeze(['pond', 'camp']);
  assert.equal(a.start([], anchors, false), null);
  assert.deepEqual(a.start(ids, anchors, false), { id: 'camp', count: 2 });
  assert.equal(a.start(ids, anchors, true), null);
  assert.deepEqual(b.start(ids, anchors, true), { id: 'pond', count: 3 });
  assert.equal(a.damage('pond'), false);
  assert.equal(a.damage('camp'), true);
  assert.equal(a.damage('camp'), false);
  assert.equal(b.read().damaged, false);
  assert.throws(() => {
    a.read().waveLeft = 5;
  }, TypeError);
  a.reset();
  assert.equal(a.damage('camp'), false);
  assert.deepEqual(a.start(ids, { ...anchors, camp: { ...anchors.camp, lastTideAbs: 18 } }, false), {
    id: 'pond',
    count: 3,
  });
});
test('restore copies the snapshot, bad time is rejected and the last kill wins a tie', () => {
  const a = createNightTide(),
    b = createNightTide();
  a.start(['pond'], anchors, false);
  const before = a.read();
  assert.equal(a.advance(-1, 2), null);
  assert.equal(a.advance(1, NaN), null);
  assert.equal(a.read(), before);
  assert.equal(a.advance(1, 2), 'active');
  const save = { ...a.read() };
  b.restore(save);
  save.waveLeft = 0;
  assert.equal(b.read().waveLeft, 2);
  assert.equal(a.advance(a.read().timeLeft, 0), 'defended');
  assert.equal(b.advance(b.read().timeLeft, 1), 'expired');
  b.reset();
  assert.equal(b.advance(0, 0), null);
});

test('expiry impact cannot deduct a second point after damage, but zero stability can lose the anchor', () => {
  for (const [stability, damaged, additionalLoss, lost] of [
    [3, false, 1, false], [2, true, 0, false],
    [1, false, 1, true], [1, true, 0, false], [0, true, 0, true],
  ]) {
    const result = tideExpiryImpact(stability, damaged);
    assert.deepEqual(result, { additionalLoss, lost });
    assert.ok(Object.isFrozen(result));
  }
});
