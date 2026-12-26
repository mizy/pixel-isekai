import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { prepareWorld, createWorldQuery } = await load('world');
const { MAP_TILES, TILE } = await load('data');
const { generateLandscape } = (
  await runnerImport(resolve('src/world/generation/landscape.ts'), { configFile: false })
).module;

function job() {
  let request,
    stopped = 0;
  const worker = {
    postMessage(message) {
      request = message;
    },
    terminate() {
      stopped++;
    },
  };
  const region = prepareWorld(() => worker);
  assert.equal(request.kernel, 'landscape');
  return {
    region,
    stopped: () => stopped,
    async deliver(output) {
      worker.onmessage({ data: { id: request.id, output } });
      await new Promise((done) => setImmediate(done));
    },
  };
}

test('worker terrain is consumed once and matches synchronous terrain for every tile', async () => {
  const { region, stopped, deliver } = job();
  const packet = generateLandscape();
  await deliver(structuredClone(packet, { transfer: [packet] }));
  assert.equal(packet.byteLength, 0);
  assert.equal(stopped(), 1);
  const a = region.query(),
    b = createWorldQuery();
  assert.equal(region.backend(), 'worker');
  assert.throws(() => region.query(), /expired/);
  for (let z = 0; z < MAP_TILES; z++)
    for (let x = 0; x < MAP_TILES; x++) {
      assert.equal(a.tileKindAt(x, z), b.tileKindAt(x, z));
      const px = (x + 0.5) * TILE,
        py = (z + 0.5) * TILE;
      assert.equal(a.isSolidAt(px, py), b.isSolidAt(px, py));
    }
  for (const key of ['playerSpawn', 'portal', 'npcSpawns', 'monsterSpawns', 'objectInteractables'])
    assert.deepEqual(a[key], b[key]);
});

test('missed deadline, version mismatch and unavailable workers fall back without blocking', async () => {
  const slow = job();
  const query = slow.region.query();
  assert.equal(slow.region.backend(), 'cpu');
  assert.equal(slow.stopped(), 1);
  await slow.deliver(generateLandscape());
  assert.equal(slow.region.backend(), 'cpu');
  const damaged = job();
  const packet = generateLandscape();
  new Uint32Array(packet, 0, 1)[0]++;
  await damaged.deliver(packet);
  assert.deepEqual(damaged.region.query().monsterSpawns, query.monsterSpawns);
  assert.equal(damaged.region.backend(), 'cpu');
  const blocked = prepareWorld(() => {
    throw Error('blocked');
  });
  assert.deepEqual(blocked.query().portal, query.portal);
  assert.equal(blocked.backend(), 'cpu');
});

test('disposing during generation makes a late result inert', async () => {
  const { region, stopped, deliver } = job();
  region.dispose();
  region.dispose();
  await deliver(generateLandscape());
  assert.equal(stopped(), 1);
  assert.throws(() => region.query(), /expired/);
});
