import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const load = async (path) => (await runnerImport(resolve(path), { configFile: false })).module;
const { createImpacts } = await load('src/graphics/particles/impacts.ts');
const { createSparkKernel, createFireflyKernel, paintNightFireflies, fireflyCount } =
  await load('src/effects/index.ts');

const view = { time: 3.25, night: 0.81, viewW: 480, viewH: 270, firstPageFinalized: true };
const frame = {
  ...view, count: fireflyCount(view),
  scaleX: 2 / 480, scaleY: -2 / 270, offsetX: -1, offsetY: 1,
};
const scene = { time: view.time, camera: { x: 5, y: 6 }, viewport: { logicalWidth: 480, logicalHeight: 270 } };
const noop = () => {};

async function harness(t, factory = createFireflyKernel) {
  const previous = globalThis.GPUBufferUsage;
  if (!previous) {
    globalThis.GPUBufferUsage = { STORAGE: 128, VERTEX: 32, COPY_DST: 8, UNIFORM: 64 };
    t.after(() => { delete globalThis.GPUBufferUsage; });
  }
  const buffers = [], writes = [], commands = [], groups = [], shaders = [];
  const fence = Promise.withResolvers();
  const queue = {
    writeBuffer(buffer, offset, data) { writes.push({ buffer, offset, data: data.slice() }); },
    submit() { commands.push('submit'); },
    onSubmittedWorkDone() { commands.push('fence'); return fence.promise; },
  };
  const device = {
    queue,
    limits: {
      minStorageBufferOffsetAlignment: 256, minUniformBufferOffsetAlignment: 256,
      maxComputeWorkgroupSizeX: 256, maxComputeInvocationsPerWorkgroup: 256,
      maxComputeWorkgroupsPerDimension: 65535,
      maxStorageBufferBindingSize: 65536, maxUniformBufferBindingSize: 65536,
    },
    createBuffer(desc) {
      const buffer = { ...desc, destroyed: 0, destroy() { this.destroyed++; } };
      buffers.push(buffer);
      return buffer;
    },
    createShaderModule(desc) { shaders.push(desc); return desc; },
    async createComputePipelineAsync({ compute }) {
      assert.equal(compute.constants.width, 64);
      return { getBindGroupLayout: noop };
    },
    createBindGroup({ entries }) { groups.push(entries.map((entry) => entry.resource)); return entries; },
    async createRenderPipelineAsync(desc) { return desc; },
    createCommandEncoder() {
      return {
        beginComputePass: () => ({
          setPipeline: noop, setBindGroup: noop, end: noop,
          dispatchWorkgroups(n) { commands.push(['compute', n]); },
        }),
        beginRenderPass: () => ({
          setPipeline: noop, end: noop,
          setVertexBuffer(slot, buffer, offset, size) {
            commands.push(['vertex', buffers.indexOf(buffer), offset, size]);
          },
          draw(vertices, count) { commands.push(['draw', vertices, count]); },
        }),
        finish: noop,
      };
    },
  };
  const context = {
    getConfiguration: () => ({ format: 'bgra8unorm' }),
    getCurrentTexture: () => ({ createView: noop }),
  };
  const particles = await createImpacts(device, context, createSparkKernel, factory);
  t.after(() => { particles.dispose(); fence.resolve(); });
  return { particles, buffers, writes, commands, groups, shaders, fence, queue };
}

test('impact and night kernels use disjoint resident slices, ordered draws and a shared retirement fence', async (t) => {
  const { particles, buffers, groups, commands, writes, fence } = await harness(t);
  particles.render(scene);
  particles.spawnImpact(1, 2);
  particles.render(scene);
  assert.equal(particles.drawFireflies(frame), true);
  const sparks = groups[0][2], night = groups[1][1];
  assert.equal(sparks.buffer, night.buffer);
  assert.ok(sparks.offset + sparks.size <= night.offset);
  assert.deepEqual(commands, [
    ['compute', 1], ['vertex', 0, sparks.offset, sparks.size], ['draw', 4, 64], 'submit',
    ['compute', 1], ['vertex', 0, night.offset, night.size], ['draw', 4, 44], 'submit',
  ]);
  assert.deepEqual(writes.map(({ data }) => data.byteLength), [16, 32, 48]);
  particles.dispose();
  particles.dispose();
  assert.equal(particles.drawFireflies(frame), false);
  assert.equal(commands.filter((c) => c === 'fence').length, 1);
  assert.ok(buffers.every((b) => !b.destroyed));
  fence.resolve();
  await new Promise(setImmediate);
  assert.ok(buffers.every((b) => b.destroyed === 1));
});

