import { bindFlight } from '../integration/test-flight.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { setImmediate as flush } from 'node:timers/promises';
import { runnerImport } from 'vite';
import { load } from '../integration/load.mjs';

const session = async (name) =>
  (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { createCombat, createProjectileForecast, createProjectileSweep } = await load('combat');
const { createCpuArena } = await load('memory');
const { createEntities } = await session('entities');
const { createAttackResolution } = await session('attackResolution');
const entities = () => createEntities(createCpuArena(1 << 20));
const shot = () => ({ owner: 'player', kind: 'fireball', x: 0, y: 0, vx: 10, vy: 0, life: 1, trail: 1 });
const monster = (x = 40) => ({ kind: 'goblin', x, y: 8, hp: 5, dead: false });

test('listener count belongs to one owner and follows aliases, removal and destruction', () => {
  const combat = () => createCombat({ tick: () => 1, identify: () => 1, damage: () => 1 });
  const a = combat(), b = combat();
  const fn = () => {};
  assert.equal('listenerCount' in a.events, false);
  const off = a.events.onHit(fn);
  a.events.onFireHit(fn);
  b.events.onHit(fn);
  assert.equal(a.listenerCount(), 1);
  a.events.offFireHit(fn);
  assert.equal(a.listenerCount(), 0);
  a.events.onHit(fn);
  off();
  const remove = a.events.onHit(() => {});
  assert.equal(a.listenerCount(), 2);
  remove();
  assert.equal(a.listenerCount(), 1);
  a.enterScene();
  assert.equal(a.listenerCount(), 0);
  assert.equal(b.listenerCount(), 1);
  b.destroy();
  b.events.onHit(fn);
  assert.equal(b.listenerCount(), 0);
});

test('peaks include transient attachments and dungeon sync without accumulating recycled slots', () => {
  const a = entities(), b = entities();
  const m = monster(), p = shot();
  assert.equal(a.monster(m), m);
  assert.equal(a.projectile(p), p);
  a.projectile(shot());
  a.sync([], []);
  const before = a.peaks();
  assert.deepEqual(before, { monsters: 1, projectiles: 2 });
  assert.throws(() => { before.monsters = 100; }, TypeError);
  a.sync([monster()], [shot(), shot(), shot()], [monster()]);
  a.sync([], []);
  a.monster(monster());
  a.dispose();
  assert.deepEqual(a.peaks(), { monsters: 2, projectiles: 3 });
  assert.deepEqual(before, { monsters: 1, projectiles: 2 });
  assert.deepEqual(b.peaks(), { monsters: 0, projectiles: 0 });
  b.dispose();
});

test('attack resolution exposes the indexed world cells and actual off-path visits', () => {
  const m = monster(-1);
  const state = {
    entities: entities(), combatEvents: { sceneGeneration: () => 1 },
    activeCollision: () => ({ isSolidAt: () => false }),
  };
  m.y = 48;
  state.projectiles = [state.entities.projectile(shot())];
  bindFlight(state);
  const attack = createAttackResolution(state);
  assert.deepEqual(attack.collisionView(), { cellSize: 64, cells: [], candidates: [] });
  // Populate enough distant cells to exercise local traversal instead of a sparse full scan.
  const far = Array.from({ length: 32 }, (_, i) => monster(384 + i * 64));
  // Exercise recycled slots before the two visible enrollments.
  for (let i = 0; i < 6; i++) state.entities.releaseMonster(state.entities.monster(monster()));
  const actors = [m, { ...monster(-2), y: 48 }, ...far, { ...monster(), dead: true }];
  state.entities.sync(actors, state.projectiles);
  state.activeMonsters = () => actors;
  attack.updateProjectiles(0.1);
  const view = attack.collisionView();
  assert.deepEqual(view.cells, [
    { x: -64, y: 0, count: 2 }, ...far.map(({ x }) => ({ x, y: 0, count: 1 })),
  ]);
  assert.deepEqual(view.candidates, [{ x: -1, y: 40, id: 7 }, { x: -2, y: 40, id: 8 }]);
  assert.equal(state.projectiles.length, 1);
  assert.throws(() => { view.cells[0].count = 0; }, TypeError);
  assert.throws(() => { view.candidates[0].x = 0; }, TypeError);
  assert.throws(() => view.candidates.pop(), TypeError);
  state.entities.monsterActions(m).finishHit({ dx: 301, dy: 0 }, null, { moveWithCollision(p, dx) { p.x += dx; } });
  assert.equal(m.x, 300);
  assert.deepEqual(attack.collisionView(), view);
  state.activeMonsters = () => [];
  attack.updateProjectiles(0.1);
  assert.deepEqual(attack.collisionView().candidates, []);
  assert.equal(view.candidates.length, 2);
  state.entities.dispose();
});

test('sparse full scans report even distant misses and stay local to the sweep', () => {
  const a = createProjectileSweep(() => 1);
  const b = createProjectileSweep(() => 2);
  a.index([monster(400)]);
  b.index([monster(20)]);
  assert.equal(a.trace({ x: 0, y: 0 }, { x: 2, y: 0 }, null, () => true, () => false), null);
  assert.deepEqual(a.collisionView().candidates, [{ id: 1, x: 400, y: 0 }]);
  assert.deepEqual(b.collisionView().candidates, []);
  a.index([]);
  assert.deepEqual(a.collisionView(), { cellSize: 64, cells: [], candidates: [] });
});

test('the visit cap never truncates collision settlement or records GPU proposals', () => {
  const sweep = createProjectileSweep(m => m.id);
  const actors = Array.from({ length: 65 }, (_, id) => ({ ...monster(20), id }));
  const far = Array.from({ length: 32 }, (_, i) => ({ ...monster(384 + i * 64), id: 100 + i }));
  sweep.index([...actors, ...far]);
  const trace = (y, proposal) => sweep.trace(
    { x: 0, y }, { x: 40, y }, null, id => id === 64, () => false, proposal,
  );
  assert.equal(trace(0, null), null);
  assert.deepEqual(sweep.collisionView().candidates, []);
  assert.equal(trace(0).id, 64);
  const snapshot = sweep.collisionView();
  assert.equal(snapshot.cells[0].count, 65);
  assert.deepEqual(snapshot.candidates.map(c => c.id), actors.slice(0, 64).map(m => m.id));
  assert.equal(trace(0).id, 64);
  assert.equal(trace(500), null);
  assert.deepEqual(sweep.collisionView().candidates, []);
  assert.equal(snapshot.candidates.length, 64);
});

function device(t, mapping) {
  for (const [name, value] of Object.entries({
    GPUBufferUsage: { MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8, STORAGE: 128 },
    GPUMapMode: { READ: 1 },
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
    globalThis[name] = value;
  }
  return {
    lost: new Promise(() => {}),
    limits: {
      minStorageBufferOffsetAlignment: 256, maxStorageBufferBindingSize: 1 << 20,
      maxBufferSize: 1 << 20, maxComputeWorkgroupSizeX: 256,
      maxComputeInvocationsPerWorkgroup: 256, maxComputeWorkgroupsPerDimension: 65535,
    },
    createBuffer: ({ size, usage }) => ({
      size, usage, mapAsync: () => mapping.promise, getMappedRange: () => new ArrayBuffer(size),
      unmap() {}, destroy() {},
    }),
    createShaderModule: () => ({}),
    createComputePipelineAsync: async () => ({ getBindGroupLayout: () => ({}) }),
    createBindGroup: () => ({}),
    createCommandEncoder: () => ({
      beginComputePass: () => ({ setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {} }),
      copyBufferToBuffer() {}, finish: () => ({}),
    }),
    queue: { writeBuffer() {}, submit() {}, async onSubmittedWorkDone() {} },
  };
}

for (const outcome of ['complete', 'failure', 'disconnect', 'dispose']) {
  test('only a pending batch on the active connection counts until ' + outcome, async t => {
    const forecast = createProjectileForecast();
    t.after(() => forecast.dispose());
    const mapping = Promise.withResolvers();
    const shots = Array.from({ length: 512 }, shot);
    const actors = Array.from({ length: 1024 }, (_, id) => ({ ...monster(), id }));
    const begin = tick => forecast.begin(tick, 1, shots, actors, m => m.id);
    assert.equal(forecast.inFlight(), 0);
    forecast.connect(device(t, mapping));
    begin(1);
    await flush();
    assert.equal(forecast.inFlight(), 0);
    forecast.end(1, 1, shots);
    await flush();
    assert.equal(forecast.inFlight(), 1);
    begin(2);
    forecast.end(2, 1, shots);
    assert.equal(forecast.inFlight(), 1);
    if (outcome === 'disconnect') forecast.connect();
    if (outcome === 'dispose') forecast.dispose();
    if (outcome === 'disconnect' || outcome === 'dispose') assert.equal(forecast.inFlight(), 0);
    if (outcome === 'failure') mapping.reject(Error('readback failed'));
    else mapping.resolve();
    await flush();
    assert.equal(forecast.inFlight(), 0);
  });
}
