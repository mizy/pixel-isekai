import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadImage } from '@napi-rs/canvas';
import { read } from '../../tools/scenes/store.mjs';
import { makeAsset, compose } from '../../tools/scenes/art.mjs';
import { layout } from '../../tools/maps/layout.mjs';
const batch = read('tools/scenes/batch.json');
const assets = [],
  images = [];
for (const group of batch.groups)
  for (const type of group.types)
    for (let i = 1; i <= group.variants; i++) {
      const { record, png } = await makeAsset(type, i, batch.seed);
      assets.push(record);
      images.push(png);
    }
const sample = () => read('tools/maps/street.json');
for (const def of batch.custom) {
  const { record, png } = await compose(def);
  assets.push(record);
  images.push(png);
}
test('新配方可直接进入室内外布局，越界素材和错误门位拒绝', async () => {
  const room = { size: [10, 9], items: ['reading'] };
  const [street, inside] = layout({ ...sample(), outside: [{ type: 'riverside', room }, 'produce'] }, assets);
  assert.equal(street.placed.length, 2);
  assert.equal(inside.placed[0].asset, 'reading-1');
  const def = batch.custom.find((v) => v.type === 'riverside');
  await assert.rejects(compose({ ...def, door: def.w }), /门位/);
  await assert.rejects(compose({ ...def, w: 6 }), /越界/);
  await assert.rejects(compose({ ...def, layers: [{ path: '../outside.png', box: [0, 0, 1, 1] }] }), /图层无效/);
});
test('场景批次按逻辑格输出透明图，山体可复现且不同变体有差异', async () => {
  assert.equal(new Set(assets.map((a) => a.id)).size, assets.length);
  for (const [i, a] of assets.entries()) {
    const img = await loadImage(images[i]);
    assert.deepEqual([img.width, img.height], [48 * a.w, 48 * a.h]);
  }
  const ridge = (await makeAsset('ridge', 1, batch.seed)).png;
  assert.deepEqual(ridge, images[assets.findIndex((a) => a.id === 'ridge-1')]);
  assert.notDeepEqual(ridge, (await makeAsset('ridge', 2, batch.seed)).png);
  await assert.rejects(makeAsset('missing', 1, 0), /未知类型/);
});
test('样板每户独立进出，室外道路完整，布局可复现', () => {
  const result = layout(sample(), assets);
  assert.deepEqual(result, layout(sample(), assets));
  const [street, ...rooms] = result;
  assert.equal(rooms.length, 4);
  assert.match(street.rows[sample().road], /^=+$/);
  for (const room of rooms) {
    const [x, y] = room.returnTo;
    assert.deepEqual(street.placed.find((p) => p.id === room.id).entry, [x, y]);
    assert.equal(street.rows[y][x], 'D');
    assert.equal(room.rows.at(-1)[room.start[0]], 'D');
    assert.equal(room.walkable, room.rows.join('').replaceAll('#', '').length);
  }
});
test('无坐标请求可复用建筑，房间独立', () => {
  const room = { size: [9, 8], items: ['bed', 'stove'] };
  const [street, a, b] = layout(
    {
      ...sample(),
      outside: [
        { type: 'farm', room },
        { type: 'farm', room },
      ],
    },
    assets,
  );
  assert.notDeepEqual(a.returnTo, b.returnTo);
  assert.equal(street.placed.length, 2);
  assert.notEqual(a.id, b.id);
});
test('拒绝无室内、占道、越界、重复、叠放、用途冲突、室内死角和堵门', () => {
  const check = (outside, pattern) => assert.throws(() => layout({ ...sample(), outside }, assets), pattern);
  check(['farm'], /独立房间/);
  check([{ type: 'bench', at: [2, 17] }], /堵路/);
  check([{ type: 'cart', at: [-1, 2] }], /越界/);
  check(
    [
      { type: 'tree', id: 'a' },
      { type: 'tree', id: 'a' },
    ],
    /重复/,
  );
  check(
    [
      { type: 'cart', at: [2, 2] },
      { type: 'tree', at: [2, 2] },
    ],
    /重叠/,
  );
  check(['chair'], /用途/);
  const house = (items) => [{ type: 'farm', room: { size: [7, 7], items } }];
  check(
    house([
      { type: 'chair', at: [1, 2] },
      { type: 'chair', at: [2, 1] },
    ]),
    /不可达/,
  );
  check(house([{ type: 'chair', at: [3, 5] }]), /不可达/);
  check(house(['guild']), /用途/);
  check([{ type: 'tree', nonsense: 1 }], /未知字段/);
});
