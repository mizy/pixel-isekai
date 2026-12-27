// 图层与兼容绘制反例：纹理缓存复用/上限/销毁重建，以及 GPU 覆盖层不重复绘制程序化怪物。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

async function loadPath(path) {
  const result = await runnerImport(resolve(path), { configFile: false });
  return result.module;
}
const { SceneSpriteLayer } = await loadPath('src/graphics/sprites/layer.ts');
const { createActorPainting } = await loadPath('src/scenes/index.ts');
const { createDungeonPainting } = await loadPath('src/scenes/index.ts');
const {drawMonsterSprite}=await loadPath('src/assets/index.ts');
function verifySinglePass(actual,monsters,session){
  const expected=recorder();
  for (const monster of monsters.slice(0,2)) {
    drawMonsterSprite(expected.ctx,session.assets.sprites,monster,{camX:CAM_X,camY:CAM_Y,time:session.time});
  }
  for(const color of ['#22243d','#140f27']){
    assert.ok(expected.colors.has(color),color);
    assert.equal(actual.colors.get(color),expected.colors.get(color),color);
  }
}

function layerHarness() {
  const stats = { from: 0, texturesDestroyed: 0, spritesDestroyed: 0 };
  class FakeRectangle {
    constructor(x, y, width, height) {
      Object.assign(this, { x, y, width, height });
    }
  }
  class FakeTexture {
    constructor(opts = {}) {
      this.source = opts.source;
      this.frame = opts.frame ?? {
        x: 0,
        y: 0,
        width: opts.source?.width ?? 16,
        height: opts.source?.height ?? 16,
      };
      this.destroyed = false;
    }
    destroy() {
      this.destroyed = true;
      stats.texturesDestroyed++;
    }
    static from(source) {
      stats.from++;
      return new FakeTexture({ source });
    }
  }
  class FakeSprite {
    constructor(texture) {
      this.texture = texture;
      this.visible = false;
      this.destroyed = false;
      this.parent = null;
      const self = this;
      this.anchor = {
        set(x, y) {
          self.anchorX = x;
          self.anchorY = y;
        },
      };
      this.position = {
        set(x, y) {
          self.x = x;
          self.y = y;
        },
      };
      this.scale = { x: 1, y: 1 };
      this.zIndex = 0;
    }
    destroy() {
      this.destroyed = true;
      stats.spritesDestroyed++;
    }
  }
  const container = () => ({
    children: [],
    addChild(child) {
      child.parent = this;
      this.children.push(child);
    },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      if (child.parent === this) child.parent = null;
    },
  });
  const sourceOf = (name, width = 16, height = 16) => ({
    name,
    width,
    height,
    style: {},
    unloaded: 0,
    unload() {
      this.unloaded++;
    },
  });
  return {
    pixi: { Texture: FakeTexture, Sprite: FakeSprite, Rectangle: FakeRectangle },
    stats,
    container,
    sourceOf,
  };
}

function item(id, source, over = {}) {
  return {
    id,
    texture: { source },
    x: 10,
    y: 20,
    width: 24,
    height: 32,
    anchorX: 0.5,
    anchorY: 0.5,
    ...over,
  };
}

test('sprite layer reuses textures across frames and scene switches, then rebuilds after dispose', () => {
  const { pixi, stats, container, sourceOf } = layerHarness();
  const depth = container();
  const layer = SceneSpriteLayer(container(), depth, container());
  const src1 = sourceOf('frame-a');
  const src2 = sourceOf('frame-b');
  const sheet = sourceOf('atlas', 96, 96);

  const first = layer.updateWorldSprite(pixi, item('monster:1', src1));
  const src1Texture = first.texture;
  assert.equal(depth.children.length, 1);
  assert.equal(stats.from, 1);
  assert.equal(layer.cachedBaseTextures, 1);
  assert.equal(first.texture.source, src1);

  const again = layer.updateWorldSprite(pixi, item('monster:1', src1));
  assert.equal(again, first);
  assert.equal(depth.children.length, 1);
  assert.equal(stats.from, 1);
  assert.equal(again.texture, src1Texture);

  // Changing the selected monster frame swaps the texture on the same pooled sprite.
  layer.updateWorldSprite(pixi, item('monster:1', src2));
  assert.equal(first.texture.source, src2);
  assert.equal(stats.from, 2);
  assert.equal(layer.cachedBaseTextures, 2);

  // Atlas sub-frames share one base texture and are cached by frame rect.
  const framed = { source: sheet, frame: { x: 0, y: 0, width: 96, height: 96 } };
  const frameTex = layer.resolveTexture(pixi, framed);
  assert.equal(layer.resolveTexture(pixi, framed), frameTex);
  assert.equal(layer.cachedBaseTextures, 3);
  assert.equal(layer.cachedFramedTextures, 1);
  layer.resolveTexture(pixi, { source: sheet, frame: { x: 96, y: 0, width: 96, height: 96 } });
  assert.equal(layer.cachedBaseTextures, 3);
  assert.equal(layer.cachedFramedTextures, 2);
  assert.equal(stats.from, 3);

  // Scene switch clears pooled sprites but keeps the reusable frame textures.
  layer.clear();
  assert.equal(depth.children.length, 0);
  assert.equal(first.destroyed, true);
  assert.equal(layer.cachedBaseTextures, 3);
  const rebuiltSprite = layer.updateWorldSprite(pixi, item('monster:1', src1));
  assert.notEqual(rebuiltSprite, first);
  assert.equal(rebuiltSprite.texture, src1Texture);
  assert.equal(stats.from, 3);

  // Renderer destroy releases GPU textures; the same canvases can be wrapped again.
  layer.disposeTextures();
  assert.equal(layer.cachedBaseTextures, 0);
  assert.equal(layer.cachedFramedTextures, 0);
  assert.equal(src1.unloaded, 1);
  assert.equal(src2.unloaded, 1);
  assert.equal(sheet.unloaded, 1);
  assert.equal(src1Texture.destroyed, true);
  assert.equal(frameTex.destroyed, true);
  layer.updateWorldSprite(pixi, item('monster:1', src1));
  assert.equal(stats.from, 4);
  assert.equal(layer.cachedBaseTextures, 1);
});

