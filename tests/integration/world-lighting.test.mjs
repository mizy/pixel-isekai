import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import * as pixi from 'pixi.js';
import { runnerImport } from 'vite';
import { scenes, queryOf, snapshotOf, playerAt, FAKE_ASSETS } from './visual-fixtures.mjs';

const load = async (path) => (await runnerImport(resolve(path), { configFile: false })).module;
const { WebGpuSceneRenderer } = await load('src/graphics/webgpu/renderer.ts');
const { createBattlePainting, paintGpuOverlay } = await load('src/scenes/index.ts');
const lamp = { kind: 'lamp', x: 100, y: 80, r: 50, color: [255, 200, 120], intensity: 1 };
const shot = { id: 'shot', type: 'fireball', x: 50, y: 30, rotation: 0 };
const frame = {
  time: 1, camera: { x: 10, y: 5 }, viewport: { logicalWidth: 240, logicalHeight: 135 },
  ground: [], sprites: [],
};

function scene(projectiles, night = 1, lowDetail = false, sceneId = 'world') {
  const query = queryOf({ ...snapshotOf([]), time: 1, projectiles, sceneId }, {
    dungeon: { data: { staticCanvas: {}, width: 500, height: 300 } },
  });
  query.world.lamps = [lamp];
  return scenes.buildWorldSceneInput({ ...query, nightFactor: () => night, lowDetail }, FAKE_ASSETS);
}

test('scene snapshots follow the fireball, retain the sprite and ignore orbs, low detail and daylight lamps', () => {
  const input = scene([shot, { ...shot, type: 'orb', id: 'orb' }]);
  assert.equal(input.sprites.filter(s => s.id === 'shot').length, 1);
  const [fire, light] = input.lighting.lights;
  assert.equal(input.lighting.lights.length, 2);
  assert.deepEqual(fire, { x: 50, y: 30, radius: 21, strength: 0.62, color: 0xff8d28, emission: true });
  assert.equal(light.y, 58);
  assert.equal(light.color, 0xffc878);
  assert.equal(light.strength, 0.45 * (0.92 + 0.08 * Math.sin(8)));
  assert.equal(scene([{ ...shot, x: 122 }]).lighting.lights[0].x, 122);
  assert.equal(scene([shot], 1, true).lighting, undefined);
  assert.equal(input.refraction, true);
  assert.equal(scene([shot], 1, true).refraction, false);
  assert.equal(scene([shot], 1, true, 'dungeon').refraction, false);
  assert.equal(scene([], 0).lighting, undefined);
  assert.equal(scene([], 0.02).lighting, undefined);
  assert.deepEqual(scene([shot], 1, false, 'dungeon').lighting, { night: 0, lights: [fire] });
});

test('enemy tint survives snapshotting, finale raises lanterns and the torch floor independently', () => {
  const snapshot = scenes.createSceneSnapshot({
    sceneId: 'world', time: 0, tick: 1, camera: frame.camera,
    viewport: { width: 240, height: 135 }, player: playerAt(),
    monsters: [], npcs: [], projectiles: [{ x: 60, y: 40, owner: 'enemy', kind: 'fireball', vx: 1, vy: 0 }],
    projectileId: () => 42,
  });
  const query = queryOf(snapshot);
  query.world.lamps = [
    { ...lamp, x: 0 },
    { ...lamp, x: 0, kind: 'torch', lightHeight: 8 },
  ];
  query.lowDetail = false;
  query.flags = { firstPageFinalized: true };
  query.nightFactor = () => 0.25;
  const [fire, lantern, torch] = scenes.buildWorldSceneInput(query, FAKE_ASSETS).lighting.lights;
  assert.equal(fire.color, 0xad69ff);
  assert.equal(lantern.strength, (0.25 + 0.12) * 0.92 * 0.45);
  assert.equal(torch.strength, (0.42 + 0.12) * 0.92 * 0.45);
  assert.equal(torch.y, 72);
});

