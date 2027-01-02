import { parts } from './hero/parts.mjs';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
import { proportionStatus, registry, directory, directions, ground, axis } from './registry.mjs';
import { drawMira } from './mira.mjs';
import { draw } from './draw.mjs';
const atlasDir = 'art-source/actor-parts/faces';
const faces = new Map();
for (const path of readdirSync(atlasDir).filter((f) => f.endsWith('.json'))) {
  for (const { id, views } of JSON.parse(readFileSync(join(atlasDir, path))))
    faces.set(id, { views, file: join(atlasDir, path.replace('.json', '.png')) });
}
function box(tile, threshold = 128) {
  const w = tile.width,
    a = tile.getContext('2d').getImageData(0, 0, w, tile.height).data;
  let x = w,
    y = tile.height,
    r = 0,
    b = 0;
  for (let i = 3; i < a.length; i += 4)
    if (a[i] >= threshold) {
      const u = (i >> 2) % w,
        v = Math.floor(i / 4 / w);
      x = Math.min(x, u);
      y = Math.min(y, v);
      r = Math.max(r, u + 1);
      b = Math.max(b, v + 1);
    }
  assert(r > x && b > y, 'empty component');
  return [x, y, r - x, b - y];
}
function faceImage(image, uv) {
  const c = createCanvas(uv[2], uv[3]);
  c.getContext('2d').drawImage(image, ...uv, 0, 0, c.width, c.height);
  const rect = box(c);
  const cut = createCanvas(rect[2], rect[3]);
  cut.getContext('2d').drawImage(c, -rect[0], -rect[1]);
  return cut;
}
function sheet(w, h) {
  const ctx = createCanvas(w, h).getContext('2d');
  ctx.fillStyle = '#1c3046';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  return ctx;
}
function label(ctx, x, y, text, color = '#e5ebf2', size = 17) {
  ctx.fillStyle = color;
  ctx.font = 'bold ' + size + 'px sans-serif';
  ctx.fillText(text, x, y);
}
function png(path, c) {
  writeFileSync(path, c.toBuffer('image/png'));
}
function save(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}
function bones(g, sk) {
  for (const [key, node] of Object.entries(sk.bones)) {
    if (!node.parent) continue;
    const a = sk.bones[node.parent].xy;
    g.strokeStyle = '#123144';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(...node.xy);
    g.stroke();
    g.strokeStyle = '#5de2d4';
    g.lineWidth = 3;
    g.stroke();
  }
  for (const node of Object.values(sk.bones)) {
    g.fillStyle = '#ffda7b';
    g.strokeStyle = '#1c3046';
    g.beginPath();
    g.arc(...node.xy, 6, 0, 2 * Math.PI);
    g.fill();
    g.stroke();
  }
}
export async function build(types, out) {
  mkdirSync(out, { recursive: true });
  const lineup = sheet(370 * types.length, 852);
  const summary = [];
  for (const [i, p] of types.entries()) {
    const heads = p.face === 'hero-modern' ? (await parts('identity'))[0] : null;
    const src = faces.get(p.face);
    assert(heads || src, 'Unknown face ' + p.face);
    const img = heads ? null : await loadImage(src.file);
    const chart = sheet(1650, 1320),
      root = join(out, p.reference);
    mkdirSync(root, { recursive: true });
    const views = {};
    for (const [j, dir] of directions.entries()) {
      const { sk, output } = await (p.reference === 'F0' ? drawMira : draw)(
        p,
        dir,
        heads ? heads[j] : faceImage(img, src.views[dir].head.uv),
      );
      const tile = createCanvas(600, 1024),
        g = tile.getContext('2d');
      const base = createCanvas(600, 1024).getContext('2d');
      const pack = createCanvas(1200, 1536),
        ctx = pack.getContext('2d');
      let x = 2,
        y = 2,
        h = 0;
      const layers = [];
      for (const { name, pivot, tip, tile: part } of output) {
        const [left, top, w, height] = box(part);
        const [u, v, rw, rh] = p.reference === 'F0' ? box(part, 1) : [left, top, w, height];
        const rect = [u - 1, v - 1, rw + 2, rh + 2];
        assert(left > 0 && top > 0 && left + w < 600 && top + height < 1024, name + ' clipped');
        if (x + rect[2] >= 1200) {
          x = 2;
          y += h + 3;
          h = 0;
        }
        assert(y + rect[3] < 1536);
        const uv = [x, y, rect[2], rect[3]];
        ctx.drawImage(part, ...rect, ...uv);
        const [px, py] = sk.bones[pivot].xy;
        const overlay = name === 'shirt' || name.endsWith('Sleeve');
        if (!overlay) base.drawImage(pack, ...uv, ...rect);
        layers.push({
          name,
          overlay,
          pivot,
          tip,
          uv,
          origin: rect.slice(0, 2),
          localPivot: [px - rect[0], py - rect[1]].map((v) => +v.toFixed(2)),
          bounds: [left, top, w, height],
        });
        g.drawImage(pack, ...uv, ...rect);
        x += rect[2] + 3;
        h = Math.max(h, rect[3]);
      }
      const a = box(tile);
      const head = layers.find((l) => l.name === 'head').bounds;
      const ratio = (a[1] + a[3] - head[1]) / head[3];
      views[dir] = { bounds: a, ratio, bones: sk.bones, layers };
      png(join(root, dir + '.png'), pack);
      png(join(root, dir + '-assembled.png'), tile);
      png(join(root, dir + '-base.png'), base.canvas);
      const left = j * 330;
      chart.drawImage(tile, left - 24, 15, 378, 645);
      label(chart, left + 165, 672, dir.toUpperCase(), p.accent);
      if (!j) {
        const mid = i * 370 + 185;
        lineup.drawImage(tile, mid - 219, 16, 438, 747.52);
        const start = 16 + sk.top * 0.73,
          end = 16 + ground * 0.73,
          ruler = mid - 168;
        lineup.fillStyle = '#b5c6d8aa';
        lineup.fillRect(ruler, start, 1, end - start);
        for (let step = 0; step <= ratio; step++) {
          const y = start + step * p.head * 0.73;
          lineup.fillRect(ruler, y, step < 2 ? 64 : 12, 1);
        }
        lineup.fillRect(ruler, end, 12, 1);
        label(lineup, mid, 782, p.reference + '    ' + p.id.toUpperCase(), p.accent, 20);
        label(
          lineup,
          mid,
          815,
          p.height + ' px    /    ' + p.head + ' px    =    ' + ratio.toFixed(2) + ' H',
        );
      }
      bones(base, sk);
      chart.drawImage(base.canvas, left - 15, 681, 360, 614.4);
    }
    save(join(root, 'rig.json'), { spec: p, canvas: [600, 1024], ground, axis, views });
    png(join(root, 'sheet.png'), chart.canvas);
    summary.push({
      id: p.id,
      reference: p.reference,
      head: p.head,
      height: p.height,
      ratio: p.height / p.head,
      views: directions.length,
      layers: views.down.layers.length,
      proportions: proportionStatus(p),
      status: 'review',
    });
  }
  lineup.fillStyle = '#bdcddd66';
  lineup.fillRect(16, ground * 0.73 + 16, lineup.canvas.width - 32, 1);
  png(join(out, 'lineup.png'), lineup.canvas);
  save(join(out, 'index.json'), summary);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await build(registry(process.argv[3]), resolve(process.argv[2] ?? join(directory, 'candidate')));
