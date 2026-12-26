import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import * as pixi from 'pixi.js';
import { runnerImport } from 'vite';

const load = async (path) =>
  (await runnerImport(resolve('src/graphics', path), { configFile: false })).module;
const { compileGraph } = await load('graph/compile.ts');
const { createTargetPool } = await load('targets/pool.ts');
const { WebGpuSceneRenderer } = await load('webgpu/renderer.ts');
const spec = { width: 480, height: 270, format: 'bgra8unorm', usage: 'render-sampled' };
const pass = (writes, reads, draw = () => {}, temporary) => ({ name: writes, reads, writes, draw, temporary });

test('only live passes run, shared inputs survive their final reader, then alias safely', () => {
  let count = 0;
  const pool = createTargetPool(() => ({ id: ++count }), () => {});
  const plan = compileGraph([
    pass('screen', ['c'], (log, get) => log.push(['screen', get('c').id])),
    pass('dead', ['a'], () => assert.fail(), spec),
    pass('c', ['b', 'mask'], (log, get) => log.push(['c', get('c').id]), spec),
    pass('mask', ['a'], (log, get) => log.push(['mask', get('a').id])),
    pass('b', ['a'], (log, get) => log.push(['b', get('b').id, get('a').id]), spec),
    pass('a', [], (log, get) => log.push(['a', get('a').id]), spec),
  ], 'screen');
  const log = [];
  plan.run(log, pool);
  assert.deepEqual(log, [['a', 1], ['b', 2, 1], ['mask', 1], ['c', 1], ['screen', 1]]);
  plan.run([], pool);
  assert.equal(count, 2);
  pool.dispose();
});

test('reject cycles including self-sampling and dead branches, ambiguous and missing inputs', () => {
  const cycle = [pass('a', ['b']), pass('b', ['a'])];
  assert.throws(() => compileGraph(cycle, 'a'), /cycle/);
  assert.throws(() => compileGraph([...cycle, pass('screen', [])], 'screen'), /cycle/);
  assert.throws(() => compileGraph([pass('a', ['a'])], 'a'), /cycle/);
  assert.throws(() => compileGraph([pass('a', []), pass('a', [])], 'a'), /Multiple/);
  assert.throws(() => compileGraph([pass('a', ['unknown'])], 'a'), /Missing/);
});

test('a failed pass returns its target, incompatible descriptors and stale leases never alias', () => {
  const destroyed = [];
  const pool = createTargetPool(() => ({}), (t) => destroyed.push(t));
  let first;
  const plan = compileGraph([pass('a', [], (_, get) => {
    first = get('a');
    get('unbound');
  }, spec)], 'a');
  assert.throws(() => plan.run(null, pool), /cannot access/);
  const lease = pool.acquire(spec);
  assert.equal(lease.target, first);
  lease.release();
  lease.release();
  for (const change of [{ width: 1 }, { height: 1 }, { format: 'rgba16float' }, { usage: 'storage' }]) {
    const other = pool.acquire({ ...spec, ...change });
    assert.notEqual(other.target, first);
    other.release();
  }
  const pending = pool.acquire(spec);
  pool.reset();
  pending.release();
  assert.equal(new Set(destroyed).size, 5);
  assert.notEqual(pool.acquire(spec).target, first);
  pool.dispose();
  pool.dispose();
  assert.equal(destroyed.length, 6);
  assert.throws(() => pool.acquire(spec), /disposed/);
});

