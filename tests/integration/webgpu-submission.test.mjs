import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { resolve } from 'node:path';
import { setImmediate as flush } from 'node:timers/promises';
import * as pixi from 'pixi.js';
import { createRunnableDevEnvironment, resolveConfig } from 'vite';

// Keep dynamic imports alive across host.start(), using the installed Pixi module.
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
const { WebGpuRendererHost } = await environment.runner.import(resolve('src/graphics/webgpu/host.ts'));
const scene = {
  time: 1, camera: { x: 0, y: 0 }, viewport: { logicalWidth: 240, logicalHeight: 135 },
  ground: [], sprites: [],
};

function temporary(t, target, key, value) {
  const prior = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, value });
  t.after(() => prior ? Object.defineProperty(target, key, prior) : Reflect.deleteProperty(target, key));
}

function harness(t) {
  const layers = [], phases = [], listeners = new Set();
  const fallbackCanvas = { style: { display: 'inline' } };
  const container = {
    insertBefore(canvas) { layers.push(canvas); canvas.parentElement = this; },
    removeChild(canvas) { layers.splice(layers.indexOf(canvas), 1); },
  };
  temporary(t, globalThis, 'window', { isSecureContext: true });
  temporary(t, globalThis.navigator, 'gpu', { requestAdapter: async () => ({ requestDevice: async () => device }) });
  temporary(t, globalThis, 'document', {
    createElement: () => ({ dataset: {}, style: {}, getContext: () => null }),
  });

  const stack = [], popped = [], submissions = [];
  const first = Promise.withResolvers();
  const lost = Promise.withResolvers();
  const device = Object.assign(new EventTarget(), {
    destroy() { lost.resolve({reason:'destroyed'}); },
    lost: lost.promise,
    pushErrorScope(filter) { stack.push({ filter, ...Promise.withResolvers() }); },
    popErrorScope() {
      const scope = stack.pop();
      popped.push(scope);
      if (popped.length === 3) first.resolve();
      return scope.promise;
    },
    queue: {
      submit(container) {
        submissions.push({ container, scopes: [...stack] });
      },
    },
  });
  t.mock.method(pixi.Application.prototype, 'init', async function () {
    this.renderer = {
      gpu: { device }, type: pixi.RendererType.WEBGPU,
      render: ({ container }) => device.queue.submit(container),
      destroy() {},
    };
  });
  const host = WebGpuRendererHost({
    container, fallbackCanvas, width: 240, height: 135, sceneProvider: () => scene,
    hitSource: {
      onFireHit(listener) { listeners.add(listener); },
      offFireHit(listener) { listeners.delete(listener); },
    },
    onStatus(status) { phases.push(status.phase); },
    onComputeDevice(shared) { assert.equal(shared, device); },
  });
  t.after(() => host.destroy());
  function settle(filter, message = 'invalid submission') {
    const scopes = popped.splice(0, 3);
    assert.deepEqual(scopes.map(s => s.filter), ['validation', 'out-of-memory', 'internal']);
    for (const scope of scopes) scope.resolve(scope.filter === filter ? { message } : null);
  }
  return {
    host, layers, phases, listeners, fallbackCanvas, stack, popped, submissions, device,
    first: first.promise, lost, settle,
  };
}

test('first submission keeps Canvas visible and excludes independent compute while pops are pending', async t => {
  const h = harness(t);
  const start = h.host.start();
  await h.first;
  assert.equal(h.host.isReady, false);
  assert.equal(h.host.status.phase, 'initialising');
  assert.equal(h.layers[0].style.display, 'none');
  assert.equal(h.fallbackCanvas.style.display, 'inline');
  assert.deepEqual(h.submissions[0].scopes, [...h.popped].reverse());
  h.host.render(scene);
  assert.equal(h.submissions.length, 1);
  assert.equal(h.stack.length, 0);
  h.device.pushErrorScope('validation');
  const compute = h.stack.at(-1);
  h.device.queue.submit('compute');
  const failed = h.device.popErrorScope();
  compute.resolve({ message: 'compute failed' });
  assert.equal((await failed).message, 'compute failed');
  h.device.dispatchEvent(new Event('uncapturederror'));
  h.popped.pop();
  h.settle();
  assert.equal((await start).phase, 'ready');
  assert.equal(h.host.isReady, true);
  assert.equal(h.layers[0].style.display, 'block');
  assert.equal(h.fallbackCanvas.style.display, 'none');
  h.device.dispatchEvent(new Event('uncapturederror'));
  await flush();
  assert.equal(h.host.isReady, true);
});

