import { verifyForecast } from '../performance/forecast.mjs';
import { benchmarkResident } from '../performance/resident.mjs';
import { benchmarkCandidates } from '../performance/candidates.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

// Readback only in the test harness. Production binds the same output to the draw pass.
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
server.middlewares.use('/gpu-test', (_, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.end('<!DOCTYPE html><title>GPU test</title>');
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(server.resolvedUrls.local[0] + 'gpu-test');
  const workers = await page.evaluate(async () => {
    const { createWorkerPool } = await import('/src/compute/index.ts');
    const pool = createWorkerPool(
      () => new Worker('/tests/integration/worker.mjs', { type: 'module' }),
      1,
      1,
    );
    const page = new Uint32Array([5, 8, 13, 21]);
    const result = (p) => p.catch((e) => e.name);
    try {
      const first = new AbortController();
      const second = new AbortController();
      const a = result(pool.run('tick', page, first.signal));
      const b = result(pool.run('tick', page, second.signal));
      const full = pool.run('tick', page).catch((e) => e.message);
      first.abort();
      second.abort();
      const output = new Uint32Array(await pool.run('tick', page.subarray(1, 3)));
      const invalid = await pool.run('missing', page).catch((e) => e.message);
      const next = result(pool.run('tick', page));
      pool.dispose();
      return [await a, await b, await full, [...output], [...page], invalid, await next];
    } finally {
      pool.dispose();
    }
  });
  assert.deepEqual(workers, [
    'AbortError',
    'AbortError',
    'Worker queue full',
    [9, 14],
    [5, 8, 13, 21],
    'Error: Unknown kernel: missing',
    'Error',
  ]);
  console.log('Chrome Worker transfers and cancellation passed');
  const report = await page.evaluate(async () => {
    const { createGpuArena } = await import('/src/memory/index.ts');
    const { createComputeKernel } = await import('/src/compute/index.ts');
    const adapter = await navigator.gpu?.requestAdapter();
    if (!adapter) throw Error('No WebGPU adapter');
    const device = await adapter.requestDevice();
    device.pushErrorScope('validation');
    const count = 100003;
    const bytes = count * 4;
    const buffer = device.createBuffer({
      size: bytes,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    const arena = createGpuArena(buffer, device.limits.minStorageBufferOffsetAlignment);
    const region = arena.acquire(bytes);
    const read = device.createBuffer({
      size: bytes,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    try {
      const input = Float32Array.from({ length: count }, (_, i) => i);
      device.queue.writeBuffer(buffer, 0, input);
      const kernel = await createComputeKernel(
        device,
        `
        override width: u32;
        @group(0) @binding(0) var<storage,read_write> values:array<f32>;
        @compute @workgroup_size(width) fn main(@builtin(global_invocation_id) id:vec3u) {
          if (id.x >= arrayLength(&values)) {return;}
          values[id.x] = values[id.x] + 0.5;
        }`,
        'position-step',
        64,
        [region],
      );
      const encoder = device.createCommandEncoder();
      kernel.encode(encoder, 0);
      kernel.encode(encoder, count);
      kernel.encode(encoder, count);
      encoder.copyBufferToBuffer(buffer, 0, read, 0, bytes);
      device.queue.submit([encoder.finish()]);
      const retired = region.release(device.queue.onSubmittedWorkDone());
      const early = arena.acquire(bytes);
      await read.mapAsync(GPUMapMode.READ);
      const output = new Float32Array(read.getMappedRange());
      const mismatch = output.findIndex((v, i) => v !== i + 1);
      read.unmap();
      await retired;
      const returned = arena.acquire(bytes);
      await returned?.release(Promise.resolve());
      const error = await device.popErrorScope();
      return { count, mismatch, early: !!early, reclaimed: !!returned, error: error?.message ?? null };
    } finally {
      read.destroy();
      arena.dispose();
      device.destroy();
    }
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(report, { count: 100003, mismatch: -1, early: false, reclaimed: true, error: null });
  console.log('Chrome WebGPU', report);
  const timing = await page.evaluate(benchmarkCandidates);
  console.log('Candidate parity', JSON.stringify(timing));
  console.log('Resident benchmarks', JSON.stringify(await page.evaluate(benchmarkResident)));
  console.log('Forecast parity', JSON.stringify(await page.evaluate(verifyForecast)));
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
