import { infer, refine } from './sam.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { classify, segment, seam, slots } from './segment.mjs';
import { review } from './review.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    auto: { type: 'boolean' },
    sam: { type: 'boolean' },
    review: { type: 'boolean' },
    source: { type: 'string' },
    mask: { type: 'string' },
  },
});
const [actor] = positionals;
if (values.auto && values.review) throw Error('请单独运行 --auto 或 --review');
if (!actor || !/^[a-z0-9_-]+$/.test(actor) || positionals.length !== 1)
  throw Error('pnpm character:split luna --auto');
const root = '.verify/character-split/' + actor + (values.sam ? '/sam' : '');
const base = 'art-source/characters/' + actor + '/standing/';
const source = values.source ?? base + 'concept.png',
  maskFile = values.mask ?? base + 'semantic.png';
const visual = async (p) => loadImage(readFileSync(p));
const img = await visual(source),
  w = img.width,
  h = img.height;
const canvas = (x = w, y = h) => createCanvas(x, y).getContext('2d');
const g = canvas();
g.drawImage(img, 0, 0);
const src = g.getImageData(0, 0, w, h).data;
mkdirSync(root, { recursive: true });
const json = (n, data) => writeFileSync(root + '/' + n + '.json', JSON.stringify(data, null, 2) + '\n');
if (!values.review) {
  const map = await visual(maskFile);
  if (Math.abs(map.width / map.height / (w / h) - 1) > 0.015) throw Error('分区图宽高比不符');
  g.clearRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  g.drawImage(map, 0, 0, w, h);
  const { mask, views } = classify(g.getImageData(0, 0, w, h).data, w, h);
  const { ids, fg, count, miss } = segment(src, mask, w, h);
  const dirs = ['down', 'se', 'right', 'ne', 'up'],
    parts = {},
    groups = [];
  function exportLayers(dir, group) {
    const items = [];
    for (const [id, pixels] of group) {
      let l = w,
        r = -1,
        t = h,
        b = -1;
      for (const k of pixels) {
        const x = k % w,
          y = Math.floor(k / w);
        l = Math.min(l, x);
        r = Math.max(r, x);
        t = Math.min(t, y);
        b = Math.max(b, y);
      }
      const tile = canvas(r - l + 1, b - t + 1),
        image = tile.createImageData(r - l + 1, b - t + 1);
      for (const k of pixels) {
        const dest = (Math.floor(k / w) - t) * (r - l + 1) + (k % w) - l;
        image.data.set(src.subarray(k * 4, k * 4 + 4), dest * 4);
      }
      tile.putImageData(image, 0, 0);
      writeFileSync(root + '/' + dir + '/' + id + '.png', tile.canvas.toBuffer('image/png'));
      items.push({ id, x: l, y: t, width: r - l + 1, height: b - t + 1, area: pixels.length });
    }
    parts[dir] = items;
  }

  for (const [i, v] of views.entries()) {
    const dir = dirs[i],
      group = new Map(),
      split = seam(ids, src, w, v);
    const center = (v.left + v.right) / 2;
    mkdirSync(root + '/' + dir, { recursive: true });
    for (let y = 0; y < h; y++)
      for (let x = v.start; x < v.end; x++) {
        const k = y * w + x;
        if (!ids[k]) continue;
        let id = slots[ids[k]];
        if (id === 'leg' || id === 'boot') id += i === 2 ? 0 : Number(x >= split[y]);
        if (id === 'sleeve' || id === 'hand') id += i === 2 ? 0 : Number(x >= center);
        if (!group.has(id)) group.set(id, []);
        group.get(id).push(k);
      }
    groups.push(group);
    exportLayers(dir, group);
  }
  if (values.sam) {
    json('assembly', { source, maskFile, w, h, views, parts, count, miss });
    infer(root);
    const stats = {};
    for (const [i, dir] of dirs.entries()) {
      const result = refine(groups[i], views[i], w, h, root, dir);
      stats[dir] = result.stats;
      exportLayers(dir, result.output);
    }
    json('sam', stats);
  }
  json('assembly', { source, maskFile, w, h, views, parts, count, miss });
  writeFileSync(root + '/foreground.bin', fg);
}
const manifest = JSON.parse(readFileSync(root + '/assembly.json'));
if (manifest.w !== w || manifest.h !== h || manifest.source !== source) throw Error('输入已变更，请重新拆件');
const metrics = await review({
  root,
  manifest,
  src,
  canvas,
  visual,
  fg: readFileSync(root + '/foreground.bin'),
});
json('metrics', metrics);
console.log(root, metrics);
if (metrics.coverage < 0.99 || metrics.overlap || metrics.mismatch || metrics.unexpected)
  process.exitCode = 1;
