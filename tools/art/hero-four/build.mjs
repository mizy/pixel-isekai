import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { build, front } from './rig.mjs';
import { command } from 'mz-animate';
import { actions } from './motion.mjs';

export async function heroFour(out, { exportCells = true } = {}) {
  const project = join(out, 'edit');
  const input = JSON.parse(readFileSync(join(front, 'input.json')));
  for (const [op, args] of [
    ['new', { root: front, input }],
    ['bind', { base: 1 }],
  ]) {
    const r = await command(op, { project, ...args });
    assert(r.ok, '正面网格工程生成失败');
  }
  const down = await build('down', join(out, 'down')),
    up = await build('up', join(out, 'up')),
    right = await build('right', join(out, 'right')),
    se = await build('se', join(out, 'se')),
    ne = await build('ne', join(out, 'ne'));
  const atlas = await loadImage(join(front, 'atlas.png'));
  const walk = JSON.parse(readFileSync(join(front, 'frames.json'))).frames;
  assert.equal(walk.length, actions.walk[1]);
  const v5 = createCanvas(1152, 1408),
    g = v5.getContext('2d');
  let samples = 0;
  const clips = [];
  for (const [id, [name, n]] of Object.entries(actions)) {
    const folder = join(out, id);
    if (exportCells) mkdirSync(folder);
    clips.push({ id, name, start: samples, count: n });
    const seen = Array.from({ length: 5 }, () => new Set());
    for (let i = 0; i < n; i++) {
      samples++;
      if (id === 'walk') {
        g.clearRect(0, 0, 1152, 1408);
        g.drawImage(atlas, ...walk[i].rect, 224, 279, 704, 1088);
      }
      const cells = [id === 'walk' ? v5 : down(id, i), right(id, i), up(id, i), se(id, i), ne(id, i)];

      await Promise.all(
        cells.map(async (cell, j) => {
          const c = cell.getContext('2d');
          const edge = (...rect) => c.getImageData(...rect).data.some((a, k) => k % 4 === 3 && a > 100);
          assert(
            !edge(0, 0, 1152, 2) &&
              !edge(0, 1406, 1152, 2) &&
              !edge(0, 0, 2, 1408) &&
              !edge(1150, 0, 2, 1408),
            id + ' clipped ' + j + ' ' + i,
          );
          if (seen[j].size < 2) {
            const pixels = cell.data();
            if (!seen[j].size || !seen[j].values().next().value.equals(pixels))
              seen[j].add(Buffer.from(pixels));
          }
          if (exportCells) writeFileSync(join(folder, j + '-' + i + '.webp'), await cell.encode('webp', 90));
        }),
      );
    }
    assert(
      seen.every((set) => set.size > 1),
      id + ' static',
    );
  }
  const manifest = {
    clips,
    views: {
      down: 0,
      up: 2,
      right: 1,
      left: { index: 1, mirror: true },
      se: 3,
      ne: 4,
      sw: { index: 3, mirror: true },
      nw: { index: 4, mirror: true },
    },
    frontProject: true,
    pattern: exportCells ? '{id}/{index}-{frame}.webp' : undefined,
    size: [1152, 1408],
    anchor: [576, 1320],
    fps: 25,
  };
  writeFileSync(join(out, 'motion.json'), JSON.stringify(manifest, null, 2));
  return {
    ...manifest,
    samples,
    summary: `高清主角 · 8 向 × ${clips.length} 动作`,
    check: '25 FPS · 左向镜像 · 正面行走沿用 V5 · 已检查边界和动态变化',
  };
}