test('clear invalidates an unused frame, independent hosts and repeated frames stay isolated', async (t) => {
  const a = await harness(t), b = await harness(t);
  a.particles.render(scene);
  b.particles.render(scene);
  a.particles.spawnImpact(4, 5);
  const stale = a.particles.drawFireflies;
  a.particles.clear();
  assert.equal(a.particles.drawFireflies(frame), false);
  assert.equal(b.particles.drawFireflies({ ...frame, time: 0 }), false);
  assert.equal(b.particles.drawFireflies(frame), true);
  assert.equal(b.particles.drawFireflies(frame), false);
  a.particles.render(scene);
  assert.equal(stale(frame), false);
  assert.deepEqual(a.commands, []);
  assert.equal(a.particles.drawFireflies(frame), true);
  assert.notEqual(a.buffers[0], b.buffers[0]);
});

test('optional compilation or queue failure leaves Canvas eligible and does not retry a broken pass', async (t) => {
  const a = await harness(t, async () => { throw Error('pipeline unavailable'); });
  a.particles.render(scene);
  assert.equal(a.particles.drawFireflies(frame), false);
  a.particles.spawnImpact(8, 9);
  a.particles.render(scene);
  assert.ok(a.commands.includes('submit'));
  const b = await harness(t);
  b.queue.submit = () => { throw Error('device lost'); };
  b.particles.render(scene);
  assert.equal(b.particles.drawFireflies(frame), false);
  b.particles.render(scene);
  assert.equal(b.particles.drawFireflies(frame), false);
  assert.equal(b.writes.length, 1);
  b.particles.dispose();
  b.fence.reject(Error('device lost'));
  await new Promise(setImmediate);
  assert.ok(b.buffers.every((buffer) => buffer.destroyed === 1));
});

function canvasProbe() {
  const dots = [];
  const ctx = {
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    canvas: { width: 1440, height: 810 },
    getTransform: () => ({ a: 3, b: 0, c: 0, d: 3, e: 0, f: 0 }),
    createRadialGradient: () => ({ addColorStop: noop }),
    save: noop, restore: noop,
    fillRect(x, y, w, h) {
      if (w <= 2) dots.push({ x, y, w, h, rgba: this.fillStyle.slice(5, -1).split(',').map(Number) });
    },
  };
  return { ctx, dots };
}

// Node has no GPU here. Compare the actual uploaded uniform ABI and a float32
// reference of the workgroup arithmetic against the real Canvas draw calls.
test('GPU parameters reproduce Canvas pixel grid, pulse, palette and finale count', async (t) => {
  const { particles, writes, shaders } = await harness(t);
  const shader = shaders.find((s) => s.label === 'Night fireflies').code;
  assert.match(shader, /if \(i >= view.count\) \{ return; \}/);
  const f = Math.fround;
  for (const firstPageFinalized of [false, true]) {
    const input = { ...view, firstPageFinalized };
    const { ctx, dots } = canvasProbe();
    paintNightFireflies(ctx, input);
    particles.render(scene);
    assert.ok(particles.drawFireflies({ ...frame, count: fireflyCount(input) }));
    const { data } = writes.at(-1);
    const [width, height, time, night, sx, sy, ox, oy] = data;
    assert.equal(new Uint32Array(data.buffer)[8], dots.length);
    assert.equal(dots.length, firstPageFinalized ? 44 : 34);
    dots.forEach(({ x, y, w, h, rgba }, i) => {
      const phase = f(time * f(f(0.3) + f((i % 5) * f(0.09))));
      const dx = f(Math.sin(f(f(i * f(17.3)) + phase)));
      const dy = f(Math.cos(f(f(i * f(9.7)) + f(phase * f(0.8)))));
      const px = Math.round((dx * 0.5 + 0.5) * width);
      const py = Math.round((dy * 0.5 + 0.5) * height);
      assert.ok(Math.abs(px * sx + ox - (x / 240 - 1)) < 1e-6);
      assert.ok(Math.abs(py * sy + oy - (1 - y / 135)) < 1e-6);
      assert.equal(w, i % 4 ? 1 : 2);
      assert.equal(h, w);
      const pulse = Math.abs(Math.sin(f(time * 2 + f(i * f(1.7)))));
      const alpha = Math.round(night * (0.3 + 0.45 * pulse) * 100) / 100;
      assert.deepEqual(rgba, [...(i % 3 ? [150, 245, 215] : [255, 240, 160]), alpha]);
    });
  }
});

