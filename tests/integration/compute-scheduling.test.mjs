import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { load } from './load.mjs';

const { createScheduler, submitBatch } = await load('compute');
const { createSession } = await load('application');
const { createProjectileForecast, createProjectileSweep } = await load('combat');

test('validate the complete graph before submission, including transitive range ordering', () => {
  const resource = new ArrayBuffer(32);
  const a = { resource, offset: 0, size: 16, version: 1 };
  const b = { ...a, offset: 12, version: 2 };
  const log = [];
  const stage = (id, after, access = {}) => ({ id, after, ...access, submit: () => log.push(id) });
  const write = stage('write', [], { writes: [a] });
  for (const [left, right] of [['writes', 'reads'], ['reads', 'writes'], ['writes', 'writes']]) {
    assert.throws(() => submitBatch([
      stage('start', []), stage('a', [], { [left]: [a] }), stage('b', [], { [right]: [b] }),
    ]), /conflict/);
  }
  for (const bad of [{ offset: -1 }, { size: 0 }, { size: 33 }, { offset: 0.5 }, { version: NaN }])
    assert.throws(() => submitBatch([write, stage('bad', ['write'], { reads: [{ ...a, ...bad }] })]), /range/);
  assert.throws(() => submitBatch([write, stage('x', ['y']), stage('y', ['x'])]), /dependency/);
  assert.throws(() => submitBatch([write, stage('x', ['missing'])]), /dependency/);
  const alias = { ...a, resource: new Uint8Array(resource, 4, 16) };
  assert.throws(() => submitBatch([write, stage('alias', [], { reads: [alias] })]), /conflict/);
  assert.throws(() => submitBatch([stage('partial', [], { reads: [a], writes: [b] })]), /overlap/);
  assert.deepEqual(log, []);
  submitBatch([
    stage('read', ['middle'], { reads: [b] }), stage('middle', ['write']), write,
    stage('next', ['read'], { reads: [b], writes: [b] }),
  ]);
  assert.deepEqual(log, ['write', 'middle', 'read', 'next']);
});

test('shared reads and adjacent slices coexist, cancellation keeps asynchronous writes isolated', async () => {
  const scheduler = createScheduler();
  const scope = Symbol();
  const events = [];
  const task = {
    kernel: 'test', count: 2, scope, tick: 1, version: 1, deadline: 2,
    cpu: () => 1, commit: (n) => events.push(n), release: () => events.push('released'),
  };
  const a = { resource: new ArrayBuffer(16), offset: 0, size: 8, version: 1 };
  const b = { ...a, offset: 8 };
  const work = Promise.withResolvers();
  let starts = 0;
  const gpu = () => { starts++; return work.promise; };
  for (const bad of [{ tick: 3 }, { version: -1 }, { count: 0 }, { scope: undefined }])
    assert.throws(() => scheduler.dispatch({ ...task, ...bad, gpu }), /schedule/);
  scheduler.dispatch({ ...task, writes: [a], gpu });
  const other = { ...task, scope: Symbol(), reads: [b] };
  scheduler.dispatch(other);
  scheduler.dispatch(other);
  const conflict = () => scheduler.dispatch({ ...other, reads: [{ ...a, version: 2 }], gpu });
  a.offset = 8;
  assert.throws(() => scheduler.dispatch({ ...task, reads: [{ ...a, offset: 0 }] }), /conflict/);
  assert.throws(() => scheduler.dispatch({ ...task, writes: [b], gpu }), /conflict/);
  a.offset = 0;
  assert.throws(conflict, /conflict/);
  scheduler.cancelScope(scope);
  scheduler.advance(2, scope);
  assert.deepEqual(events, ['released']);
  assert.throws(conflict, /conflict/);
  assert.equal(starts, 1);
  work.resolve(99);
  await flush();
  scheduler.dispatch({ ...task, reads: [a], tick: 2, gpu });
  scheduler.advance(2);
  assert.equal(starts, 1);
  assert.deepEqual(events, ['released', 1, 'released', 1, 'released', 1, 'released']);
  scheduler.dispose();
  assert.throws(() => scheduler.dispatch(task), /disposed/);
});

