import { softHat, probe } from './headwear.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { registry, directory, directions } from '../registry.mjs';
import { bindPart, styleFit } from '../adapt.mjs';
import { home } from './parts.mjs';
import { painter } from './replay.mjs';
import { meter, padding } from './metrics.mjs';
const read = (f) => JSON.parse(readFileSync(f));
const root = join(directory, 'candidate');
const kit = join(home, 'kit');
const loadRig = (ref) => read(join(root, ref, 'rig.json'));
const title = (g, x, y, text) => {
  g.fillStyle = '#a5ebdf';
  g.font = 'bold 18px sans-serif';
  g.textAlign = 'center';
  g.fillText(text, x, y);
};
function board(w, h) {
  const g = createCanvas(w, h).getContext('2d');
  g.fillStyle = '#192b41';
  g.fillRect(0, 0, w, h);
  return g;
}
async function hostParts(rig, dir) {
  const v = rig.views[dir],
    atlas = await loadImage(join(root, rig.spec.reference, dir + '.png'));
  const parts = {};
  for (const item of v.layers.filter((l) => !l.overlay)) {
    const [, , w, h] = item.uv,
      c = createCanvas(w, h);
    c.getContext('2d').drawImage(atlas, ...item.uv, 0, 0, w, h);
    parts[item.name] = painter(v.bones, item, c);
  }
  return parts;
}
export async function cross(out, types = registry()) {
  mkdirSync(out, { recursive: true });
  const source = loadRig('M0'),
    manifest = read(join(kit, 'assembly.json'));
  const rows = [],
    bindings = {},
    width = types.length * 360;
  const boards = { modern: board(width, 5 * 590), guild: board(width, 5 * 590) };
  const front = board(width, 1240),
    nativeHeads = board(width, 1000),
    headwear = [],
    hat = await softHat();
  const g = createCanvas(600, 1024 + padding).getContext('2d');
  g.translate(0, padding);
  const m = meter();
  for (const [j, dir] of directions.entries()) {
    const { items, recipes } = manifest.views[dir];
    assert.deepEqual(
      manifest.views[dir].identity,
      { face: styleFit(source.spec.face, 'face', dir), hair: styleFit(source.spec.face, 'hair', dir) },
      'Rebuild: style changed',
    );
    const images = {};
    for (const id of Object.keys(items))
      if (items[id].slot !== 'base') images[id] = await loadImage(join(kit, dir, id + '.png'));
    for (const [i, p] of types.entries()) {
      const host = loadRig(p.reference),
        v = host.views[dir],
        bones = v.bones;
      assert.deepEqual(host.spec, p);
      const native = await hostParts(host, dir);
      const table = ((bindings[p.reference] ??= {})[dir] = {});
      for (const adjust of [false, true]) {
        const bound = {};
        for (const id of Object.keys(images)) {
          bound[id] = bindPart(id, items[id], source, host, dir, adjust);
          if (adjust) table[id] = bound[id];
        }
        if (adjust) {
          const cap = hat(source, host, dir);
          table['guild-hat'] = cap.fit;
          headwear.push(
            probe(
              host,
              dir,
              [native.head, painter(bones, bound.hair, images.hair), cap.draw],
              nativeHeads,
              i,
              j,
            ),
          );
          title(nativeHeads, i * 360 + 180, j * 200 + 22, p.reference + '    /    ' + dir.toUpperCase());
        }
        for (const [k, look] of ['modern', 'guild'].entries()) {
          g.clearRect(0, -padding, 600, 1024 + padding);
          for (const id of recipes[look]) {
            let draw;
            if (id === 'body' && !native.neck) continue;
            if (id === 'neck') draw = native.neck ?? native.body;
            else if (id === 'body') draw = native.body;
            else if (id.endsWith('Hand')) {
              const sleeve = bound[look + '-' + id.replace('Hand', 'Sleeve')];
              draw = native[sleeve.pivot.replace('Shoulder', 'Hand')];
            } else draw = painter(bones, bound[id], images[id]);
            draw(g);
            const segment = id.match(/(near|far)(Hand|Glove|Sleeve|Shoe)$/);
            const pivot = segment ? (bound[id] ?? bound[look + '-' + segment[1] + 'Sleeve']).pivot : null;
            m.observe(segment ? id.replace(segment[1], pivot.startsWith('near') ? 'near' : 'far') : id, draw);
          }
          const result = m.read(host, dir, look, g);
          rows.push({ ...result, mode: adjust ? 'adapted' : 'direct' });
          if (!adjust) continue;
          const sheet = boards[look];
          sheet.drawImage(g.canvas, i * 360 + 30, j * 590, 300, 592);
          title(sheet, i * 360 + 180, j * 590 + 583, p.reference + '    /    ' + dir.toUpperCase());
          if (j === 0) {
            front.drawImage(g.canvas, i * 360 + 30, k * 620, 300, 592);
            title(front, i * 360 + 180, k * 620 + 599, p.reference + '   /   ' + look.toUpperCase());
          }
        }
      }
    }
  }
  for (const [name, b] of Object.entries({ ...boards, front, nativeHeads }))
    writeFileSync(join(out, 'cross-' + name + '.png'), b.canvas.toBuffer('image/png'));
  const stats = Object.fromEntries(
    ['direct', 'adapted'].map((mode) => {
      const group = rows.filter((r) => r.mode === mode);
      return [mode, { total: group.length, passed: group.filter((r) => !r.issues.length).length }];
    }),
  );
  stats.headwear = { total: headwear.length, passed: headwear.filter((r) => !r.issues.length).length };
  const failures = [...rows.filter((r) => r.mode === 'adapted'), ...headwear].filter((r) => r.issues.length);
  const report = { source: 'M0', stats, rows, bindings, headwear, failures };
  writeFileSync(join(out, 'cross.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await cross(resolve(process.argv[2] ?? join(home, 'kit')));
  console.log(r.stats);
  if (r.failures.length) process.exitCode = 1;
  for (const x of r.failures) console.log(x.host, x.dir, x.look, x.issues);
}
