import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { load } from './load.mjs';

const { createProjectileForecast } = await load('combat');
const { createComputeConnection, createReadbackBatch } = await load('compute');
const usage = { MAP_READ: 1, COPY_SRC: 4, COPY_DST: 8, UNIFORM: 64, STORAGE: 128 };

function gpu(t, failure) {
  for (const [key, value] of Object.entries({ GPUBufferUsage: usage, GPUMapMode: { READ: 1 } })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
    globalThis[key] = value;
  }
  const events = [];
  const lost = Promise.withResolvers();
  const queue = Promise.withResolvers();
  const map = Promise.withResolvers();
  const buffers = [];
  const device = {
    lost: lost.promise,
    limits: {
      minStorageBufferOffsetAlignment: 256,
      maxStorageBufferBindingSize: 1 << 20,
      maxBufferSize: 1 << 20,
      maxComputeWorkgroupSizeX: 256,
      maxComputeInvocationsPerWorkgroup: 256,
      maxComputeWorkgroupsPerDimension: 65535,
    },
    createBuffer({ size, usage: flags }) {
      const index = buffers.length;
      const buffer = {
        size,
        usage: flags,
        destroy() { events.push('destroy' + index); },
        mapAsync(mode, offset, length) {
          assert.deepEqual([flags, mode, offset, length], [usage.MAP_READ | usage.COPY_DST, 1, 0, size]);
          events.push('map');
          return map.promise;
        },
        getMappedRange(offset, length) {
          events.push('read');
          if (failure === 'read') throw Error('read failed');
          assert.deepEqual([offset, length], [0, size]);
          const words = new Uint32Array(size / 4);
          words[0] = 1;
          return words.buffer;
        },
        unmap() { events.push('unmap'); },
      };
      buffers.push(buffer);
      return buffer;
    },
    createShaderModule({ code }) {
      assert.match(code, /@compute @workgroup_size\(width\)/);
      return {};
    },
    async createComputePipelineAsync({ compute }) {
      assert.equal(compute.constants.width, 64);
      if (failure === 'compile') throw Error('compile failed');
      return { getBindGroupLayout: () => ({}) };
    },
    createBindGroup({ entries }) {
      assert.deepEqual(entries.map((e) => e.resource.buffer), buffers.slice(0, 3));
      return {};
    },
    createCommandEncoder: () => ({
      beginComputePass: () => ({
        setPipeline() {},
        setBindGroup() {},
        dispatchWorkgroups(n) { assert.equal(n, 512); },
        end() {},
      }),
      copyBufferToBuffer(src, a, dst, b, size) {
        assert.equal(src, buffers.at(-2));
        assert.equal(dst, buffers.at(-1));
        assert.deepEqual([a, b, size], [0, 0, dst.size]);
      },
      finish() { return {}; },
    }),
    queue: {
      writeBuffer(buffer, offset, data) {
        assert.equal(buffer.usage, usage.STORAGE | usage.COPY_DST);
        const expected = buffers.length === 4 && buffer === buffers[0] ? 512 * 16 : buffer.size;
        assert.deepEqual([offset, data.byteLength], [0, expected]);
      },
      submit() {
        events.push('submit');
        if (failure === 'submit') throw Error('submit failed');
      },
      onSubmittedWorkDone() { return queue.promise; },
    },
  };
  function released() {
    assert.deepEqual(events.filter((v) => v.startsWith('destroy')).sort(),
      buffers.map((_, i) => 'destroy' + i));
  }
  return { device, events, buffers, queue, map, lost, released };
}

async function flight(t, failure) {
  const state = gpu(t, failure);
  const forecast = createProjectileForecast();
  t.after(() => forecast.dispose());
  const shots = Array.from({ length: 512 }, () => ({ owner: 'player', x: 0, y: 0 }));
  const actors = Array.from({ length: 1024 }, (_, id) => ({ id, kind: 'goblin', x: 20, y: 8 }));
  const begin = (tick, scene = 1) => forecast.begin(tick, scene, shots, actors, (a) => a.id);
  const end = (tick) => forecast.end(tick, 1, shots);
  const first = () => forecast.first(shots[0], shots[0], { x: 12, y: 0 }, () => true);
  forecast.connect(state.device);
  forecast.begin(0, 1, shots.slice(1), actors, (a) => a.id);
  assert.equal(state.buffers.length, 0);
  begin(1);
  await flush();
  assert.deepEqual(state.buffers.map((b) => b.size), [16384, 16384, 131072, 131072]);
  end(1);
  return { ...state, forecast, begin, end, first };
}

