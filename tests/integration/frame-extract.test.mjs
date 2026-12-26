import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import * as pixi from 'pixi.js';
import { runnerImport } from 'vite';

const load = async (path) =>
  (await runnerImport(resolve('src/graphics', path), { configFile: false })).module;
const { extractFrame } = await load('extraction/frame.ts');
const { WebGpuSceneRenderer } = await load('webgpu/renderer.ts');
const { groundPatch, sceneBackground } = await load('index.ts');

const scene = {
  time: 1, camera: { x: 10, y: 20, zoom: 2 },
  viewport: { logicalWidth: 100, logicalHeight: 80 },
  ground: [], sprites: [],
};
const ids = (items) => items.map(({ id }) => id);

test('zoom and buffer scaling affect world translation once, independently of the overlay', () => {
  const frame = extractFrame({ ...scene, camera: { x: 1.375, y: -2.25, zoom: 2 } }, 200, 240);
  assert.deepEqual(frame.projection.world, { scaleX: 4, scaleY: 6, offsetX: -5, offsetY: 14 });
  assert.equal(frame.projection.renderScaleX, 2);
  assert.equal(frame.projection.renderScaleY, 3);
  const small = extractFrame({
    ...scene, camera: { x: 2, y: 1 }, viewport: { logicalWidth: 0, logicalHeight: -1 },
  }, 2, 3);
  assert.deepEqual(small.projection.world, { scaleX: 2, scaleY: 3, offsetX: -4, offsetY: -3 });
});

test('inclusive world margin uses patch extents and anchored sprites, never screen coordinates', () => {
  const patch = (id, x, y) => groundPatch({ id, source: {}, width: 10, height: 8, x, y });
  // World bounds [10,60] x [20,60], extended by 160 on each side.
  const ground = [
    patch('left', -160, 0), patch('right', 220, 0), patch('top', 0, -148), patch('bottom', 0, 220),
    patch('west', -160.01, 0), patch('east', 220.01, 0), patch('north', 0, -148.01), patch('south', 0, 220.01),
  ];
  const sprites = Object.freeze([
    patch('b', 225, 0), patch('a', -155, 0), patch('far', 225.01, 0),
    { ...patch('front', 0, 228), sortY: -1 },
    { ...patch('hidden', 0, 0), visible: false },
    { ...patch('custom', 0, -144), anchorY: 0.5, sortY: 1 },
    { ...patch('above', 0, -144.01), anchorY: 0.5 },
  ]);
  const overlay = [patch('z', 500, 500), patch('a', 0, 0), { ...patch('off', 0, 0), visible: false }];
  const frame = extractFrame({ ...scene, ground, sprites, overlay }, 300, 320);
  assert.deepEqual(ids(frame.ground), ['left', 'right', 'top', 'bottom']);
  assert.deepEqual(ids(frame.sprites), ['front', 'a', 'b', 'custom']);
  assert.deepEqual(ids(frame.overlay), ['z', 'a']);
  assert.equal(sprites[0].id, 'b');
  assert.equal(frame.sprites[2], sprites[0]);
});

function rendererHarness() {
  const renderer = WebGpuSceneRenderer({ canvas: {}, width: 200, height: 240 });
  const colors = [];
  const stage = new pixi.Container();
  const app = {
    stage,
    renderer: { render({ clearColor }) { colors.push(clearColor); } },
    destroy() { stage.destroy({ children: true }); },
  };
  renderer.createSceneGraph(pixi, app);
  Object.assign(renderer, { app, pixi, initialized: true });
  return { renderer, colors };
}

test('live Pixi layers share nearest samples, reset pooled values and retire only on teardown', () => {
  const { renderer, colors } = rendererHarness();
  const source = new pixi.TextureSource({ width: 64, height: 32 });
  const patch = groundPatch({ id: 'tile', source, x: 1, y: 2, width: 32, height: 16 });
  const texture = { source, frame: { x: 16, y: 0, width: 16, height: 16 } };
  const actor = { id: 'actor', x: 10, y: 12, texture, mirrorX: true, alpha: 0, tint: 0 };
  const other = { ...actor, id: 'other', x: 20, sortY: 11 };
  const frame = {
    ...scene, sceneId: 'one', ground: [patch], sprites: [actor, other, { id: 'culled', x: 999, y: 0 }],
    overlay: [{ ...actor, id: 'hud' }],
  };
  renderer.render(frame);
  const tile = renderer.groundLayer.children[0];
  const [back, front] = renderer.depthLayer.children;
  const hud = renderer.overlayLayer.children[0];
  assert.equal(renderer.worldRoot.children[0], renderer.groundLayer);
  assert.deepEqual([tile.x, tile.y, tile.width, tile.height, tile.anchor.x, tile.anchor.y], [1, 2, 32, 16, 0, 0]);
  assert.deepEqual([back.x, front.x, front.zIndex], [20, 10, 1]);
  assert.deepEqual([front.scale.x, front.alpha, front.tint], [-1, 0, 0]);
  assert.deepEqual([renderer.overlayLayer.scale.x, renderer.overlayLayer.scale.y], [2, 3]);
  assert.equal(renderer.diagnostics().lastSprites, 2);
  assert.equal(renderer.diagnostics().cachedBaseTextures, 1);
  assert.equal(renderer.diagnostics().cachedFramedTextures, 1);
  assert.equal(front.texture, hud.texture);
  assert.notEqual(front.texture, tile.texture);
  assert.equal(front.texture.source, tile.texture.source);
  assert.equal(source.style.scaleMode, 'nearest');
  const base = tile.texture;
  const view = front.texture;
  const events = [];
  source.on('unload', () => events.push('unload'));
  base.on('destroy', () => events.push('base'));
  view.on('destroy', () => events.push('view'));

  renderer.render({ ...scene, background: 0, sprites: [{ id: 'actor', x: 1, y: 2, texture }] });
  assert.deepEqual([front.scale.x, front.alpha, front.tint], [1, 1, 0xffffff]);
  assert.equal(back.visible, false);
  assert.equal(hud.visible, false);
  assert.equal(tile.visible, false);
  renderer.render({ ...frame, sceneId: 'two', background: sceneBackground('dungeon') });
  assert.deepEqual(colors, [0x05060d, 0, 0x101025]);
  assert.equal(front.destroyed, true);
  assert.equal(renderer.depthLayer.children[1].texture, view);
  assert.deepEqual(events, []);
  renderer.destroy();
  renderer.destroy();
  renderer.render(frame);
  assert.deepEqual(events, ['unload', 'base', 'view']);
  assert.equal(source.destroyed, false);
  assert.equal(colors.length, 3);
});
