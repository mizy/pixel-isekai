import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { enemySheet } from '../../scripts/enemy-sprites.mjs';
import { writePng } from '../../scripts/pixel-buffer.mjs';

test('reject missing art instead of silently rendering another enemy', () => {
  assert.throws(() => enemySheet('unknown'), /Unknown enemy/);
});
for (const id of ['slime', 'goblin'])
  test(id + ' published art matches generator with mirrored sides and clear gutters', () => {
    const dir = mkdtempSync(join(tmpdir(), 'enemy-'));
    try {
      const png = join(dir, id + '.png');
      const sheet = enemySheet(id);
      writePng(png, sheet);
      assert.ok(readFileSync(png).equals(readFileSync('public/assets/monsters/' + id + '.png')));
      const pixels = new Uint32Array(sheet.data.buffer);
      for (let y = 0; y < 384; y++)
        for (let x = 0; x < 1152; x++) {
          const offset = y * 1152 + x;
          if (x % 72 < 2 || x % 72 >= 70 || y % 96 < 2 || y % 96 >= 94) {
            if (sheet.data[offset * 4 + 3]) assert.fail('clipping at ' + x + ',' + y);
          }
          if (y >= 192 && y < 288)
            assert.equal(pixels[offset], pixels[offset + 96 * 1152 + 71 - 2 * (x % 72)]);
        }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