for (const cancel of ['disconnect', 'dispose', 'lost']) {
  test(cancel + ' after queue completion waits for map, skips copy and unmaps before retirement', async (t) => {
    const f = await flight(t);
    f.queue.resolve();
    await flush();
    f.begin(2);
    assert.equal(f.first(), undefined);
    f.end(2);
    if (cancel === 'disconnect') f.forecast.connect();
    if (cancel === 'dispose') f.forecast.dispose();
    if (cancel === 'lost') f.lost.resolve();
    await flush();
    assert.deepEqual(f.events, ['submit', 'map']);
    f.map.resolve();
    await flush();
    assert.deepEqual(f.events.slice(0, 3), ['submit', 'map', 'unmap']);
    f.forecast.dispose();
    f.forecast.connect(f.device);
    f.begin(2);
    assert.equal(f.first(), undefined);
    assert.equal(f.buffers.length, 4);
    f.released();
  });
}

test('normal readback supplies exact contact only to the next step in the same scene', async (t) => {
  const f = await flight(t);
  f.map.resolve();
  f.queue.resolve();
  await flush();
  assert.deepEqual(f.events, ['submit', 'map', 'read', 'unmap']);
  f.begin(2, 3);
  assert.equal(f.first(), undefined);
  f.begin(3);
  assert.equal(f.first(), undefined);
  f.begin(2);
  assert.deepEqual(f.first(), { id: 0, t: 0.5 });
  f.end(2);
  await flush();
  assert.equal(f.events.filter((v) => v === 'submit').length, 2);
  assert.equal(f.buffers.length, 4);
  f.forecast.dispose();
  await flush();
  f.released();
});

for (const failure of ['map', 'read', 'queue', 'submit', 'compile']) {
  test(failure + ' failure falls back and retires all pages once after outstanding consumers', async (t) => {
    const f = await flight(t, failure);
    if (failure === 'queue') f.queue.reject(Error('lost'));
    if (failure === 'map') f.map.reject(Error('map failed'));
    if (failure === 'read') f.map.resolve();
    await flush();
    if (failure !== 'compile') assert.ok(!f.events.some((v) => v.startsWith('destroy')));
    if (failure === 'queue') f.map.resolve();
    else f.queue.resolve();
    await flush();
    assert.equal(f.events.includes('unmap'), failure === 'read' || failure === 'queue');
    f.begin(2);
    assert.equal(f.first(), undefined);
    f.end(2);
    f.released();
    f.forecast.dispose();
    await flush();
    f.released();
  });
}

test('a second kernel cannot reuse a mapped or queue-pending slot, even after unmap', async (t) => {
  const f = gpu(t);
  const batch = await createReadbackBatch(f.device, [16], 4, async () => ({ encode() {} }));
  const input = new Float32Array(4);
  const result = new Uint32Array(1);
  const done = batch.run(input, result);
  f.map.resolve();
  await flush();
  assert.deepEqual(f.events, ['submit', 'map', 'read', 'unmap']);
  await assert.rejects(batch.run(input, result), /unavailable/);
  batch.dispose();
  await flush();
  assert.equal(f.events.length, 4);
  f.queue.resolve();
  await done;
  await flush();
  f.released();
  await assert.rejects(batch.run(input, result), /unavailable/);
});

test('late loss of a replaced device cannot disconnect the new lazy resource', async () => {
  const first = Promise.withResolvers();
  const next = Promise.withResolvers();
  const released = [];
  const connection = createComputeConnection((device) => ({
    dispose() { released.push(device.name); },
  }));
  const a = { name: 'a', lost: first.promise };
  const b = { name: 'b', lost: next.promise };
  connection.connect(a);
  assert.equal(connection.current(), undefined);
  const previous = connection.ensure();
  connection.connect(a);
  assert.equal(connection.ensure(), previous);
  connection.connect(b);
  const current = connection.ensure();
  first.resolve();
  await flush();
  assert.equal(connection.current(), current);
  assert.deepEqual(released, ['a']);
  next.reject(Error('device lost'));
  await flush();
  assert.equal(connection.connected(), false);
  connection.dispose();
  assert.deepEqual(released, ['a', 'b']);
});

