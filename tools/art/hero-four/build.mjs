import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { build, front } from './rig.mjs';
import { actions } from './motion.mjs';

export async function heroFour(out) {
  const down = await build('down', join(out, 'down')),
    up = await build('up', join(out, 'up')),
    right = await build('right', join(out, 'right'));
  const atlas = await loadImage(join(front, 'atlas.png'));
  const walk = JSON.parse(readFileSync(join(front, 'frames.json'))).frames;
  assert.equal(walk.length, actions.walk[1]);
  const v5 = createCanvas(1152, 1408),
    g = v5.getContext('2d');
  const view = createCanvas(540, 340),
    ctx = view.getContext('2d');
  const frames = [],
    clips = [];
  for (const [id, [name, n]] of Object.entries(actions)) {
    const folder = join(out, id);
    mkdirSync(folder);
    clips.push({ id, name, start: frames.length, count: n });
    const seen = [new Set(), new Set(), new Set()];
    for (let i = 0; i < n; i++) {
      ctx.clearRect(0, 0, 540, 340);
      if (id === 'walk') {
        g.clearRect(0, 0, 1152, 1408);
        g.drawImage(atlas, ...walk[i].rect, 224, 279, 704, 1088);
      }
      const cells = [id === 'walk' ? v5 : down(id, i), right(id, i), up(id, i)];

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
          const data = await cell.encode('webp', 90);
          seen[j].add(data.subarray(0, 128).toString('base64'));
          writeFileSync(join(folder, j + '-' + i + '.webp'), data);
        }),
      );
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.translate(135 + (k % 2) * 270, Math.floor(k / 2) * 161 - 8);
        if (k === 2) ctx.scale(-1, 1);
        ctx.drawImage(cells[[0, 2, 1, 1][k]], -70, 0, 140, 171);
        ctx.restore();
      }
      ctx.font = 'bold 14px "Heiti SC", sans-serif';
      ctx.fillStyle = '#a2ffe4';
      ctx.textAlign = 'center';
      ctx.fillText(name, 270, 170);
      frames.push('data:image/webp;base64,' + view.toBuffer('image/webp', 89).toString('base64'));
    }
    assert(
      seen.every((set) => set.size > 1),
      id + ' static',
    );
  }
  const manifest = {
    clips,
    views: { down: 0, up: 2, right: 1, left: { index: 1, mirror: true } },
    pattern: '{id}/{index}-{frame}.webp',
    size: [1152, 1408],
    anchor: [576, 1320],
    fps: 25,
  };
  writeFileSync(join(out, 'motion.json'), JSON.stringify(manifest, null, 2));
  return {
    ...manifest,
    frames,
    summary: `高清主角 · 4 向 × ${clips.length} 动作`,
    check: '25 FPS · 左向镜像 · 正面行走沿用 V5 · 已检查边界和动态变化',
  };
}
