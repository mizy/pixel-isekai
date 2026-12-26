import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
const { createComputeKernel, createDeadlineResult } = (
  await runnerImport(resolve('src/compute/index.ts'), { configFile: false })
).module;

test('a deadline consumes once, accepts undefined, drops overflow, cancellation and late answers', () => {
  let calls = 0;
  const fallback = () => ++calls;
  const ok = createDeadlineResult(fallback);
  assert.equal(ok.resolve(undefined), true);
  assert.equal(ok.take(), undefined);
  assert.throws(() => ok.take(), /consumed/);
  const full = createDeadlineResult(fallback);
  full.resolve(77, true);
  assert.equal(full.resolve(80), false);
  assert.equal(full.take(), 1);
  const lost = createDeadlineResult(fallback);
  lost.resolve(90);
  lost.invalidate();
  assert.equal(lost.take(), 2);
  const cancelled = createDeadlineResult(fallback);
  cancelled.cancel();
  assert.equal(cancelled.resolve(1), false);
  assert.throws(() => cancelled.take(), /consumed/);
  assert.equal(calls, 2);
});

test('compute snapshots binding offsets before async compile and rejects mapped or out-of-range buffers', async (t) => {
  const old = globalThis.GPUBufferUsage;
  t.after(() => (old === undefined ? delete globalThis.GPUBufferUsage : (globalThis.GPUBufferUsage = old)));
  globalThis.GPUBufferUsage = { STORAGE: 128, UNIFORM: 64 };
  let compiled = 0,
    bound;
  const device = {
    limits: {
      maxComputeWorkgroupSizeX: 256,
      maxComputeInvocationsPerWorkgroup: 256,
      minStorageBufferOffsetAlignment: 256,
      maxStorageBufferBindingSize: 1024,
    },
    createShaderModule() {
      compiled++;
    },
    async createComputePipelineAsync() {
      return { getBindGroupLayout: () => ({}) };
    },
    createBindGroup({ entries }) {
      bound = entries;
    },
  };
  const buffer = { size: 512, usage: 128, mapState: 'unmapped' };
  const binding = { buffer, offset: 256 };
  const compile = () => createComputeKernel(device, '', 'test', 64, [binding]);
  const pending = compile();
  binding.offset = 128;
  await pending;
  assert.deepEqual(bound[0].resource, { buffer, offset: 256, size: 256 });
  await assert.rejects(compile(), /range/);
  binding.offset = 512;
  await assert.rejects(compile(), /range/);
  binding.offset = 0;
  buffer.mapState = 'mapped';
  await assert.rejects(compile(), /Mapped/);
  assert.equal(compiled, 1);
});

test('spark uploads retain their original slice across compile and skip idle encodes', async (t) => {
  const { createSparkKernel } = (await runnerImport(resolve('src/effects/index.ts'), { configFile: false })).module;
  const old = globalThis.GPUBufferUsage;
  t.after(() => (old === undefined ? delete globalThis.GPUBufferUsage : (globalThis.GPUBufferUsage = old)));
  globalThis.GPUBufferUsage = { STORAGE: 128, UNIFORM: 64, COPY_DST: 8 };
  const writes = [];
  const device = {
    limits: {
      maxComputeWorkgroupSizeX: 256, maxComputeInvocationsPerWorkgroup: 256,
      minStorageBufferOffsetAlignment: 256, maxStorageBufferBindingSize: 1024,
      maxComputeWorkgroupsPerDimension: 65535,
    },
    queue: { writeBuffer(_, offset, data) { writes.push([offset, data.byteLength]); } },
    createShaderModule() {},
    async createComputePipelineAsync() { return { getBindGroupLayout() {} }; },
    createBindGroup() {},
  };
  const buffer = { size: 512, usage: 136 };
  const origin = { buffer, offset: 256, size: 16 };
  const pending = createSparkKernel(device, [{ buffer, size: 16 }, origin]);
  origin.offset = 0;
  const sparks = await pending;
  const encoder = { beginComputePass: () => ({
    setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {},
  }) };
  assert.throws(() => sparks.stageOrigin(1, 2, 3, 4), RangeError);
  sparks.stageOrigin(0, 2, 3, 4);
  sparks.encode(encoder, 0);
  assert.deepEqual(writes, []);
  sparks.encode(encoder, 1);
  sparks.encode(encoder, 1);
  assert.deepEqual(writes, [[256, 16]]);
});
