import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writePng } from '../../scripts/pixel-buffer.mjs';
import { beast, templates } from '../../scripts/art-factory/actors.mjs';
import { assemble, json } from '../../scripts/art-factory/build.mjs';
import { model, turntable } from '../../scripts/art-factory/forge.mjs';
import { paths, village } from '../../scripts/art-factory/world.mjs';
import { atlas, id, inventory, verify } from '../../scripts/art-factory/checks.mjs';
function sandbox(t) {
  const path = mkdtempSync(join(tmpdir(), 'isekai-art-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}
test('legacy producers retain every shipped pixel, including airborne contacts', (t) => {
  const path = join(sandbox(t), 'test.png');
  for (const key of templates) {
    const image = beast(key);
    assert.equal(atlas(image, 16, 4, 2, key).boxes.length, 64);
    writePng(path, image);
    assert.deepEqual(readFileSync(path), readFileSync('public/assets/monsters/' + key + '.png'), key);
  }
});
test('reject invalid gutters, anchor drift and empty cells', () => {
  const a = beast('forest_wolf');
  const check = () => atlas(a, 16, 4, 2, 'forest_wolf');
  a.data[3] = 255;
  assert.throws(check, /Gutter/);
  a.data[3] = 0;
  a.data[(85 * a.w + 32) * 4 + 3] = 255;
  assert.throws(check, /Foot/);
  a.data.fill(0);
  assert.throws(check, /Empty/);
  assert.throws(() => atlas(a, -2, 4), /dimensions/);
});
test('eight orthographic views use stable dimensions with no cropping', () => {
  for (const kind of ['sword', 'hammer', 'lantern']) {
    const mesh = model(kind);
    const a = turntable(mesh, kind === 'lantern', 23);
    assert.equal(atlas(a, 8, 1).w, 256);
    assert.deepEqual(turntable(mesh, kind === 'lantern', 23), a);
  }
});
test('district consumes a fixed layout, roads meet and lamps stay inside', () => {
  const a = paths(27, false),
    b = paths(27, true);
  assert.notDeepEqual(a.data, b.data);
  const at = (m, x, y) =>
    Array.from(
      a.data.slice(
        ((m >> 2) * 16 * 64 + (m % 4) * 16 + y * 64 + x) * 4,
        ((m >> 2) * 16 * 64 + (m % 4) * 16 + y * 64 + x) * 4 + 4,
      ),
    );
  for (let i = 0; i < 16; i++) {
    assert.deepEqual(at(2, 15, i), at(8, 0, i));
    assert.deepEqual(at(4, i, 15), at(1, i, 0));
  }
  assert.throws(() => village(['.', '..'], a), /district/);
  assert.throws(() => village(['+'], a), /clipped/);
});
test('batch receipt catches content mutation and extra files', (t) => {
  const dir = sandbox(t);
  assert.throws(() => id('../bad'));
  assert.throws(() => verify(dir));
  writeFileSync(join(dir, 'model'), 'stable');
  json(join(dir, 'receipt.json'), { accepted: true, files: inventory(dir) });
  assert.ok(verify(dir).accepted);
  writeFileSync(join(dir, 'model'), 'changed');
  assert.throws(() => verify(dir), /changed/);
  writeFileSync(join(dir, 'model'), 'stable');
  writeFileSync(join(dir, 'extra'), 'new');
  assert.throws(() => verify(dir), /changed/);
});
test('runtime textures retain original lossless bytes and reference density', async (t) => {
  const work = mkdtempSync(join(process.cwd(), '.art-test-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const file = join(work, 'spec.json'),
    source = 'public/assets/ai/interiors/moon-deer/bar_counter.webp';
  json(file, {
    version: 1,
    items: [{ type: 'texture', id: 'bar', source, w: 300, h: 162, anchor: [150, 156], density: 3 }],
  });
  const [item] = await assemble(file, work);
  assert.equal(item.density, 3);
  assert.deepEqual(readFileSync(join(work, 'bar/source.webp')), readFileSync(source));
  await assert.rejects(assemble(file, work), /EEXIST/);
});