function harness() {
  const log = [], textures = [];
  const stage = new pixi.Container();
  const renderer = WebGpuSceneRenderer({
    canvas: {}, width: 480, height: 270, onDeviceLost: () => log.push('lost'),
  });
  const app = {
    stage,
    renderer: {
      render({ container, target }) {
        if (target) {
          assert.equal(container, renderer.worldRoot);
          assert.equal(container.parent, null);
          log.push('world');
        } else {
          assert.equal(container, stage);
          assert.equal(stage.children[0], renderer.worldRoot);
          assert.equal(renderer.postSprite.visible, false);
          log.push('direct');
        }
        assert.equal(stage.children.at(-1), renderer.overlayLayer);
      },
      resize() { log.push('resize'); },
    },
    render() {
      assert.equal(renderer.postSprite.texture, textures.at(-1));
      assert.equal(renderer.postSprite.filters.length, 1);
      assert.equal(stage.children.at(-1), renderer.overlayLayer);
      log.push('wave');
    },
    destroy() { stage.destroy({ children: true }); },
  };
  const api = {
    ...pixi,
    RenderTexture: {
      create(options) {
        const texture = pixi.RenderTexture.create(options);
        textures.push(texture);
        return texture;
      },
    },
  };
  renderer.createSceneGraph(api, app);
  Object.assign(renderer, {
    app, pixi: api, initialized: true,
    impacts: {
      render() { log.push('sparks'); },
      drawFireflies() { log.push('night'); return true; },
      dispose() {},
    },
  });
  const frame = {
    time: 1, viewport: { logicalWidth: 480, logicalHeight: 270 },
    camera: { x: 0, y: 0 }, ground: [], sprites: [],
  };
  return { renderer, log, textures, frame };
}

test('renderer switches between direct and filtered scenes without replaying world or HUD', () => {
  const { renderer, log, textures, frame } = harness();
  renderer.render(frame);
  const stale = renderer.drawFireflies;
  assert.deepEqual(log, ['direct', 'sparks']);
  assert.equal(textures.length, 0);
  renderer.triggerShockwave({ x: 10, y: 20 });
  renderer.render(frame);
  assert.equal(stale(frame), false);
  assert.equal(renderer.drawFireflies(frame), true);
  renderer.render(frame);
  assert.deepEqual(log, ['direct', 'sparks', 'world', 'wave', 'sparks', 'night', 'world', 'wave', 'sparks']);
  assert.equal(textures.length, 1);
  assert.equal(renderer.postSprite.texture, pixi.Texture.EMPTY);
  renderer.render({ ...frame, time: 2 });
  assert.deepEqual(log.slice(-2), ['direct', 'sparks']);
  assert.equal(renderer.diagnostics().shockwaveFrames, 2);
  const old = renderer.drawFireflies;
  const source = textures[0].source;
  let unloaded = 0;
  source.on('unload', () => unloaded++);
  renderer.resize(960, 540);
  assert.equal(old(frame), false);
  assert.equal(unloaded, 1);
  assert.equal(source.destroyed, false);
  assert.equal(textures[0].destroyed, true);
  renderer.render(frame);
  assert.equal(textures.length, 1);
  const wave = renderer.triggerShockwave({ x: 1, y: 2 });
  renderer.render(frame);
  assert.equal(textures[1].width, 960);
  assert.equal(textures[1].height, 540);
  renderer.destroy();
  renderer.destroy();
  wave.stop();
  assert.equal(textures[1].destroyed, true);
});

test('loss and rejected loss fence invalidate both the target and deferred night command', async () => {
  for (const reject of [true, false]) {
    const { renderer, frame, textures, log } = harness();
    renderer.triggerShockwave({ x: 12, y: 12 });
    renderer.render(frame);
    const draw = renderer.drawFireflies;
    await renderer.watchDeviceLoss(reject ? Promise.reject(Error('lost')) : Promise.resolve({}));
    assert.equal(textures[0].destroyed, true);
    assert.equal(draw(frame), false);
    renderer.render(frame);
    renderer.resize(100, 100);
    assert.deepEqual(log, ['world', 'wave', 'sparks', 'lost']);
    renderer.destroy();
  }
  const { renderer, log } = harness();
  const late = renderer.watchDeviceLoss(Promise.resolve({}));
  renderer.destroy();
  await late;
  assert.deepEqual(log, []);
});

test('low detail cancels pending refraction without suppressing sparks or replaying hits', () => {
  const { renderer, log, textures, frame } = harness();
  renderer.triggerShockwave({ x: 10, y: 20 });
  renderer.render({ ...frame, refraction: false });
  renderer.render(frame);
  assert.equal(textures.length, 0);
  assert.equal(renderer.diagnostics().activeShockwaves, 0);
  assert.deepEqual(log, ['direct', 'sparks', 'direct', 'sparks']);
  renderer.triggerShockwave({ x: 10, y: 20 });
  renderer.render(frame);
  assert.equal(textures.length, 1);
  renderer.destroy();
});
