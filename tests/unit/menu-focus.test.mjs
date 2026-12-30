import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../integration/load.mjs';
const { createMenuFocus } = await load('ui');
test('menu focus is local to each UI and resets when starting a new run', () => {
  const first = createMenuFocus(), second = createMenuFocus();
  assert.equal(first.select('panel', 4), true);
  assert.equal(first.tab(),4);
  assert.equal(first.select('panel', 3), true);
  assert.equal(first.select('forge', 5), true);
  for (const value of [5, 6, -1, NaN, 1.5]) assert.equal(first.select('panel', value), false);
  assert.equal(first.select('__proto__', 1), false);
  assert.equal(first.tab(), 3);
  assert.equal(second.tab(), 0);
  first.reset();
  assert.equal(first.read('forge'), 0);
  assert.equal(first.tab(), 0);
});
