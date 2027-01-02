import { capture, assess } from './fit.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { replay } from './replay.mjs';
import { directions, ground } from '../registry.mjs';
import { home } from './parts.mjs';
const read = (f) => JSON.parse(readFileSync(f));
const rgba = (c) => Buffer.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer);
async function pixels(f) {
  const img = await loadImage(f),
    c = createCanvas(img.width, img.height);
  c.getContext('2d').drawImage(img, 0, 0);
  return rgba(c);
}
export function checkRecipes(view, source) {
  const { bones, recipes, covered, items } = view;
  assert.deepEqual(bones, source.bones);
  assert.deepEqual(Object.keys(recipes), ['base', 'modern', 'guild']);
  assert.deepEqual(
    recipes.base,
    source.layers.filter((l) => !l.overlay).map((l) => l.name),
  );
  for (const l of source.layers.filter((l) => !l.overlay)) {
    assert.deepEqual(items[l.name].localPivot, l.localPivot);
    assert.equal(items[l.name].pivot, l.pivot);
  }
  assert.equal(items.hair.pivot, 'neck');
  for (const look of ['modern', 'guild']) {
    const stack = recipes[look];
    const collar = stack.indexOf(look + '-collarBack');
    assert(
      collar >= 0 && collar < stack.indexOf('neck') && stack.indexOf('neck') < stack.indexOf(look + '-coat'),
      'collar order',
    );
    assert.deepEqual(stack.slice(-2), ['head', 'hair'], 'shared head and hair');
    assert.deepEqual(
      covered[look],
      recipes.base.filter((id) => !stack.includes(id)),
    );
    for (const id of [
      'neck',
      'body',
      'head',
      'hair',
      ...['coat', 'pants', 'nearShoe', 'farShoe', 'nearSleeve', 'farSleeve'].map((n) => look + '-' + n),
    ])
      assert(stack.includes(id), 'missing ' + id);
    assert(
      stack.every(
        (id) => items[id] && (recipes.base.includes(id) || id === 'hair' || id.startsWith(look + '-')),
      ),
    );
    assert.equal(stack.length, new Set(stack).size);
    for (const side of ['near', 'far']) {
      if (look === 'guild') {
        const glove = 'guild-' + side + 'Glove';
        assert(
          stack.includes(glove) && stack.indexOf(glove) < stack.indexOf('guild-' + side + 'Sleeve'),
          'glove order',
        );
        assert.equal(items[glove].pivot, side + 'Wrist');
      }
      const shoe = items[look + '-' + side + 'Shoe'];
      assert.equal(shoe.pivot, side + 'Ankle');
      assert.equal(items[look + '-' + side + 'Sleeve'].pivot, side + 'Shoulder');
    }
  }
}
export async function verifyHero({ reportOnly = false } = {}) {
  const fit = capture(),
    fitting = [];
  const out = join(home, 'kit'),
    m0 = join(home, '../candidate/M0');
  const spec = read(join(out, 'assembly.json')),
    rig = read(join(m0, 'rig.json'));
  assert.equal(spec.body, 'M0');
  assert.deepEqual(spec.canvas, rig.canvas);
  assert.deepEqual(Object.keys(spec.views), directions);
  let parts = 0,
    poses = 0;
  for (const dir of directions) {
    const view = spec.views[dir];
    checkRecipes(view, rig.views[dir]);
    parts += Object.keys(view.items).length;
    for (const look of ['modern', 'guild'])
      for (const side of ['near', 'far']) {
        const id = look + '-' + side + 'Shoe',
          shoe = view.items[id];
        const tile = await loadImage(join(out, dir, id + '.png'));
        assert.equal(view.bones[shoe.pivot].xy[1] - shoe.localPivot[1] + tile.height, ground);
      }
  }
  await replay(
    out,
    async (dir, look, c) => {
      if (look !== 'base') fitting.push(assess(fit.measure(dir, look, spec.views[dir].bones)));
      const bytes = rgba(c),
        key = dir + '/' + look;
      assert(bytes.equals(await pixels(join(out, key + '.png'))), key + ' replay drift');
      if (look === 'base')
        assert(bytes.equals(await pixels(join(m0, dir + '-base.png'))), key + ' changed M0');
      let floor = 0;
      for (let n = 3; n < bytes.length; n += 4)
        if (bytes[n] >= 128) floor = Math.floor(n / (4 * c.width)) + 1;
      assert.equal(floor, ground, key + ' ground');
      poses++;
    },
    fit.observe,
  );
  assert.equal(fitting.length, 10);
  const failures = fitting.filter((r) => r.issues.length);
  if (!reportOnly) assert.equal(failures.length, 0, JSON.stringify(failures));
  return { poses, parts, fitting, failures };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  console.log(await verifyHero());
