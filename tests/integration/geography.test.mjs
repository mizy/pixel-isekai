import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const {
  CHUNK_PX, MAX_CHUNK_CACHE, createTerrainChunks, createTargetGrid, createWorld, createWorldQuery,
  regionNameAt, explorationRowsAt, nearbyUndiscoveredPois, countFoundPois, nearestAnchor,
} = await load('world');
const { EXPLORE_GRID, PLACES, POIS, STRONGHOLDS, TILE, WORLD, strongholdAnchorPos } = await load('data');
const center = (t) => (t + 0.5) * TILE;

test('区域优先级覆盖边缘、地牢和重叠的药草园与城镇', () => {
  const name = (x, z) => regionNameAt(x * TILE, z * TILE, false);
  assert.equal(name(6.5, 100), '世界边缘');
  assert.equal(name(6.501, 100), '镇外荒野');
  assert.equal(name(377.5, 100), '世界边缘');
  assert.equal(regionNameAt(0, 0, true), '腐朽地牢');
  assert.equal(name(327, 164), '腐朽地牢');
  assert.equal(name(327.01, 164), '东部森林');
  assert.equal(name(153, 182), '药草园');
  assert.equal(name(153.01, 182), '晨星镇');
  const { tx, tz } = PLACES.portal;
  assert.equal(name(tx + 5.49, tz), '星界传送门');
  assert.notEqual(name(tx + 5.5, tz), '星界传送门');
});

test('雾格裁剪至地图，保留旧位且重复探索没有增量', () => {
  const rows = Object.freeze([8, 3]);
  const changes = explorationRowsAt(0, 0, rows);
  assert.deepEqual(changes, [{ row: 0, bits: 11 }]);
  assert.ok(Object.isFrozen(changes) && Object.isFrozen(changes[0]));
  assert.deepEqual(explorationRowsAt(0, 0, [11, 3]), []);
  assert.deepEqual(explorationRowsAt(-WORLD, 0, []), []);
  const bits = 3 << (EXPLORE_GRID - 2);
  assert.deepEqual(explorationRowsAt(WORLD - 1, WORLD - 1, []), [
    { row: EXPLORE_GRID - 2, bits }, { row: EXPLORE_GRID - 1, bits },
  ]);
});

test('发现半径包含 76 像素，已发现和无效存档 ID 不重复计数', () => {
  const { tx, tz, id } = POIS[0];
  const nearby = (offset, found) => nearbyUndiscoveredPois(center(tx) + offset, center(tz), found);
  const pending = Object.freeze({ [id]: Object.freeze({ found: false }) });
  assert.ok(nearby(76, pending).includes(id));
  assert.ok(!nearby(76.01, pending).includes(id));
  const known = Object.freeze({ [id]: Object.freeze({ found: true }), unknown: { found: true } });
  assert.ok(!nearby(0, known).includes(id));
  assert.ok(Object.isFrozen(nearby(0, pending)));
  assert.equal(countFoundPois(known), 1);
  assert.equal(countFoundPois(pending), 0);
});

test('最近墨锚只从指定占领状态中选取', () => {
  const first = STRONGHOLDS[0];
  const { x, y } = strongholdAnchorPos(first);
  const state = Object.fromEntries(STRONGHOLDS.map(({ id }) => [id, { captured: false }]));
  assert.equal(nearestAnchor(x, y, false, state), null);
  assert.deepEqual(nearestAnchor(x, y, true, state), { x, y, label: first.name });
  state[first.id].captured = true;
  assert.notEqual(nearestAnchor(x, y, true, state).label, first.name);
  assert.equal(nearestAnchor(x, y, false, state).label, first.name);
});

test('分块按半开视口和行优先顺序加载，越界不绘制，缓存淘汰后重建', () => {
  const painted = [];
  const chunks = createTerrainChunks((x, z) => {
    painted.push([x, z]);
    return {};
  });
  const size = CHUNK_PX;
  assert.deepEqual(chunks.visible(-size, 0, size, size), []);
  assert.deepEqual(chunks.visible(WORLD, WORLD, size, size), []);
  const first = chunks.visible(0, 0, size, size);
  assert.deepEqual(painted, [[0, 0]]);
  const corner = chunks.visible(size - 0.5, size - 0.5, 1, 1);
  assert.equal(first[0], corner[0]);
  assert.deepEqual(painted, [[0, 0], [1, 0], [0, 1], [1, 1]]);
  assert.ok(Object.isFrozen(corner) && Object.isFrozen(first[0]));
  chunks.visible(size, 0, size * MAX_CHUNK_CACHE, size);
  assert.equal(chunks.cachedChunks, MAX_CHUNK_CACHE);
  assert.notEqual(chunks.visible(0, 0, size, size)[0], first[0]);
});

test('跨格相切、无效目标、同刻排序与超长扫掠', () => {
  const grid = createTargetGrid(16);
  const start = { x: 2, y: 15 };
  const end = { x: 14, y: 15 };
  for (const id of [8, 3]) grid.add({ id, x: 8, y: 16, radius: 1 });
  grid.add({ id: 1, x: 8, y: 14, radius: 0.9 });
  assert.deepEqual(grid.first(start, end, () => true), { id: 3, t: 0.5 });
  assert.equal(grid.first(start, end, (id) => id !== 3).id, 8);
  assert.equal(grid.first(start, end, (id) => id === 1), null);
  assert.equal(grid.first(start, { x: 10000, y: 15 }, () => true).id, 3);
  grid.clear();
  assert.equal(grid.first(start, end, () => true), null);
  assert.throws(() => grid.add({ id: 1, x: 8, y: 14, radius: -1 }), RangeError);
});

test('三版地图保护公会占地，门洞可走，墙体仅在完整版阻挡', () => {
  const guild = PLACES.guild;
  for (const version of ['base', 'streets', 'full']) {
    const world = createWorldQuery(version);
    const solid = (x, z) => world.isSolidAt(center(x), center(z));
    for (let x = guild.tx; x < guild.tx + guild.tw; x++) {
      assert.ok(solid(x, guild.tz + guild.th - 1));
    }
    assert.equal(solid(159, 130), false);
    assert.equal(solid(155, 130), version !== 'base');
    assert.equal(solid(137, 131), version === 'full');
    assert.equal(world.circleBlocked(world.playerSpawn.x, world.playerSpawn.y, 6), false);
  }
});

test('跨块公会屋顶只产生一个图层，视口离开地图后无景物', () => {
  const ctx = {
    drawImage() {}, fillRect() {}, save() {}, restore() {}, translate() {}, transform() {},
    beginPath() {}, ellipse() {}, fill() {},
  };
  const previous = globalThis.document;
  let world;
  try {
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    world = createWorld({ naturalWidth: 128 });
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  const { tx, tz, tw, th } = PLACES.guild;
  const layers = world.scenery(ctx, tx * TILE, tz * TILE, 0, [], tw * TILE, th * TILE);
  assert.equal(layers.filter(({ y }) => y === (tz + th) * TILE).length, 1);
  assert.deepEqual(world.scenery(ctx, -WORLD, -WORLD, 0, [], 100, 100), []);
});
