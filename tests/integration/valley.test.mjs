import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { createValleyQuery, createTerrainChunks, CHUNK_PX, MAX_CHUNK_CACHE } = await load('world');
const { VALLEY, PAGE_TILES, TILE } = await load('data');
const center = t => (t + 0.5) * TILE;
const tile = p => [Math.floor(p.x / TILE), Math.floor(p.y / TILE)];
const rectContains = (r, x, z) => x >= r.left && x <= r.right && z >= r.top && z <= r.bottom;

// Independent 4-connected search using the actual player-size collision query, not declared paths.
function shortest(query, from, to, forbid = () => false) {
  const n = VALLEY.size;
  const [sx, sz] = tile(from), [ex, ez] = tile(to);
  const queue = [[sx, sz, 0]], visited = new Set([sz * n + sx]);
  for (let i = 0; i < queue.length; i++) {
    const [x, z, steps] = queue[i];
    if (x === ex && z === ez) return steps;
    for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx, nz = z + dz, k = nz * n + nx;
      if (nx < 0 || nz < 0 || nx >= n || nz >= n || visited.has(k) || forbid(nx, nz)) continue;
      if ([0.25, 0.5, 0.75, 1].some(t => query.circleBlocked(center(x + dx * t), center(z + dz * t), 6))) continue;
      visited.add(k);
      queue.push([nx, nz, steps + 1]);
    }
  }
  return Infinity;
}

test('失色河谷是独立96格区域，出生、出口和目标都在真实可行走空间', () => {
  const valley = createValleyQuery();
  assert.equal(valley.id, 'faded-valley');
  assert.equal(valley.width, PAGE_TILES * TILE);
  assert.equal(valley.height, PAGE_TILES * TILE);
  assert.equal(valley.width, 1536);
  for (const [field, p] of Object.entries({entry: VALLEY.entry, exit: VALLEY.exit, destination: VALLEY.destination,
    bridgeWest: VALLEY.bridgeWest, bridgeEast: VALLEY.bridgeEast, ridgeWest: VALLEY.ridgeWest, ridgeEast: VALLEY.ridgeEast})) {
    const point = valley[field];
    assert.deepEqual(point, {x: center(p.tx), y: center(p.tz)});
    assert.equal(valley.circleBlocked(point.x, point.y, 6), false);
    assert.equal(valley.reachable(valley.entry.x, valley.entry.y, point.x, point.y), true);
    assert.ok(Object.isFrozen(point));
  }
  assert.ok(Object.isFrozen(valley));
  assert.ok(Object.isFrozen(VALLEY) && Object.isFrozen(VALLEY.river));
  assert.equal(shortest(valley, valley.entry, valley.exit), 3);
  for (const [x, z] of [[-1, 30], [1536, 800], [100, -1], [100, 1536], [NaN, 500], [Infinity, 400]]) {
    assert.equal(valley.isSolidAt(x, z), true);
    assert.equal(valley.reachable(valley.entry.x, valley.entry.y, x, z), false);
  }
  assert.equal(valley.tileKindAt(VALLEY.size, 20), 'void');
  assert.equal(valley.tileKindAt(NaN, 20), 'void');
});

test('未修桥只能走南石道；修桥后存在更短且相互独立的跨河路线', () => {
  const before = createValleyQuery(false), after = createValleyQuery(true);
  const withoutRidge = (x, z) => rectContains(VALLEY.ridge, x, z);
  const withoutBridge = (x, z) => rectContains(VALLEY.bridge, x, z);
  const distance = (q, forbid) => shortest(q, q.entry, q.destination, forbid);
  const walk = distance(before);
  const shortcut = distance(after);
  assert.equal(walk, 123);
  assert.equal(distance(before, withoutRidge), Infinity);
  assert.equal(shortcut, 93);
  assert.equal((walk - shortcut) * TILE, 480);
  assert.equal(distance(after, withoutBridge), walk);
  assert.equal(distance(after, withoutRidge), shortcut);
  assert.equal(distance(after, (x, z) => withoutRidge(x,z) || withoutBridge(x,z)), Infinity);
  // Either route returns home with the same collision guarantee.
  assert.equal(shortest(after, after.destination, after.entry), shortcut);
  assert.equal(shortest(before, before.destination, before.entry), walk);
});

test('只有桥区域的实体地形改变，半径6可跨3格宽桥；其它水域与void仍阻挡', () => {
  const old = createValleyQuery(false), repaired = createValleyQuery(true);
  const n = VALLEY.size;
  let changed = 0;
  for (let z = 0; z < n; z++) for(let x = 0; x < n; x++) {
    const a = old.tileKindAt(x,z), b = repaired.tileKindAt(x,z);
    const bridge = rectContains(VALLEY.bridge, x, z);
    if (bridge) {
      assert.equal(a, 'water');
      assert.equal(b, 'bridge');
      changed++;
    } else assert.equal(a, b);
    assert.equal(old.isSolidAt(center(x), center(z)), a === 'water' || a === 'void');
    assert.equal(repaired.isSolidAt(center(x), center(z)), b === 'water' || b === 'void');
  }
  assert.equal(changed, 24);
  for (const [valley, from, to] of [
    [repaired, repaired.bridgeWest, repaired.bridgeEast],
    [old, old.ridgeWest, old.ridgeEast],
  ]) {
    for (let x = from.x; x <= to.x; x += 2)
      for (const dy of [-16, 0, 16]) assert.equal(valley.circleBlocked(x, from.y + dy, 6), false);
  }
  const middle = center(47);
  assert.equal(old.circleBlocked(middle, center(49), 6), true);
  assert.equal(repaired.circleBlocked(middle, center(49), 6), false);
  assert.equal(repaired.circleBlocked(middle, 48 * TILE + 2, 6), true);
  // Region instances do not share mutation or navigation labels.
  assert.equal(createValleyQuery().tileKindAt(47,49), 'water');
  assert.equal(old.tileKindAt(47,49), 'water');
  assert.equal(old.reachable(old.entry.x, old.entry.y, middle, center(49)), false);
  assert.equal(repaired.reachable(repaired.entry.x, repaired.entry.y, middle, center(49)), true);
});

test('共享分块缓存裁剪到第二章6×6区域，命名区分两种地形快照和旧世界', () => {
  const paint = (x, z) => ({ x, z });
  const a = createTerrainChunks(paint, 6, 'faded-valley:draft');
  const b = createTerrainChunks(paint, 6, 'faded-valley:restored');
  const town = createTerrainChunks(paint);
  assert.deepEqual(a.visible(1536, 0, 480, 270), []);
  const right = a.visible(1535, 1535, 480, 270);
  assert.equal(right.length, 1);
  assert.equal(right[0].id, 'faded-valley:draft:5,5');
  assert.equal(right[0].width, CHUNK_PX);
  assert.equal(b.visible(1535, 1535, 480, 270)[0].id, 'faded-valley:restored:5,5');
  assert.equal(town.visible(0, 0, 480, 270)[0].id, 'terrain:0,0');
  const first = a.visible(0, 0, CHUNK_PX, CHUNK_PX)[0];
  assert.equal(a.visible(0, 0, CHUNK_PX, CHUNK_PX)[0], first);
  assert.equal(a.visible(0, 0, 1536, 1536).length, 36);
  assert.equal(a.cachedChunks, MAX_CHUNK_CACHE);
  assert.notEqual(a.visible(0, 0, CHUNK_PX, CHUNK_PX)[0], first);
  assert.equal(b.cachedChunks, 1);
});