test('renderNight submits once or paints the original Canvas dots, with no leaked overlay command', async (t) => {
  const { createBattlePainting, paintGpuOverlay } = await load('src/scenes/index.ts');
  const { particles, writes, commands } = await harness(t);
  const session = {
    ...view, hours: 12, lowDetail: false, assets: {}, flags: { firstPageFinalized: true },
    world: { lamps: [], portal: { x: -200, y: -200 } }, player: { x: 10, y: 10 },
    anchorLights: noop, nightFactor: () => session.night,
  };
  const { renderNight } = createBattlePainting(session);
  const { ctx, dots } = canvasProbe();
  const paint = (ctx) => renderNight(ctx, 0, 0);
  const overlay = () => paintGpuOverlay(ctx, paint, particles.drawFireflies);
  particles.render(scene);
  overlay();
  assert.equal(dots.length, 0);
  assert.equal(writes.length, 1);
  assert.deepEqual(commands.at(-2), ['draw', 4, 44]);
  particles.render(scene);
  session.lowDetail = true;
  overlay();
  assert.equal(dots.length, 44);
  assert.equal(writes.length, 1);
  session.lowDetail = false;
  session.night = 0.12;
  overlay();
  assert.equal(dots.length, 44);
  assert.equal(writes.length, 1);
  session.night = view.night;
  assert.throws(() => paintGpuOverlay(ctx, () => { throw Error('abort'); }, particles.drawFireflies));
  paint(ctx);
  assert.equal(dots.length, 88);
  particles.dispose();
  overlay();
  assert.equal(dots.length, 132);
  assert.equal(writes.length, 1);
});

test('adjacent hit origins coalesce once per submission and preserve each sampled value', async (t) => {
  const { particles, writes, fence } = await harness(t);
  particles.render(scene);
  particles.spawnImpact(3, 6);
  particles.spawnImpact(7, 11);
  assert.equal(writes.length, 0);
  particles.render(scene);
  assert.equal(writes.length, 2);
  assert.deepEqual(Array.from(new Float32Array(writes[0].data.buffer)), [3, 6, scene.time, 0, 7, 11, scene.time, 1]);
  particles.render(scene);
  assert.equal(writes.length, 3);
  particles.dispose();
  fence.resolve();
});

test('multiple simulation hits between frames retain distinct absolute birth times', async t => {
  const { particles, writes } = await harness(t);
  particles.render(scene);
  particles.spawnImpact(2, 3, 3.265625);
  particles.spawnImpact(4, 5, 3.28125);
  particles.render({...scene, time: 3.3});
  assert.deepEqual(Array.from(new Float32Array(writes[0].data.buffer)), [2,3,3.265625,0,4,5,3.28125,1]);
});

test('night tide rain uses the weather slice until scene exit and reconstructs on a new device', async t => {
  const { createWeatherKernel } = await load('src/effects/index.ts');
  const rain = { ...frame, rain: true, count: 256 };
  for (let i = 0; i < 2; i++) {
    const { particles, shaders, commands } = await harness(t, createWeatherKernel);
    assert.ok(shaders.some(shader => shader.label === 'Night tide rain'));
    particles.render(scene);
    assert.equal(particles.drawFireflies(rain), true);
    particles.render(scene);
    assert.equal(particles.drawFireflies(rain), true);
    assert.equal(commands.filter(c => c[0] === 'draw' && c[2] === 256).length, 2);
    particles.render(scene);
    const stale = particles.drawFireflies;
    particles.clear();
    assert.equal(stale(rain), false);
    particles.render(scene);
    assert.equal(particles.drawFireflies(frame), true);
    particles.dispose();
    assert.equal(particles.drawFireflies(rain), false);
  }
});
