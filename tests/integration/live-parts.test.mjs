import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../../tools/workbench/frames.mjs';
import { liveCatalog, liveParts } from '../../.agents/skills/pixel-character-factory/scripts/live-parts.mjs';

const { loadAssembly, assemblyFiles, withRecipe } = await load('assets');
const read = path => JSON.parse(readFileSync(path));
const packed = path => read('public/assets/' + path);
const data = kit => path => {
  assert.notEqual(path, assemblyFiles.common);
  if (path === assemblyFiles.kit) return kit;
  if (path === assemblyFiles.cast) return read('art-source/characters/cast.json');
  return packed(path);
};

test('七槽源图和发布包保持相同挂点，跨角色与换装共享源页', async () => {
  const { kit, images } = liveCatalog();
  const requests = new Set();
  const live = await loadAssembly(path => {
    if (path.startsWith('actors/parts/')) {
      assert(path.endsWith('.png'));
      assert(images.has(path.split('/').pop().slice(0, -4)));
      assert(!requests.has(path));
      requests.add(path);
    }
    return { path };
  }, data(kit));
  const release = await loadAssembly(() => ({}), packed);
  assert.deepEqual(live.missing, []);
  assert.deepEqual(live.catalog, release.catalog);
  assert.deepEqual(live.gear, release.gear);
  assert.deepEqual(live.cast, release.cast);
  for (const [slot, ids] of Object.entries(live.catalog)) {
    for (const id of Object.keys(ids)) {
      await live.prepare({ [slot]: id });
      for (const [dir, view] of Object.entries(live.items)) {
        const bones = view[slot][id], published = release.items[dir][slot][id];
        assert.deepEqual(Object.keys(bones).sort(), Object.keys(published).sort());
        for (const [bone, piece] of Object.entries(bones)) {
          assert(piece.source);
          assert.deepEqual(piece.box, published[bone].box, [slot, id, dir, bone].join('/'));
          assert.deepEqual(piece.uv.slice(2), published[bone].uv.slice(2));
        }
      }
    }
  }
  assert.equal(requests.size, images.size);
  const original = live.cast.mira;
  const cell = Object.keys(live.cells).find(k => live.cells[k] === original);
  const changed = withRecipe(live, cell, { ...original, slots: { ...original.slots, hair: 'navy' } });
  assert.equal(changed.items, live.items);
  assert.equal(changed.cells[cell].slots.hair, 'navy');
  assert.equal(original.slots.hair, 'mira');
});

test('源图服务拒绝任意路径，缺失引用不得退回旧图集', async () => {
  const serve = liveParts();
  for (const path of ['../cast', 'missing', 'face-common/../hair-common'])
    assert.equal(serve('/assets/actors/parts/' + path + '.png', {}), false);
  const { kit } = liveCatalog();
  kit.views.down.face.mira.head.page = 'unknown';
  await assert.rejects(loadAssembly(() => ({}), data(kit)), /缺少源图引用/);
  await assert.rejects(loadAssembly(p => p.endsWith('.png') ? null : {}, data(liveCatalog().kit)), /部件引用异常/);
});
