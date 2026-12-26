import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { resolve } from 'node:path';
import * as pixi from 'pixi.js';
import { createRunnableDevEnvironment, resolveConfig } from 'vite';
import { load } from './load.mjs';
import { scenes, playerAt, queryOf, FAKE_ASSETS } from './visual-fixtures.mjs';

// Keep the offline module runner alive for init()'s dynamic Pixi import.
const config = await resolveConfig({
  configFile: false, envDir: false, cacheDir: process.cwd(),
  environments: { inline: {
    consumer: 'server', dev: { moduleRunnerTransform: true },
    resolve: { external: true, mainFields: [], conditions: ['node'] },
  } },
}, 'serve');
const environment = createRunnableDevEnvironment('inline', config, {
  hot: false, runnerOptions: { hmr: { logger: false } },
});
after(() => environment.close());
await environment.init();
const internal = path => environment.runner.import(resolve('src', path));
const { createBattlePainting, paintGpuOverlay } = await internal('application/sessions/battlePainting.ts');
const { WebGpuSceneRenderer } = await internal('graphics/webgpu/renderer.ts');
const { createCpuArena } = await load('memory');
const { createParticleCloud, spawnBurst } = await load('effects');
const noop = () => {};
const snapshot = rows => Object.freeze({ visit(consume) { for (const row of rows) consume(...row); } });
const row = [10.75, 20, 4, '#ff8800', 0.5];

function world(sceneId, battleParticles) {
  const data = scenes.createSceneSnapshot({
    sceneId, time: 3, tick: 1, battleParticles,
    camera: { x: 2.5, y: 4 }, viewport: { width: 128, height: 64 },
    player: playerAt(), monsters: [], npcs: [], projectiles: [],
  });
  const dungeon = { data: { staticCanvas: {}, width: 128, height: 64 } };
  const scene = scenes.buildWorldSceneInput(queryOf(data, { dungeon }), FAKE_ASSETS);
  assert.equal(scene.sceneId, sceneId + '-7');
  assert.equal(scene.battleParticles, battleParticles);
  // Exercise the real renderer without uploading fixture art to a Node canvas.
  return { ...scene, ground: [], sprites: [], lighting: undefined };
}

function temporary(t, target, key, value) {
  const prior = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, value });
  t.after(() => prior ? Object.defineProperty(target, key, prior) : Reflect.deleteProperty(target, key));
}

async function harness(t, failInit = false) {
  temporary(t, globalThis, 'window', { isSecureContext: true });
  temporary(t, globalThis.navigator, 'gpu', { requestAdapter: async () => ({ requestDevice: async () => device }) });
  temporary(t, globalThis, 'GPUBufferUsage', { VERTEX: 32, COPY_DST: 8 });
  const log = [], uploads = [], pipelines = [], attachments = [];
  const fence = Promise.withResolvers();
  const queue = {
    writeBuffer(buffer, offset, data, start, length) {
      uploads.push(data.slice(start, start + length));
    },
    submit() { log.push('submitted'); },
    onSubmittedWorkDone: () => fence.promise,
  };
  const device = {
    destroy: noop,
    queue, limits: { minStorageBufferOffsetAlignment: 256 },
    createBuffer: desc => ({ ...desc, destroy() { log.push('released'); } }),
    createShaderModule: desc => desc,
    async createRenderPipelineAsync(desc) {
      if (failInit) throw Error('pipeline rejected');
      pipelines.push(desc);
      return desc;
    },
    createCommandEncoder: () => ({
      beginRenderPass(desc) {
        attachments.push(desc.colorAttachments[0]);
        return {
          setPipeline: noop, setVertexBuffer: noop, end: noop,
          draw(vertices, count) { log.push([vertices, count]); },
        };
      },
      finish: noop,
    }),
  };
  const context = {
    getConfiguration: () => ({ format: 'bgra8unorm' }),
    getCurrentTexture: () => ({ createView: () => 'screen' }),
  };
  t.mock.method(pixi.Application.prototype, 'init', async function (options) {
    assert.equal(options.gpu.device, device);
    this.renderer = {
      gpu: { device }, type: pixi.RendererType.WEBGPU,
      render() { log.push('world'); }, resize: noop, destroy: noop,
    };
  });
  const renderer = WebGpuSceneRenderer({ canvas: { getContext: () => context }, width: 256, height: 128 });
  await renderer.init();
  t.after(() => { renderer.destroy(); fence.resolve(); });
  return { renderer, log, uploads, pipelines, attachments, queue, fence };
}

