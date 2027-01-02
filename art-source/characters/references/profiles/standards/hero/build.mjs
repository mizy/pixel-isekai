import { gloves, lining } from './hands.mjs';
import { styleFit } from '../adapt.mjs';
import { collar } from './collar.mjs';
import { createCanvas, loadImage, Path2D } from '@napi-rs/canvas';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { home, parts } from './parts.mjs';
import { directions, axis, ground } from '../registry.mjs';
import { replay } from './replay.mjs';
const out = join(home, 'kit');
const base = join(home, '../candidate/M0');
const rig = JSON.parse(readFileSync(join(base, 'rig.json')));
const identity = await parts('identity');
const wardrobes = { modern: await parts('modern'), guild: await parts('guild') };
const save = (file, c) => writeFileSync(join(out, file + '.png'), c.toBuffer('image/png'));
const manifest = { body: 'M0', canvas: rig.canvas, views: {} };
function scarf() {
  const g = createCanvas(180, 120).getContext('2d');
  for (const [fill, path] of [
    ['#c68129', 'M5 6 Q83 29 123 26 Q178 37 151 113 Q120 84 81 88 Q42 69 5 6Z'],
    ['#ffcf6a', 'M6 6 Q61 32 115 19 Q179 11 169 101 Q150 70 99 62 Q46 53 6 6Z'],
  ]) {
    g.fillStyle = fill;
    g.lineWidth = 5;
    g.strokeStyle = '#381d17';
    const p = new Path2D(path);
    g.fill(p);
    g.stroke(p);
  }
  g.fillStyle = '#ffe19a';
  g.fill(new Path2D('M43 21 Q83 42 120 32 Q148 29 158 58 Q136 39 111 44 Q76 51 43 21Z'));
  g.fillStyle = '#995523';
  g.fill(new Path2D('M48 50 Q114 80 138 98 Q91 79 77 82Z'));
  return g.canvas;
}
for (const [i, dir] of directions.entries()) {
  mkdirSync(join(out, dir), { recursive: true });
  const { bones, layers } = rig.views[dir];
  const atlas = await loadImage(join(base, dir + '.png'));
  const view = (manifest.views[dir] = { bones, items: {}, recipes: {} });
  function add(id, slot, pivot, image, cx, top, width, height, flip = false, angle = 0) {
    const w = Math.round(width),
      h = Math.round(height);
    const g = createCanvas(w, h).getContext('2d');
    if (flip) {
      g.translate(w, 0);
      g.scale(-1, 1);
    }
    if (id === 'guild-lining') g.imageSmoothingEnabled = false;
    g.drawImage(image, 0, 0, w, h);
    if (id === 'hair' && dir === 'down') {
      // Keep the lower ear visible under the side locks, in head-local coordinates.
      g.save();
      g.translate(axis - Math.round(cx - w / 2), bones.neck.xy[1] - Math.round(top));
      g.globalCompositeOperation = 'destination-out';
      for (const sign of [-1, 1]) {
        g.save();
        g.scale(sign, 1);
        g.fill(new Path2D('M139 -92 Q161 -69 153 -25 L101 -27 Q125 -47 139 -92Z'));
        g.restore();
      }
      g.restore();
    }
    const [x, y] = bones[pivot].xy;
    view.items[id] = {
      slot,
      pivot,
      localPivot: [x - Math.round(cx - w / 2), y - Math.round(top)].map((v) => +v.toFixed(2)),
      angle,
    };
    if (id.startsWith('guild-') && id.endsWith('Sleeve')) {
      const glove = id.replace('Sleeve', 'Glove');
      const { tile, binding } = gloves(g.canvas, dir, flip, view.items[id], bones);
      view.items[glove] = binding;
      save(dir + '/' + glove, tile);
    }
    save(dir + '/' + id, g.canvas);
  }
  const bare = [];
  for (const l of layers.filter((l) => !l.overlay)) {
    const [x, y, w, h] = l.uv;
    const c = createCanvas(w, h);
    c.getContext('2d').drawImage(atlas, x, y, w, h, 0, 0, w, h);
    save(dir + '/' + l.name, c);
    view.items[l.name] = {
      slot: l.name === 'head' ? 'face' : 'base',
      pivot: l.pivot,
      localPivot: l.localPivot,
      angle: 0,
    };
    bare.push(l.name);
  }
  view.recipes.base = bare;
  const hair = styleFit(rig.spec.face, 'hair', dir);
  const chin = bones.neck.xy[1];
  view.identity = { face: styleFit(rig.spec.face, 'face', dir), hair };
  add(
    'hair',
    'hair',
    'neck',
    identity[1][i],
    axis + [0, -6, -10, -7, 0][i] * hair.scaleX + hair.offsetX,
    chin + ([51, 54, 51, 55, 55][i] - chin) * hair.scaleY + hair.offsetY,
    [389, 385, 355, 365, 388][i] * hair.scaleX,
    [305, 305, 312, 317, 322][i] * hair.scaleY,
  );
  for (const [look, rows] of Object.entries(wardrobes)) {
    const m = look === 'modern',
      name = (s) => look + '-' + s;
    const [torso, arm, pants, shoe] = rows.map((row) => row[i]);
    const stack = ['body'];
    if (!m) {
      add(name('scarf'), 'coat', 'chest', scarf(), [450, 195, 208, 183, 180][i], 404, 158, 119, i > 0);
      stack.push(name('scarf'));
    }
    const width = (m ? [225, 200, 159, 182, 218] : [381, 341, 259, 305, 358])[i];
    const { front, back, top } = collar(torso, width, m ? 234 : 472, m, i);
    add(name('collarBack'), 'coat', 'chest', back, axis, top, back.width, back.height);
    stack.push(name('collarBack'), 'neck');
    const sleeve = (s) => {
      const [x, y] = bones[s + 'Shoulder'].xy;
      const [u, v] = bones[s + 'Wrist'].xy;

      const part = name(s + 'Sleeve');
      // Tile width, outward shift, cap drop, rotation gain, baked wrist offset.
      const front = m ? [80, 2, 9, 1, 0] : [85, 6, 28, 1, 0];
      const back = m ? [80, 1, 13, 1, 0] : [85, 4, 22, 0.88, 0];
      const diagonal = m ? [90, -9, 10, 1, 8] : [96, 10, 13, 1, 17];
      const cuts = {
        down: front,
        se: [m ? 90 : 93, 0, 0, 0.53, 0],
        right: m ? [90, 0, 0, 1, 0] : [93, -12, 0, 1, s === 'near' ? 13 : -13],
        ne: s === 'near' ? diagonal : [back[0], back[1], back[2], 0.53, 0],
        up: back,
      };
      const [width, outward, drop, gain, lean] = cuts[dir];
      const shift = dir === 'right' ? outward : Math.sign(x - axis) * outward;
      const angle = -Math.atan2(u - x - shift - lean, v - y) * gain;
      const sl = m && i === 0 && s === 'far' ? rows[1][2] : arm;
      add(
        part,
        'coat',
        s + 'Shoulder',
        sl,
        x + shift,
        y - 32 + drop,
        width,
        (m ? 221 : 275) - drop,
        s === 'far',
        angle,
      );
      stack.push(m ? s + 'Hand' : name(s + 'Glove'));
      stack.push(part);
    };
    if (i > 0 && i < 4) sleeve('far');
    if (!m && dir === 'right') {
      add(name('lining'), 'skirt', 'waist', lining(), 349, 570, 160, 268);
      stack.push(name('lining'));
    }
    add(
      name('pants'),
      'skirt',
      'waist',
      pants,
      axis,
      544,
      (m ? [201, 175, 115, 171, 198] : [185, 170, 110, 167, 182])[i],
      m ? 352 : 315,
    );
    stack.push(name('pants'));
    for (const s of ['far', 'near']) {
      const x = bones[s + 'Ankle'].xy[0] + [0, 10, 17, 10, 0][i];
      const h = m ? 111 : 161;
      add(
        name(s + 'Shoe'),
        'shoes',
        s + 'Ankle',
        shoe,
        x,
        ground - h,
        (m ? [94, 108, 132, 106, 95] : [99, 111, 137, 112, 98])[i],
        h,
        (i === 0 || i === 4) && s === 'far',
      );
      stack.push(name(s + 'Shoe'));
    }
    if (!m && i < 2) {
      const t = createCanvas(130, 88).getContext('2d');
      t.fillStyle = '#46394a';
      t.strokeStyle = '#171321';
      t.lineWidth = 6;
      const hem = new Path2D('M13 4 H115 L128 83 L74 79 L65 31 L55 79 L3 83Z');
      t.fill(hem);
      t.stroke(hem);
      t.fillStyle = '#645064';
      t.fill(new Path2D('M23 25 L45 23 L38 72 L16 74Z M91 24 L110 33 L115 76 L98 74Z'));
      add(name('tunic'), 'coat', 'waist', t.canvas, axis + i * 26, 560, i ? 94 : 127, 84);
      stack.push(name('tunic'));
    }

    add(name('coat'), 'coat', 'chest', front, axis, top, width, front.height);
    stack.push(name('coat'));
    if (i === 4 || i === 0) sleeve('far');
    sleeve('near');
    stack.push('head', 'hair');
    view.recipes[look] = stack;
    view.covered ??= {};
    view.covered[look] = bare.filter((id) => !stack.includes(id));
  }
}
writeFileSync(join(out, 'assembly.json'), JSON.stringify(manifest, null, 2) + '\n');
await replay(out);
