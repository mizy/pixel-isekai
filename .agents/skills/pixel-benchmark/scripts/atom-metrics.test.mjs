import test from 'node:test';
import assert from 'node:assert/strict';
import { delta, eyelid, visible, validPiece } from './atom-metrics.mjs';
test('ATM-001 透明背景噪声不计为有效表情变化', () => {
  assert.equal(delta([1, 1, 1, 0], [240, 0, 0, 0]), 0);
  assert.equal(delta([1, 1, 1, 255], [240, 0, 0, 255]), 1);
  assert.throws(() => delta([], []));
});
test('ATM-002 居中合眼，拒绝空眼、底边横线与残留虹膜', () => {
  const pixels = new Uint8ClampedArray(64 * 64 * 4).fill(255);
  const check = () => eyelid(pixels, 64, 32, 32, 14, 12).pass;
  function line(y) {
    for (let x = 20; x <= 44; x++) pixels.set([50, 20, 32, 255], 4 * (y * 64 + x));
  }
  assert(!check());
  line(43);
  assert(!check());
  line(33);
  assert(!check());
  pixels.fill(255);
  line(33);
  assert(check());
});
test('ATM-003 任一方向未显示、缺方向、图块超界与无效挂点均拒绝', () => {
  const counts = Array(8).fill(180);
  assert(visible(counts));
  counts[5] = 0;
  assert(!visible(counts));
  assert(!visible(counts.slice(0, 5)));
  const piece = { source: { width: 10, height: 10 }, uv: [1, 2, 9, 8], box: [-4, -4, 20, 20] };
  assert(validPiece(piece));
  assert(!validPiece({ ...piece, uv: [1, 2, 10, 8] }));
  assert(!validPiece({ ...piece, box: [NaN, 0, 10, 10] }));
});
test('ATM-004 拒绝空图、越界与分离的大块肢体', async () => {
  const { silhouette } = await import('./atom-metrics.mjs');
  const data = new Uint8Array(400);
  const ok = () => silhouette(data, 10).pass;
  assert(!ok());
  for (let i = 22; i < 28; i++) data[i * 4 + 3] = 255;
  assert(ok());
  data[73 * 4 + 3] = 255;
  assert(!ok());
  data[73 * 4 + 3] = 0;
  data[3] = 255;
  assert(!ok());
});
