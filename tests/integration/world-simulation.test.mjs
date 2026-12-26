import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { strongholdIncome, nightFactorAt } = await load('world');

test('inactive and invalid holdings earn nothing, income is scheduled once and does not accumulate offline', () => {
  const holding = Object.freeze({ captured: true, anchorLevel: 1, nextYieldAbs: 0 });
  assert.equal(strongholdIncome({ ...holding, captured: false }, 2), null);
  assert.equal(strongholdIncome({ ...holding, anchorLevel: 3 }, 2), null);
  assert.equal(strongholdIncome(holding, Infinity), null);
  const first = strongholdIncome(holding, 2);
  assert.equal(first.reward, null);
  const active = { ...holding, nextYieldAbs: first.nextYieldAbs };
  assert.equal(strongholdIncome(active, 3), null);
  const due = strongholdIncome(active, 4);
  assert.deepEqual(due.reward, { ink: 2, coin: 2 });
  assert.ok(Object.isFrozen(due.reward));
  assert.equal(strongholdIncome({ ...active, nextYieldAbs: due.nextYieldAbs }, 4), null);
  assert.deepEqual(strongholdIncome({ ...active, anchorLevel: 2 }, 101), {
    nextYieldAbs: 103,
    reward: { ink: 4, coin: 3 },
  });
});
test('overworld sky is periodic with independent sunrise and sunset ramps', () => {
  assert.deepEqual([-3, 5, 6, 7, 18, 19.5, 21, 30].map(nightFactorAt), [1, 1, 0.5, 0, 0, 0.5, 1, 0.5]);
});