test('world and dungeon submit once, preserving Canvas rounding, source-over and frame scope', async t => {
  const { renderer, log, uploads, pipelines, attachments, fence } = await harness(t);
  const particles = snapshot([row, [8, 8, 2, '#0f0', 1]]);
  const frame = world('world', particles);
  assert.equal(renderer.battleParticlesDrawn, false);
  renderer.render(frame);
  assert.equal(renderer.battleParticlesDrawn, true);
  assert.deepEqual(log, ['world', [4, 2], 'submitted']);
  assert.equal(pipelines[0].label, 'Battle particles');
  assert.equal(pipelines[0].vertex.buffers[0].stepMode, 'instance');
  assert.equal(pipelines[0].fragment.targets[0].blend.color.dstFactor, 'one-minus-src-alpha');
  assert.deepEqual(attachments, [{ view: 'screen', loadOp: 'load', storeOp: 'store' }]);
  assert.deepEqual(uploads, [new Float32Array([
    6 / 64 - 1, 1 - 14 / 32, 4 / 64, -4 / 32, 1, 136 / 255, 0, 0.5,
    5 / 64 - 1, 1 - 3 / 32, 2 / 64, -2 / 32, 0, 1, 0, 1,
  ])]);
  renderer.render(world('dungeon', undefined));
  assert.equal(renderer.battleParticlesDrawn, false);
  renderer.render(world('dungeon', particles));
  assert.equal(renderer.battleParticlesDrawn, true);
  assert.equal(uploads.length, 2);
  renderer.resize(300, 200);
  assert.equal(renderer.battleParticlesDrawn, false);
  renderer.render(frame);
  renderer.destroy();
  renderer.destroy();
  assert.equal(renderer.battleParticlesDrawn, false);
  assert.ok(!log.includes('released'));
  fence.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(log.filter(item => item === 'released').length, 1);
});

test('pool bursts and sampled trails use a frozen frame even after pool clear', async t => {
  const { renderer, log } = await harness(t);
  const pool = createParticleCloud(createCpuArena(512 * 32), 512);
  const rng = () => 0.5;
  spawnBurst(pool, rng, 15, 10, '#ffccee', 6, false, false);
  const burst = pool.size();
  assert.ok(burst > 0);
  pool.sampleTrail({ owner: 'player', kind: 'fireball' }, {
    from: { x: 0, y: 10 }, to: { x: 35, y: 10 }, velocity: { vx: 205, vy: 0 }, trailTick: true,
  }, rng);
  const rows = [];
  pool.visit((...values) => rows.push(Object.freeze(values)));
  assert.ok(rows.length > burst);
  const frame = world('dungeon', snapshot(Object.freeze(rows)));
  pool.clear();
  renderer.render(frame);
  assert.deepEqual(log, ['world', [4, rows.length], 'submitted']);
  pool.dispose();
});

test('invalid and overflowing batches never partially submit, queue failure restores Canvas', async t => {
  const { renderer, uploads, queue } = await harness(t);
  const frame = world('world', snapshot([row]));
  for (const rows of [[], [row, [1, 1, 1, 'red', 1]], Array(513).fill(row)]) {
    renderer.render({ ...frame, battleParticles: snapshot(rows) });
    assert.equal(renderer.battleParticlesDrawn, false);
  }
  assert.equal(uploads.length, 0);
  renderer.render(frame);
  assert.equal(renderer.battleParticlesDrawn, true);
  queue.submit = () => { throw Error('lost'); };
  renderer.render(frame);
  assert.equal(renderer.battleParticlesDrawn, false);
  const rects = [];
  const ctx = { fillRect(...args) { rects.push(args); } };
  const { renderParticles } = createBattlePainting({ particles: frame.battleParticles });
  const paint = () => renderParticles(ctx, 2.5, 4);
  assert.throws(() => paintGpuOverlay(ctx, () => {
    paint();
    assert.equal(rects.length, 0);
    paintGpuOverlay(ctx, paint, noop, renderer.battleParticlesDrawn);
    paint();
    throw Error('nested');
  }, noop, true), /nested/);
  paint();
  assert.deepEqual(rects, [[6, 14, 4, 4], [6, 14, 4, 4]]);
  assert.equal(ctx.globalAlpha, 1);
});

test('optional pipeline rejection leaves the world available', async t => {
  const { renderer, log } = await harness(t, true);
  renderer.render(world('world', snapshot([row])));
  assert.equal(renderer.battleParticlesDrawn, false);
  assert.deepEqual(log, ['world']);
});

test('filtered world draws battle batch between impact and night, loss invalidates feedback', async t => {
  const { renderer, log, fence } = await harness(t);
  const frame = world('world', snapshot([row]));
  renderer.render({ ...frame, battleParticles: undefined });
  log.length = 0;
  renderer.impacts = {
    render() { log.push('impact'); },
    drawFireflies() { log.push('night'); return true; },
    dispose: noop,
  };
  renderer.triggerShockwave({ x: 10, y: 10 });
  renderer.render(frame);
  assert.equal(renderer.battleParticlesDrawn, true);
  assert.equal(renderer.drawFireflies(frame), true);
  assert.deepEqual(log, ['world', 'world', 'impact', [4, 1], 'submitted', 'night']);
  await renderer.watchDeviceLoss(Promise.resolve({ reason: 'lost' }));
  assert.equal(renderer.battleParticlesDrawn, false);
  fence.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(log.at(-1), 'released');
});