// Use the real session, shader factory, scheduler, arenas, queue and readback code.
// Only the device boundary is simulated. Bit 0 selects the first target.
function setup(t, forecast, fail = false) {
  for (const [key, value] of Object.entries({
    GPUBufferUsage: { STORAGE: 128, MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8 }, GPUMapMode: { READ: 1 },
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
    globalThis[key] = value;
  }
  const lost = Promise.withResolvers();
  const mapping = Promise.withResolvers();
  const log = [];
  const device = {
    lost: lost.promise,
    limits: {
      minStorageBufferOffsetAlignment: 256, maxStorageBufferBindingSize: 1 << 20, maxBufferSize: 1 << 20,
      maxComputeWorkgroupSizeX: 256, maxComputeInvocationsPerWorkgroup: 256,
      maxComputeWorkgroupsPerDimension: 65535,
    },
    createBuffer: ({ size, usage }) => ({
      size, usage, mapAsync: () => mapping.promise, unmap() { log.push('unmap'); },
      getMappedRange() {
        const words = new Uint32Array(size / 4);
        words[0] = 1;
        return words.buffer;
      },
      destroy() { log.push('destroy'); },
    }),
    createShaderModule() {},
    async createComputePipelineAsync() { return { getBindGroupLayout() {} }; },
    createBindGroup() {},
    createCommandEncoder: () => ({
      beginComputePass: () => ({
        setPipeline() {}, setBindGroup() {}, dispatchWorkgroups(n) { log.push(n); }, end() {},
      }),
      copyBufferToBuffer() {}, finish() {},
    }),
    queue: {
      writeBuffer() {}, async onSubmittedWorkDone() {},
      submit() {
        log.push('submit');
        if (fail) throw Error('queue rejected');
      },
    },
  };
  forecast.connect(device);
  const shots = Array.from({ length: 512 }, () => ({ owner: 'player', x: 0, y: 0 }));
  const actors = Array.from({ length: 1024 }, (_, id) => ({ id, x: id ? 120 : 20, y: 8 }));
  const id = (m) => m.id;
  const start = shots[0], end = { x: 12, y: 0 };
  const valid = () => true;
  return {
    log, lost, mapping, actors,
    begin: (tick, scene = 7) => forecast.begin(tick, scene, shots, actors, id),
    end: (tick) => forecast.end(tick, 7, shots),
    first: () => forecast.first(start, start, end, valid),
    trace() {
      const sweep = createProjectileSweep(id);
      sweep.index(actors);
      return sweep.trace(start, end, null, valid, () => false, forecast.first(start, start, end, valid));
    },
  };
}

for (const outcome of ['gpu', 'invalidate', 'dispose', 'loss']) {
  test('session scheduler controls real projectile readback: ' + outcome, async (t) => {
    const session = createSession(1, 256);
    t.after(session.dispose);
    const f = setup(t, session.forecast);
    session.advance(1 / 60, () => {});
    assert.deepEqual(f.log, []);
    f.begin(1);
    await flush();
    f.end(1);
    assert.deepEqual(f.log, [512, 'submit']);
    if (outcome === 'dispose') {
      session.dispose();
      assert.equal(session.forecast.inFlight(), 0);
      assert.deepEqual(f.log, [512, 'submit']);
    }
    f.mapping.resolve();
    await flush();
    if (outcome === 'invalidate') session.scheduler.deviceLost();
    if (outcome === 'loss') {
      const results = [];
      const ticket = session.scheduler.dispatch({
        deadline: 2, cpu: () => 'cpu', commit: (value) => results.push(value), release() {},
      });
      ticket.resolve('stale');
      f.lost.resolve();
      await flush();
      session.advance(1 / 60, () => {});
      assert.deepEqual(results, ['cpu']);
    }
    if (outcome !== 'dispose' && outcome !== 'loss') session.advance(1 / 60, () => {});
    f.begin(2);
    assert.deepEqual(f.first(), outcome === 'gpu' ? { id: 0, t: 0.5 } : undefined);
    assert.equal(session.forecast.accepted(), outcome === 'gpu' ? 1 : 0);
    assert.deepEqual(f.trace(), { kind: 'actor', x: 6, y: 0, id: 0 });
    f.actors[0].id = 2000;
    f.begin(2);
    assert.equal(f.first(), undefined);
    session.dispose();
    await flush();
    assert.deepEqual(f.log, [512, 'submit', 'unmap', ...Array(4).fill('destroy')]);
  });
}

for (const outcome of ['late', 'failure', 'scene', 'dispose']) {
  test('forecast dispatches bounded work and closes its scoped ticket once: ' + outcome, async (t) => {
    const scheduler = createScheduler();
    const events = [];
    const submissions = [];
    const forecast = createProjectileForecast({
      ...scheduler,
      dispatch(task) {
        submissions.push(task);
        return scheduler.dispatch({
          ...task,
          cpu() { events.push('cpu'); return task.cpu(); },
          commit(value) { events.push('commit'); task.commit(value); },
          release() { events.push('release'); task.release(); },
        });
      },
    });
    t.after(() => { forecast.dispose(); scheduler.dispose(); });
    const f = setup(t, forecast, outcome === 'failure');
    f.begin(1);
    await flush();
    assert.equal(submissions.length, 0);
    f.end(1);
    assert.equal(submissions.length, 1);
    const { scope, tick, version, count, deadline, kernel, reads, writes } = submissions[0];
    assert.equal(typeof scope, 'symbol');
    assert.deepEqual([tick, version, count, deadline, kernel], [1, 1, 512, 2, 'projectileCandidates']);
    assert.deepEqual([...reads, ...writes].map((r) => [r.offset, r.size, r.version]),
      [[0, 16384, 1], [16384, 16384, 1], [32768, 131072, 1]]);
    await flush();
    if (outcome === 'dispose') forecast.dispose();
    f.begin(2, outcome === 'scene' ? 8 : 7);
    assert.equal(f.first(), undefined);
    assert.equal(f.trace().id, 0);
    f.mapping.resolve();
    await flush();
    scheduler.advance(3);
    f.begin(2);
    assert.equal(f.first(), undefined);
    assert.deepEqual(events, ['scene', 'dispose'].includes(outcome) ? ['release'] : ['cpu', 'commit', 'release']);
  });
}