test('sprite layer keeps active frames and trims inactive textures above the cap', () => {
  const { pixi, stats, container, sourceOf } = layerHarness();
  const depth = container();
  const layer = SceneSpriteLayer(container(), depth, container());
  const sources = [];
  for (let i = 0; i < 270; i++) {
    const source = sourceOf(`frame-${i}`);
    sources.push(source);
    layer.updateWorldSprite(pixi, item(`monster:${i}`, source));
  }
  assert.equal(layer.cachedBaseTextures, 270);
  assert.equal(depth.children.length, 270);

  layer.hideAll();
  const keep = sources[269];
  layer.updateWorldSprite(pixi, item('monster:269', keep)); // active again
  layer.trim();

  assert.ok(layer.cachedBaseTextures <= 256);
  assert.equal(layer.cachedBaseTextures, 192);
  const evicted = sources.filter((s) => s.unloaded > 0).length;
  assert.equal(evicted, 78);
  assert.equal(keep.unloaded, 0);
  assert.equal(stats.texturesDestroyed, 78);
  assert.equal(keep.style.scaleMode, 'nearest');
  const kept = depth.children.find((c) => c.texture.source === keep);
  assert.ok(kept && kept.visible && !kept.destroyed);
  assert.equal(stats.spritesDestroyed, 269);

  // Ground and overlay pools share the same source-keyed texture cache.
  const layer2 = SceneSpriteLayer(container(), container(), container());
  const terrain = sourceOf('terrain', 64, 64);
  layer2.updateGroundPatch(pixi, {
    id: 'chunk',
    texture: { source: terrain },
    x: -20,
    y: -30,
    width: 64,
    height: 64,
  });
  layer2.updateGroundPatch(pixi, {
    id: 'chunk',
    texture: { source: terrain },
    x: 0,
    y: 0,
    width: 64,
    height: 64,
  });
  assert.equal(layer2.cachedBaseTextures, 1);
  const before = stats.from;
  layer2.updateOverlaySprite(pixi, {
    id: 'hud-frame',
    texture: { source: terrain },
    x: 0,
    y: 0,
    width: 64,
    height: 64,
  });
  assert.equal(stats.from, before);
  assert.equal(layer2.cachedBaseTextures, 1);
});

function recorder() {
  const state = {};
  const colors = new Map();
  const calls = { fillRect: 0, images: [], texts: [], arcs: [] };
  const gradient = { addColorStop() {} };
  const methods = {
    fillRect() {
      calls.fillRect++;
      const color = state.fillStyle;
      colors.set(color, (colors.get(color) ?? 0) + 1);
    },
    drawImage(...args) {
      calls.images.push(args[0]);
    },
    fillText(text, ...rest) { calls.texts.push([text, ...rest]); },
    arc(...args) { calls.arcs.push(args); },
    strokeText() {},
    measureText() {
      return { width: 0 };
    },
    createRadialGradient() {
      return gradient;
    },
    createLinearGradient() {
      return gradient;
    },
  };
  const ctx = new Proxy(
    {},
    {
      get(_, prop) {
        if (prop === 'canvas') return { width: 1440, height: 810 };
        if (prop in methods) return methods[prop];
        if (prop in state) return state[prop];
        return () => undefined;
      },
      set(_, prop, value) {
        state[prop] = value;
        return true;
      },
    },
  );
  return { ctx, colors, calls };
}

