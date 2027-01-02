import { trimMatte } from './matte.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { palette, regions, segment, seam, classify } from './segment.mjs';
import { loadImage, createCanvas } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';

test('five separate directions required', () => {
  const a = new Uint8Array(100 * 50);
  for (let y = 4; y < 47; y++) for (let x = 0; x < 100; x++) if (x % 20 < 12) a[y * 100 + x] = 1;
  assert.equal(regions(a, 100, 50).length, 5);
  a.fill(1);
  assert.throws(() => regions(a, 100, 50), /五个/);
  assert.equal(palette(254, 124, 2), 2);
});
test('displaced semantic map must fail even when foreground exists', () => {
  const a = new Uint8Array(80 * 80 * 4),
    ids = new Uint8Array(80 * 80);
  for (let i = 0; i < 80; i++) {
    a.set([190, 10, 100, 255], 4 * (80 * 30 + i));
    ids[80 * 60 + i] = 2;
  }
  assert.throws(() => segment(a, ids, 80, 80), /错位/);
});
test('separate touching legs by the dark boundary', () => {
  const w = 50,
    h = 30,
    src = new Uint8Array(w * h * 4).fill(80),
    ids = new Uint8Array(w * h).fill(10);
  for (let y = 0; y < h; y++) src.fill(0, 4 * (y * w + 21), 4 * (y * w + 22));
  const path = seam(ids, src, w, { top: 0, bottom: h - 1, start: 0, end: w });
  assert.ok(path.every((x) => x === 21));
});
test('Luna has a transparent gap between front legs and no back facial features', async () => {
  const read = async (name) => {
    const image = await loadImage(readFileSync('art-source/characters/luna/standing/' + name + '.png'));
    const { width: w, height: h } = image,
      g = createCanvas(w, h).getContext('2d');
    g.drawImage(image, 0, 0);
    return { w, h, a: g.getImageData(0, 0, w, h).data };
  };
  const { w, h, a } = await read('concept'),
    semantic = await read('semantic');
  assert.equal(semantic.w, w);
  assert.equal(semantic.h, h);
  const { mask, views } = classify(semantic.a, w, h);
  const { ids, miss, count } = segment(a, mask, w, h);
  assert.ok(miss / count < 0.01);
  for (const [x, y, id] of [
    [199, 81, 1],
    [226, 234, 3],
    [228, 297, 5],
    [230, 363, 6],
    [213, 510, 9],
    [131, 488, 8],
    [228, 665, 0],
    [1547, 310, 2],
  ])
    assert.equal(ids[y * w + x], id, x + ',' + y);
  for (let y = 0; y < h; y++) assert.ok(!ids.subarray(y * w + views[4].start, (y + 1) * w).includes(3));
});

import { referenceBrief } from './brief.mjs';

test('split references use calibrated bare heads and reject unknown types', () => {
  for (const [id, ratio] of Object.entries({ F0: 3.5, M0: 3.5, T0: 4, S0: 3.5, C0: 2.75 })) {
    const { lines, heads, prompt, example } = referenceBrief(id);
    assert.equal(heads, ratio);
    assert.equal((lines.sole - lines.crown) / (lines.chin - lines.crown), ratio);
    assert.ok(example && prompt.includes('排除头发、帽饰'));
  }
  assert.ok(referenceBrief('M0').lines.crown < referenceBrief('F0').lines.crown);
  assert.throws(() => referenceBrief('unknown'), /体型/);
});

import { bestMask } from './sam.mjs';

test('SAM chooses by prompt IoU, including background leakage', () => {
  const owners = Uint8Array.of(1, 1, 2, 0);
  const candidates = Uint8Array.of(1, 1, 1, 1, 1, 1, 0, 0, 1, 0, 0, 0);
  assert.equal(bestMask(candidates, owners, 1).index, 1);
  assert.throws(() => bestMask(candidates.subarray(1), owners, 1), /size mismatch/);
});

test('浅色底残留只沿透明边清除，保留金饰、深描边和内部高光', () => {
  const data = new Uint8ClampedArray(32);
  const gray = [223, 218, 230, 255], gold = [240, 177, 83, 255], ink = [27, 19, 38, 255];
  data.set([...gray, ...gray, ...ink, ...gray, ...gold, ...gray], 4);
  assert.equal(trimMatte({ data, width: 8, height: 1 }), 3);
  assert.deepEqual([...data.slice(12, 24)], [...ink, ...gray, ...gold]);
  assert.equal(data[7] + data[11] + data[27], 0);
});

test('露娜五向的帽顶和发顶外轮廓不带浅灰背景', async () => {
  for (const slot of ['hats', 'hair']) {
    const base = 'art-source/actor-parts/' + slot + '/luna';
    const image = await loadImage(base + '.png');
    const g = createCanvas(image.width, image.height).getContext('2d');
    g.drawImage(image, 0, 0);
    const [piece] = JSON.parse(readFileSync(base + '.json'));
    for (const [dir, {head}] of Object.entries(piece.views)) {
      const [, , w, h] = head.uv;
      const {data} = g.getImageData(...head.uv);
      // Sample the exterior, excluding the pale lavender stripe inside the brim.
      let columns = 0;
      for (let x = 0; x < w; x++) {
        for (let k = x * 4; k < data.length; k += 4 * w) {
          if (!data[k + 3]) continue;
          columns++;
          const [r, green, b] = data.subarray(k, k + 3);
          const min = Math.min(r, green, b);
          assert(!(min > 150 && Math.max(r, green, b) - min < 16), slot + '/' + dir + '/' + x);
          break;
        }
      }
      assert(columns > w * .9 && h > 0);
    }
  }
});
