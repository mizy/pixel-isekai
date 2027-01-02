import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actorInventory, tagIndex, validateAtlas } from '../../../../tools/workbench/actor-inventory.mjs';
import { read, dirs, folders, parts } from './actor-source.mjs';
import { load } from '../../../../tools/workbench/frames.mjs';

test('actor source keys, tags, startup items and both references are covered', async () => {
  const { index, extra } = actorInventory();
  const kit = read('public/assets/actors/catalog.json').names;
  const common = read('public/assets/actors/parts/common.json').catalog;
  const keys = Object.keys(folders).flatMap((slot) =>
    [...Object.keys(kit[slot]), ...Object.keys(common[slot])].map((id) => slot + '/' + id),
  );
  assert.deepEqual(keys.sort(), Object.keys(index).sort());
  assert(keys.length >= 192);
  assert.deepEqual(index['hair/mira'].genderTags, ['female']);
  assert.deepEqual(index['face/dawn'].genderTags, ['male']);
  assert.deepEqual(index['coat/sunny-coat'].ageGroups, ['child']);
  assert.deepEqual(index['hair/navy'].genderTags, ['male', 'female']);
  assert(index['coat/mira'].actors.includes('mira'));
  assert(index['socks/guard-trousers'].gear.includes('guard-trousers'));
  assert(index['hair/dot-rosa-hair'].trials.includes('T0'));
  assert(extra.some((x) => x.id === 'M0/guild-lining'));
  for (const e of extra) assert(e.genderTags.every((t) => ['male', 'female'].includes(t)));
  const world = (await load('world')).createWorldQuery().npcSpawns;
  const cast = read('art-source/characters/cast.json');
  const { residentLooks } = await load('assets');
  for (const { id } of world) assert(cast[id] && residentLooks.some((r) => r.actorId === id), id);
});
test('unclassified, duplicate, stale or ambiguous tags cannot enter the catalog', () => {
  const item = { genderTags: ['male'], ageGroups: ['adult'], keys: ['face/test'], evidence: '设计稿' };
  assert.throws(() => tagIndex([{ ...item, genderTags: [] }]), /性别/);
  assert.throws(() => tagIndex([{ ...item, genderTags: ['child'] }]), /性别/);
  assert.throws(() => tagIndex([item, item]), /重复标注/);
  assert.throws(() => actorInventory([]), /孤立标签/);
  assert.throws(() => actorInventory([{ items: [{ slot: 'face', id: 'test' }], slot: 'face' }]), /未标注/);
  assert.throws(
    () => actorInventory([{ items: [{ slot: 'face', id: 'mira', views: {} }], slot: 'face' }]),
    /缺方向/,
  );
});
test('invalid source bounds and attachment names fail before preview', async () => {
  const batch = { slot: 'face', image: parts + 'faces/common.png', items: read(parts + 'faces/common.json') };
  await validateAtlas(batch);
  const layer = batch.items[0].views[dirs[0]].head;
  layer.uv[0] = -1;
  await assert.rejects(validateAtlas(batch), /越界/);
  layer.uv[0] = 0;
  batch.items[0].views.down.bogus = layer;
  await assert.rejects(validateAtlas(batch), /未知骨点/);
});