test('padded readback uploads only the active prefix and clears the retired GPU range before encoding', async t => {
  const f = gpu(t);
  const log = [];
  f.device.queue.writeBuffer = (_, offset, data) => log.push(['write', offset, data.byteLength]);
  const encoder = f.device.createCommandEncoder;
  f.device.createCommandEncoder = () => ({
    ...encoder(), clearBuffer: (_, offset, size) => log.push(['zero', offset, size]),
  });
  const batch = await createReadbackBatch(f.device, [64], 4, async () => ({ encode() { log.push('encode'); } }));
  t.after(batch.dispose);
  f.queue.resolve();
  f.map.resolve();
  const mask = new Uint32Array(1);
  await batch.runPadded(new Float32Array(16), mask);
  await batch.runPadded(new Float32Array(4), mask);
  await assert.rejects(batch.run(new Float32Array(4), mask), /Invalid/);
  assert.deepEqual(log, [['write', 0, 64], 'encode', ['zero', 16, 48], ['write', 0, 16], 'encode']);
});

test('three GPU rings release upload and compute at queue completion, keep mappings and reject a fourth', async t => {
  const f = gpu(t);
  const pending = [], copies = [], jobs = [];
  const create = f.device.createBuffer;
  f.device.createBuffer = options => {
    const buffer = create(options);
    if (options.usage & usage.MAP_READ) buffer.mapAsync = () => {
      const mapping = Promise.withResolvers();
      pending.push(mapping);
      return mapping.promise;
    };
    return buffer;
  };
  f.device.createCommandEncoder = () => ({
    copyBufferToBuffer(src, offset, dst) { copies.push([src, dst]); },
    finish() { return {}; },
  });
  f.device.queue.onSubmittedWorkDone = () => {
    const job = Promise.withResolvers();
    jobs.push(job);
    return job.promise;
  };
  const batch = await createReadbackBatch(f.device, [16], 4, async () => ({ encode() {} }), 3);
  t.after(batch.dispose);
  const run = () => batch.run(new Float32Array(4), new Uint32Array(1));
  const counts = () => Object.values(batch.usage()).map(x => x.used);
  assert.deepEqual(Object.values(batch.usage()).map(x => x.capacity), [3, 3, 3]);
  const a = run(), b = run(), c = run();
  await flush();
  assert.deepEqual(counts(), [3, 3, 3]);
  assert.equal(new Set(copies.map(pair => pair[0])).size, 3);
  assert.equal(new Set(copies.map(pair => pair[1])).size, 3);
  jobs[1].resolve();
  await flush();
  assert.deepEqual(counts(), [2, 2, 3]);
  await assert.rejects(run(), /unavailable/);
  assert.equal(batch.usage().readback.misses, 1);
  pending[0].resolve();
  await flush();
  assert.deepEqual(counts(), [2, 2, 3]);
  jobs[0].resolve();
  await a;
  const d = run();
  await flush();
  assert.equal(copies[3][1], copies[0][1]);
  assert.notEqual(copies[3][1], copies[1][1]);
  pending[1].resolve();
  await b;
  assert.deepEqual(counts(), [2, 2, 2]);
  batch.dispose();
  jobs[3].resolve(); pending[3].resolve();
  jobs[2].resolve(); pending[2].resolve();
  await Promise.all([d, c]);
  await flush();
  assert.deepEqual(counts(), [0, 0, 0]);
  f.released();
});

test('throwing device cleanup cannot revive the retired connection or detach its successor', async () => {
  const first = Promise.withResolvers(), next = Promise.withResolvers();
  const a = { lost: first.promise }, b = { lost: next.promise };
  const released = [];
  const connection = createComputeConnection(device => ({
    device,
    dispose() {
      released.push(device);
      if (device === b) connection.connect(a);
      throw Error('release failed');
    },
  }));
  connection.connect(a);
  connection.ensure();
  assert.throws(() => connection.connect(b), /release failed/);
  assert.equal(connection.ensure().device, b);
  first.resolve();
  await flush();
  assert.equal(connection.current().device, b);
  assert.throws(connection.dispose, /release failed/);
  connection.dispose();
  next.resolve();
  await flush();
  assert.equal(connection.connected(), false);
  assert.equal(connection.ensure(), undefined);
  assert.deepEqual(released, [a, b]);
});

test('loss notification may reconnect synchronously without the old callback closing the new device', async () => {
  const first = Promise.withResolvers(), next = Promise.withResolvers();
  const a = { lost: first.promise }, b = { lost: next.promise };
  const connection = createComputeConnection(device => ({ device, dispose() {} }), () => connection.connect(b));
  connection.connect(a);
  assert.equal(connection.ensure().device, a);
  first.resolve();
  await flush();
  assert.equal(connection.ensure().device, b);
  connection.dispose();
});