function harness(alpha = 0.42) {
  const textures = [], log = [], positions = [], filters = [], meshes = [];
  const stage = new pixi.Container();
  const renderer = WebGpuSceneRenderer({ canvas: {}, width: 480, height: 270 });
  const app = {
    stage,
    renderer: {
      resize() {},
      render({ container, target }) {
        if (!target) {
          assert.equal(container, stage);
          log.push('direct');
        } else if (container === renderer.worldRoot) {
          assert.equal(container.parent, null);
          log.push('world');
        } else {
          const mesh = container.children[0];
          meshes.push(mesh);
          const { shader, geometry } = mesh;
          log.push(shader.gpuProgram.name);
          if (geometry.attributes.aLight) {
            assert.equal(mesh.blendMode, 'add');
            assert.ok(geometry.getBuffer('aLight').descriptor.usage & pixi.BufferUsage.COPY_DST);
            positions.push([...geometry.positions.slice(0, geometry.indexCount / 6 * 8)]);
          } else {
            assert.notEqual(shader.resources.field, target.source);
            assert.equal(shader.resources.linearSampler.scaleMode, 'linear');
          }
        }
      },
    },
    render() {
      assert.equal(stage.children.at(-1), renderer.overlayLayer);
      assert.equal(renderer.overlayLayer.filters?.length ?? 0, 0);
      for (const filter of renderer.postSprite.filters) {
        log.push(filter.gpuProgram.name);
        filters.push(filter);
        if (filter.resources.ambient) {
          assert.equal(filter.resources.ambient.uniforms.shade[3], Math.fround(alpha));
        }
      }
      if (app.fail) throw Error('present failed');
    },
    destroy() { stage.destroy({ children: true }); },
  };
  const api = { ...pixi, RenderTexture: { create(options) {
    const t = pixi.RenderTexture.create(options);
    textures.push(t);
    return t;
  } } };
  renderer.createSceneGraph(api, app);
  Object.assign(renderer, { app, pixi: api, initialized: true });
  return { renderer, app, textures, log, positions, filters, meshes };
}

const lit = { ...frame, lighting: scene([shot]).lighting };
test('only visible consumers allocate targets, with light before waves and bloom after waves', () => {
  const { renderer, log, textures, positions, meshes, filters } = harness();
  renderer.render(frame);
  renderer.render({ ...frame, lighting: scene([{ ...shot, x: -100 }], 0).lighting });
  assert.deepEqual(log.splice(0), ['direct', 'direct']);
  assert.equal(textures.length, 0);
  renderer.render({ ...frame, lighting: scene([]).lighting });
  assert.deepEqual(log.splice(0), ['world', 'pixel-world-light-map', 'pixel-world-light-composite']);
  assert.deepEqual(textures.map(t => [t.width, t.height]), [[480, 270], [240, 135]]);
  const stale = renderer.drawFireflies;
  renderer.triggerShockwave({ x: 90, y: 60 });
  renderer.render(lit);
  assert.equal(stale.hasLighting(1), false);
  assert.equal(renderer.drawFireflies.hasLighting(1), true);
  assert.equal(renderer.drawFireflies.hasLighting(2), false);
  assert.deepEqual(log.splice(0), [
    'world', 'pixel-world-light-map', 'pixel-emission-downsample',
    'pixel-bloom-horizontal', 'pixel-bloom-vertical', 'pixel-world-light-composite',
    'pixel-shockwave-filter', 'pixel-bloom-composite',
  ]);
  assert.equal(positions[1].length, 16);
  assert.equal(positions[1][0], Math.fround(2 * (50 - 10 - 21) / 240 - 1));
  assert.equal(positions[1][1], Math.fround(1 - 2 * (30 - 5 + 21) / 135));
  assert.deepEqual(textures.slice(2).map(t => [t.width, t.height]), [[120, 68], [120, 68]]);
  assert.equal(renderer.postSprite.filters.length, 1);
  assert.equal(renderer.postSprite.texture, pixi.Texture.EMPTY);
  for (const resource of [...meshes.map(m => m.shader), ...filters]) {
    if (resource.resources.field) assert.equal(resource.resources.field, pixi.Texture.EMPTY.source);
  }
  renderer.render(lit);
  assert.equal(textures.length, 4);
  const old = renderer.drawFireflies;
  const sources = textures.map(t => t.source);
  renderer.resize(961, 541);
  assert.equal(old.hasLighting(1), false);
  assert.ok(textures.every(t => t.destroyed));
  assert.ok(sources.every(s => !s.destroyed));
  renderer.render(lit);
  assert.equal(textures.at(-1).width, 241);
  renderer.destroy();
  assert.ok(textures.every(t => t.destroyed));
});

test('failed submission and device loss release bindings and invalidate lighting ownership', async () => {
  const { renderer, textures, app, filters } = harness();
  app.fail = true;
  assert.throws(() => renderer.render(lit), /present failed/);
  assert.equal(renderer.drawFireflies, undefined);
  assert.equal(renderer.postSprite.texture, pixi.Texture.EMPTY);
  assert.ok(filters.every(f => f.resources.field === pixi.Texture.EMPTY.source));
  app.fail = false;
  renderer.render(lit);
  assert.equal(textures.length, 4);
  const draw = renderer.drawFireflies;
  await renderer.watchDeviceLoss(Promise.resolve({ reason: 'lost' }));
  assert.equal(draw.hasLighting(1), false);
  assert.ok(textures.every(t => t.destroyed));
  renderer.destroy();
});

