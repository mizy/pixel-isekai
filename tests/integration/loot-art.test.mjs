import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assets } from './visual-fixtures.mjs';

test('five loot silhouettes have complete palettes and stay within a ten pixel footprint', () => {
  const outlines = new Set();
  for (const kind of ['coin', 'herb', 'gel', 'ink', 'ear']) {
    const grid = new Set();
    const ctx = {
      fillRect(x, y, w, h) {
        assert.match(this.fillStyle, /^#[0-9a-f]{6}$/i);
        assert.ok(x >= -5 && x + w <= 5 && y >= -8 && y + h <= 1);
        for (let i = 0; i < w; i++) grid.add((y + 8) * 10 + x + 5 + i);
      },
    };
    assets.drawPickup(ctx, kind, 0, 0);
    assert.ok(grid.size > 25);
    outlines.add([...grid].join(','));
  }
  assert.equal(outlines.size, 5);
});