test('async validation failure never presents the first frame and unsubscribes', async t => {
  const h = harness(t);
  const start = h.host.start();
  await h.first;
  assert.equal(h.listeners.size, 1);
  h.settle('validation');
  const status = await start;
  assert.equal(status.failureStage, 'first-frame');
  assert.match(status.reason, /invalid submission/);
  assert.deepEqual(h.phases, ['initialising', 'fallback']);
  assert.equal(h.fallbackCanvas.style.display, 'inline');
  assert.equal(h.layers.length, 0);
  assert.equal(h.listeners.size, 0);
});

test('a newly enabled lighting pass is scoped, later in-flight errors cannot trigger another fallback', async t => {
  const h = harness(t);
  const start = h.host.start();
  await h.first;
  h.settle();
  await start;
  h.host.render({ ...scene, lighting: {
    night: 0.5, lights: [{ x: 50, y: 30, radius: 21, strength: 0.62, color: 0xff8d28, emission: true }],
  } });
  assert.ok(h.submissions.slice(1).some(({ container }) =>
    container.children[0]?.shader?.gpuProgram?.name === 'pixel-world-light-map'));
  const overlay = h.host.drawFireflies;
  assert.equal(overlay.hasLighting(scene.time), true);
  for (const item of h.submissions.slice(1)) assert.deepEqual(item.scopes, [...h.popped].reverse());
  assert.equal(h.stack.length, 0);
  h.host.render(scene);
  assert.equal(overlay.hasLighting(scene.time), false);
  assert.equal(overlay({ time: scene.time }), false);
  assert.equal(h.popped.length, 6);
  h.settle('validation', 'lighting error');
  await flush();
  assert.equal(h.host.status.reason, 'lighting error');
  assert.equal(h.host.status.failureStage, 'render');
  assert.equal(h.fallbackCanvas.style.display, 'inline');
  assert.equal(h.listeners.size, 0);
  h.settle('internal');
  await flush();
  assert.deepEqual(h.phases, ['initialising', 'ready', 'fallback']);
});

for (const failure of [false, true]) {
  test('destroy ignores pending first-frame ' + (failure ? 'failure' : 'success'), async t => {
    const h = harness(t);
    const start = h.host.start();
    await h.first;
    h.host.destroy();
    h.settle(failure ? 'out-of-memory' : undefined);
    assert.equal((await start).phase, 'destroyed');
    assert.deepEqual(h.phases, ['initialising', 'destroyed']);
    assert.equal(h.layers.length, 0);
    assert.equal(h.listeners.size, 0);
    assert.equal(h.fallbackCanvas.style.display, 'inline');
  });
}

test('device loss wins over a pending first frame', async t => {
  const h = harness(t);
  const start = h.host.start();
  await h.first;
  h.lost.resolve({ reason: 'unknown', message: 'lost' });
  await flush();
  h.settle();
  assert.equal((await start).failureStage, 'device-lost');
  assert.deepEqual(h.phases, ['initialising', 'fallback']);
});

test('a rejected scope after validation succeeded still prevents presentation', async t => {
  const h = harness(t);
  const start = h.host.start();
  await h.first;
  const [validation, memory, internal] = h.popped;
  validation.resolve(null);
  memory.resolve(null);
  await flush();
  assert.equal(h.host.isReady, false);
  internal.reject(new Error('scope rejected'));
  assert.equal((await start).reason, 'scope rejected');
  assert.deepEqual(h.phases, ['initialising', 'fallback']);
});

test('sync draw failure unwinds only its own scopes even when a pop rejects', async t => {
  const h = harness(t);
  h.device.pushErrorScope('validation');
  const outer = h.stack[0];
  h.device.queue.submit = () => { throw new Error('submit failed'); };
  const status = await h.host.start();
  assert.equal(status.reason, 'submit failed');
  assert.deepEqual(h.stack, [outer]);
  for (const result of h.popped) result.reject(new Error('late pop rejection'));
  await flush();
});
