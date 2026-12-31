import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAsset } from '../../tools/scenes/art.mjs';
import { buildKit } from '../../tools/scenes/kit.mjs';
import { layout } from '../../tools/maps/layout.mjs';
import { read } from '../../tools/scenes/store.mjs';
const images = new Map(),
  assets = [];
const pieces = await buildKit({}, images, assets);
const index = new Map([...pieces, ...assets].map((p) => [p.key, p]));
test('分件母版、模块与成品分层，十栋以上建筑有独立结构', () => {
  const houses = assets.filter((a) => a.use === 'house');
  assert.ok(houses.length >= 10);
  assert.ok(new Set(houses.map((a) => JSON.stringify(a.layers.map((layer) => layer.box)))).size >= 10);
  for (const group of ['建筑', '山体', '植被', '水体与道路', '农业', '室内'])
    assert.ok(pieces.some((p) => p.level === 'atom' && p.group === group));
  for (const v of index.values()) {
    assert.ok(v.coverage > 0 && images.has(v.id));
    for (const { ref } of v.layers ?? []) assert.ok(['atom', 'module'].includes(index.get(ref).level));
  }
  for (const key of ['alpine', 'ravine', 'terrace', 'grotto', 'range'])
    assert.equal(index.get(key).use, 'terrain');
});
test('河道和道路各有十六个独立接边组合', () => {
  for (const slot of ['path', 'stream']) {
    const variants = pieces.filter((v) => v.slot === slot);
    assert.equal(new Set(variants.map((v) => v.mask)).size, 16);
    assert.equal(new Set(variants.map((v) => images.get(v.id).toString('base64'))).size, 16);
  }
});
test('新组合无需登记代码，替换仅影响相应组合，拒绝跨类型替换', async () => {
  const next = new Map(),
    output = [];
  await buildKit(
    {
      replace: { 'cottage/1': 'tile' },
      prefabs: [
        { id: 'small-bay', label: '花窗', use: 'yard', w: 4, h: 5, parts: [{ ref: 'bay', box: [0, 0, 4, 5] }] },
      ],
    },
    next,
    output,
  );
  assert.ok(output.some((v) => v.type === 'small-bay'));
  assert.ok(!next.get('kit-cottage').equals(images.get('kit-cottage')));
  assert.ok(next.get('kit-villa').equals(images.get('kit-villa')));
  await assert.rejects(buildKit({ replace: { 'stone-front/0': 'summit' } }, new Map(), []), /不兼容/);
});
const library = [...assets];
for (const { types } of read('tools/scenes/library.json').groups) {
  for (const type of types) library.push((await makeAsset(type, 1, 73)).record);
}
test('五户均有室内，峡谷和石桥留有通道，缝隙不能重复布置物件', () => {
  const plan = read('tools/maps/kit-street.json');
  const [street, ...rooms] = layout(plan, library);
  assert.equal(rooms.length, 5);
  for (const room of rooms) assert.equal(room.rows.at(-1)[room.start[0]], 'D');
  for (const x of [34, 35, 36, 72, 73, 74]) assert.equal(street.rows[0][x], '.');
  for (const x of [33, 37, 71, 75]) assert.equal(street.rows[0][x], '#');
  plan.outside.push({ type: 'stone-arch', at: [34, 0] });
  assert.throws(() => layout(plan, library), /重叠/);
});
test('水路从瀑布连续接到南界，过桥可走，拒绝斜穿、折返、断流及沿路铺桥', () => {
  const plan = read('tools/maps/kit-street.json');
  const [street] = layout(plan, library);
  for (const [n, { x, y, bridge, mask }] of street.stream.entries()) {
    assert.equal(street.rows[y][x], bridge ? '=' : '#');
    if (bridge) assert.equal(mask, 5);
    if (n) {
      const prev = street.stream[n - 1];
      assert.equal(Math.abs(prev.x - x) + Math.abs(prev.y - y), 1);
    }
  }
  const reject = (stream, reason) => assert.throws(() => layout({ ...plan, stream }, library), reason);
  reject(
    [
      [49, 9],
      [49, 10],
      [55, 10],
      [55, 32],
    ],
    /南侧出口/,
  );
  reject(
    [
      [49, 9],
      [50, 10],
    ],
    /正交/,
  );
  reject(
    [
      [49, 9],
      [49, 10],
      [49, 9],
    ],
    /折返/,
  );
  reject(
    [
      [49, 9],
      [49, 25],
      [55, 25],
      [55, 34],
    ],
    /直穿/,
  );
});
