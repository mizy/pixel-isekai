import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import { load } from './load.mjs';
const { MAP_TILES, TILE } = await load('data');
const read = async (file) =>
  (await runnerImport(resolve('src/world/navigation', file + '.ts'), { configFile: false })).module;
const { createNavigation } = await read('destinations');
const { connectedTiles, walkableRegions } = await read('reachability');

test('no diagonal shortcuts, wraparound, or passage through a wall', () => {
  assert.deepEqual(
    [...connectedTiles(new Uint8Array([1, 0, 1, 0, 1, 0, 0, 1, 1]), 3)],
    [0, 1, 0, 2, 0, 3, 2, 0, 0],
  );
  assert.throws(() => connectedTiles(new Uint8Array(4), 3), RangeError);
  assert.throws(() => walkableRegions(new ArrayBuffer(40)), RangeError);
});

function grid() {
  const blocked = new Uint8Array(MAP_TILES ** 2);
  for (let i = 0; i < MAP_TILES; i++) blocked[i * MAP_TILES + 1] = 1;
  const navigation = createNavigation(blocked);
  let request,
    stops = 0;
  const worker = {
    postMessage(message) {
      request = message;
    },
    terminate() {
      stops++;
    },
  };
  navigation.start(() => worker);
  assert.equal(request.kernel, 'walkableRegions');
  assert.notEqual(request.input, blocked.buffer);
  async function deliver(output = walkableRegions(request.input)) {
    worker.onmessage({ data: { id: request.id, output } });
    await new Promise((done) => setImmediate(done));
  }
  return { navigation, deliver, stops: () => stops };
}

test('a valid Worker result, a missed deadline and malformed output give identical answers', async () => {
  for (const mode of ['worker', 'late', 'bad']) {
    const { navigation: n, deliver, stops } = grid();
    if (mode === 'worker') await deliver();
    if (mode === 'bad') await deliver(new ArrayBuffer(0));
    assert.equal(n.reachable(2, 2, 2, 3 * TILE), true);
    assert.equal(n.reachable(2, 2, 3 * TILE, 2), false);
    assert.equal(n.reachable(2, 2, TILE, 2), false);
    assert.equal(n.reachable(2, 2, NaN, 2), false);
    if (mode === 'late') await deliver();
    assert.equal(n.backend(), mode === 'worker' ? 'worker' : 'cpu');
    assert.equal(stops(), 1);
    n.dispose();
    assert.equal(n.reachable(2, 2, 2, 2), false);
  }
});

test('closing a world before delivery drops the completed navigation job', async () => {
  const { navigation, deliver, stops } = grid();
  navigation.dispose();
  navigation.dispose();
  await deliver();
  assert.equal(navigation.backend(), 'closed');
  assert.equal(stops(), 1);
});

test('small region navigation uses CPU without sending an incompatible grid to the first-page worker', () => {
  const columns = 96;
  const blocked = new Uint8Array(columns ** 2);
  for (let row = 0; row < columns; row++) blocked[row * columns + 42] = 1;
  const nav = createNavigation(blocked, columns);
  let workers = 0;
  nav.start(() => { workers++; throw Error('must not start'); });
  assert.equal(nav.reachable(8, 8, 8, 95 * TILE + 8), true);
  assert.equal(nav.reachable(8, 8, 43 * TILE + 8, 8), false);
  assert.equal(nav.reachable(8, 8, columns * TILE, 8), false);
  assert.equal(nav.backend(), 'cpu');
  assert.equal(workers, 0);
  nav.dispose();
  assert.equal(nav.reachable(8, 8, 8, 8), false);
  assert.throws(() => createNavigation(new Uint8Array(16), 5), RangeError);
});