const GOBLIN_SHEET = { naturalWidth: 384, naturalHeight: 128, width: 384, height: 128 };
const SLIME_SHEET = { naturalWidth: 384, naturalHeight: 128, width: 384, height: 128 };
const CAM_X = 1000000, CAM_Y = 1000000;
function monster(kind, over = {}) {
  return {
    kind,
    name: kind,
    hp: 5,
    maxHp: 10,
    dmg: 0,
    speed: 1,
    exp: 0,
    aggroR: 0,
    attackCd: 0,
    homeX: CAM_X + 100,
    homeY: CAM_Y + 100,
    dead: false,
    respawnT: 0,
    idleT: 0,
    targetX: CAM_X + 100,
    targetY: CAM_Y + 100,
    x: CAM_X + 100,
    y: CAM_Y + 100,
    dir: 'down',
    moving: false,
    animT: 0,
    attackT: 0,
    castT: 0,
    hurtT: 0,
    flashT: 0,
    phase: 0.25,
    stunT: 0,
    bossTelegraph: 0,
    role: 'tide',
    elite: false,
    ...over,
  };
}

test('actor overlay pass skips procedural monsters while the Canvas fallback draws each once', () => {
  const monsters = [
    monster('eraser', { x: CAM_X + 100, y: CAM_Y + 100, hp: 5, maxHp: 10 }),
    monster('goblin_king', { x: CAM_X + 150, y: CAM_Y + 120, hp: 400, maxHp: 400, dir: 'left' }),
  ];
  let heroDrawn = 0;
  const session = {
    viewW: 480,
    viewH: 270,
    npcs: [],
    monsters,
    player: { x: CAM_X + 60, y: CAM_Y + 80, barrierT: 0, starlightT: 0, starlightCharges: 0 },
    hours: 12,
    world: { scenery: () => [] },
    renderStrongholdAnchors: () => {},
    assets: { sprites: { slime: SLIME_SHEET, goblin: GOBLIN_SHEET } },
    time: 1.2,
    renderNpcDecor: () => {},
    nightFactor: () => 0,
    poiFound: {},
    drawHeroSprite: () => {
      heroDrawn++;
    },
  };
  const painting = createActorPainting(session);

  // WebGPU active: transparent overlay draws warnings/HP bars only, never the sprite again.
  const overlayPass = recorder();
  painting.renderDepthEntities(overlayPass.ctx, CAM_X, CAM_Y, true);
  assert.equal(overlayPass.calls.images.filter((s) => s === GOBLIN_SHEET).length, 0);
  assert.equal(overlayPass.colors.has('#22243d'), false); // eraser outline
  assert.equal(overlayPass.colors.has('#d9dcf0'), false); // eraser body
  assert.equal(overlayPass.colors.has('#140f27'), false); // king cape
  assert.equal(overlayPass.colors.get('#4a1f26'), 1); // HP bar track retained
  assert.equal(overlayPass.colors.get('#ff6b6b'), 1); // HP bar fill retained
  assert.equal(heroDrawn, 0);

  // Canvas compatibility path: sprites are drawn exactly once here.
  const canvasPass = recorder();
  painting.renderDepthEntities(canvasPass.ctx, CAM_X, CAM_Y, false);
  assert.equal(canvasPass.calls.images.filter((s) => s === GOBLIN_SHEET).length, 1);
  verifySinglePass(canvasPass,monsters,session);
  assert.equal(canvasPass.colors.get('#4a1f26'), 1);
  assert.equal(canvasPass.colors.get('#ff6b6b'), 1);
  assert.equal(heroDrawn, 1);
});

test('elite warning is painted once on both Canvas and GPU overlays at the exact hit radius', () => {
  const elite = monster('goblin', { name: '山贼头目', role: 'normal', elite: true, eliteWindup: 0.45, x: CAM_X + 220, y: CAM_Y + 120 });
  const normal = monster('goblin', { role: 'normal', elite: false, eliteWindup: 0.45, x: CAM_X + 80, y: CAM_Y + 80 });
  const dead = monster('goblin', { role: 'normal', elite: true, dead: true, eliteWindup: 0.45 });
  const session = {
    viewW: 480, viewH: 270, npcs: [], monsters: [elite, normal, dead],
    player: { x: CAM_X + 60, y: CAM_Y + 70, barrierT: 0, starlightT: 0, starlightCharges: 0 },
    hours: 12, world: { scenery: () => [] }, renderStrongholdAnchors() {}, lockTarget: elite,
    monsterCenterY: m => m.y - 12, assets: { sprites: { slime: SLIME_SHEET, goblin: GOBLIN_SHEET } }, time: 1.2,
    renderNpcDecor() {}, nightFactor: () => 0, poiFound: {}, drawHeroSprite() {},
  };
  const painter = createActorPainting(session);
  for (const overlay of [true, false]) {
    const record = recorder();
    painter.renderDepthEntities(record.ctx, CAM_X, CAM_Y, overlay);
    painter.renderLockOn(record.ctx, CAM_X, CAM_Y);
    assert.equal(record.calls.texts.filter(([s]) => s === '蓄力重击 · 闪避').length, 1);
    assert.equal(record.calls.texts.filter(([s]) => s === '山贼头目').length, 1);
    assert.deepEqual(record.calls.arcs.filter(([x,y,r]) => x===220 && y===120 && r===26), [[220,120,26,0,Math.PI*2]]);
  }
  elite.eliteWindup = 0;
  const after = recorder();
  painter.renderDepthEntities(after.ctx, CAM_X, CAM_Y, true);
  assert.equal(after.calls.texts.some(([s]) => s === '蓄力重击 · 闪避'), false);
});