function canvasProbe() {
  const stack = [], rects = [], radii = [], transforms = [];
  const ctx = {
    canvas: { width: 480, height: 270 },
    getTransform() { return { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 }; },
    globalCompositeOperation: 'source-over', globalAlpha: 1,
    save() { stack.push([this.globalAlpha, this.globalCompositeOperation, this.fillStyle]); },
    restore() { [this.globalAlpha, this.globalCompositeOperation, this.fillStyle] = stack.pop(); },
    translate(x, y) { transforms.push([x, y]); },
    rotate(angle) { transforms.push(angle); },
    createRadialGradient(...args) {
      radii.push(args[5]);
      return { addColorStop() {} };
    },
    fillRect(x, y, w, h) {
      const fill = typeof this.fillStyle === 'string' ? this.fillStyle : 'gradient';
      rects.push([x, y, w, h, fill, this.globalAlpha, this.globalCompositeOperation]);
    },
  };
  return { ctx, rects, radii, transforms, stack };
}

test('GPU owns only submitted halos and night shade, Canvas retains trails, orbs and player light', () => {
  const { renderer } = harness();
  const session = {
    time: 1, hours: 12, nightFactor: () => 1, viewW: 240, viewH: 135,
    assets: {}, flags: {}, lowDetail: false, anchorLights() {},
    world: { lamps: [lamp], portal: { x: -500, y: -500 } }, player: { x: 50, y: 50 },
    projectiles: [
      { x: 50, y: 30, vx: 1, vy: 0, owner: 'enemy', kind: 'fireball' },
      { x: 60, y: 25, vx: 0, vy: 1, owner: 'player', kind: 'orb' },
    ],
  };
  const painting = createBattlePainting(session);
  const paint = (ctx) => {
    painting.renderProjectiles(ctx, 10, 5, true);
    painting.renderNight(ctx, 10, 5);
  };
  const canvas = canvasProbe();
  paint(canvas.ctx);
  assert.ok(canvas.radii.includes(50));
  assert.equal(canvas.radii.filter(r => r === 21).length, 2);
  assert.ok(canvas.rects.some(row => row[4] === 'rgba(12,19,65,0.42)'));
  renderer.render({ ...frame, lighting: scene([{ ...shot, enemy: true }]).lighting });
  const command = renderer.drawFireflies;
  const gpu = canvasProbe();
  paintGpuOverlay(gpu.ctx, paint, command);
  assert.deepEqual(gpu.stack, []);
  assert.deepEqual(gpu.radii, [21, 28]);
  assert.deepEqual(gpu.transforms, canvas.transforms);
  const remaining = canvas.rects.slice(1).filter(row =>
    row[4] !== 'rgba(12,19,65,0.42)' && !(row[4] === 'gradient' && row[2] === 100));
  assert.equal(gpu.rects.length, remaining.length);
  gpu.rects.forEach((row, i) => row.forEach((value, j) => {
    if (typeof value === 'number') assert.ok(Math.abs(value - remaining[i][j]) < 1e-10);
    else assert.equal(value, remaining[i][j]);
  }));
  gpu.radii.length = 0;
  paint(gpu.ctx);
  assert.deepEqual(gpu.radii, canvas.radii);
  renderer.render(frame);
  const stale = canvasProbe();
  paintGpuOverlay(stale.ctx, paint, command);
  assert.deepEqual(stale.rects, canvas.rects);
  renderer.destroy();
});

test('ice flight retains its own sprite and tint, wall masks are frozen per frame and follow the active grid', () => {
  const icebolt = { fake: 'ice' };
  const ice = { ...shot, element: 'ice' };
  const input = queryOf({ ...snapshotOf([]), projectiles: [ice] });
  input.lowDetail = false;
  let wall = true;
  input.lightBlocked = x => wall && x >= 64;
  const build = scenes.createWorldSceneBuilder(input, { ...FAKE_ASSETS, icebolt });
  const first = build();
  const light = first.lighting.lights[0];
  assert.equal(first.sprites.find(s => s.id === ice.id).texture.source, icebolt);
  assert.equal(light.color, 0x62cfff);
  assert.ok(Object.isFrozen(light.occlusion.mask));
  const old = JSON.stringify(first.lighting);
  wall = false;
  assert.equal(build().lighting.lights[0].occlusion, undefined);
  assert.equal(JSON.stringify(first.lighting), old);
});

test('active sparks load both attachments before bloom even after the last light has expired', () => {
  const { renderer, app, log } = harness(0);
  app.renderer.texture = { getGpuSource(source) { return [source.width, source.height]; } };
  let targets;
  renderer.impacts = {
    active: () => true,
    render(_, attachments) { targets = attachments; log.push('sparks'); },
    drawFireflies() { return false; }, dispose() {},
  };
  renderer.render({ ...frame, refraction: true });
  assert.deepEqual(targets, [[480, 270], [240, 135]]);
  assert.deepEqual(log.splice(0), [
    'world', 'pixel-world-light-map', 'sparks', 'pixel-emission-downsample',
    'pixel-bloom-horizontal', 'pixel-bloom-vertical', 'pixel-world-light-composite',
    'pixel-bloom-composite',
  ]);
  renderer.render({ ...frame, refraction: false });
  assert.equal(targets, undefined);
  assert.deepEqual(log, ['direct', 'sparks']);
  renderer.destroy();
});