test('dungeon overlay pass skips procedural monsters while the Canvas fallback draws each once', () => {
  const monsters = [
    monster('eraser', { x: CAM_X + 100, y: CAM_Y + 100, hp: 5, maxHp: 10 }),
    monster('goblin_king', { x: CAM_X + 150, y: CAM_Y + 120, hp: 400, maxHp: 400, dir: 'right' }),
  ];
  const staticCanvas = { vault: true };
  let heroDrawn = 0;
  const session = {
    items: Object.freeze({ potion: 1, coin: 0, gel: 0, ear: 0, herb: 0 }),
    dungeon: {
      data: { width: 320, height: 320, staticCanvas, lamps: [], roomAt: () => 'room' },
      monsters,
      boss: null,
    },
    worldTransform: () => {},
    viewX: CAM_X,
    viewY: CAM_Y,
    portrait: false,
    viewW: 480,
    viewH: 270,
    time: 1.2,
    player: {
      x: CAM_X + 60,
      y: CAM_Y + 80,
      barrierT: 0,
      hp: 20,
      maxHp: 20,
      mp: 5,
      maxMp: 10,
      exp: 0,
      expNext: 10,
      level: 1,
      skillCd: {},
      attackT: 0,
      comboT: 0,
      attackStage: 0,
      comboNext: 0,
    },
    assets: {
      portraitsHd: {},
      panel: { img: 'panel' },
      icons: { img: 'icons' },
      sprites: { slime: SLIME_SHEET, goblin: GOBLIN_SHEET },
    },
    drawHeroSprite: () => {
      heroDrawn++;
    },
    heroPortrait: () => 0,
    renderSlash: () => {},
    renderLockOn: () => {},
    renderPickups: () => {},
    renderProjectiles: () => {},
    renderParticles: () => {},
    renderFloaters: () => {},
    panelTransform: () => {},
    glitchT: 0,
    mode: 'play',
    dungeonExitPrompt: () => null,
    input: { touchMode: false },
    hintBarT: 0,
    skillSlots: [],
    skillCooldown: () => 0,
    activeSkillUnlocked: () => false,
    weaponDef: () => null,
    hudTransform: () => {},
    screenH: 270,
    hudTop: 0,
    toasts: [],
    dialogue: null,
    buildInventory: () => ({}),
    renderPause: () => {},
    deathT: 0,
    fadeIn: 0,
  };
  const painting = createDungeonPainting(session);

  const overlayPass = recorder();
  painting.renderDungeon(overlayPass.ctx, true);
  assert.equal(overlayPass.calls.images.includes(staticCanvas), false); // WebGPU owns the ground patch
  assert.equal(overlayPass.calls.images.filter((s) => s === GOBLIN_SHEET).length, 0);
  assert.equal(overlayPass.colors.has('#22243d'), false);
  assert.equal(overlayPass.colors.has('#d9dcf0'), false);
  assert.equal(overlayPass.colors.has('#140f27'), false);
  assert.equal(overlayPass.colors.get('#4a1f26'), 1);
  assert.equal(overlayPass.colors.get('#ff6b6b'), 1);
  assert.equal(heroDrawn, 0);

  const canvasPass = recorder();
  painting.renderDungeon(canvasPass.ctx, false);
  assert.equal(canvasPass.calls.images.filter((s) => s === staticCanvas).length, 1);
  assert.equal(canvasPass.calls.images.filter((s) => s === GOBLIN_SHEET).length, 1);
  verifySinglePass(canvasPass,monsters,session);
  assert.equal(canvasPass.colors.get('#4a1f26'), 1);
  assert.equal(canvasPass.colors.get('#ff6b6b'), 1);
  assert.equal(heroDrawn, 1);
});
