// 图层与兼容绘制反例：纹理缓存复用/上限/销毁重建，以及 GPU 覆盖层不重复绘制程序化怪物。
import { layerHarness, item } from './visual-layer-fixture.mjs';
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

test('world stretch applies around the sprite anchor without accumulating or leaking through reuse', () => {
  const { pixi, container, sourceOf } = layerHarness();
  const layer = SceneSpriteLayer(container(), container(), container());
  const base = { ...item('wolf:1', sourceOf('wolf')), width:24, height:32, anchorX:.5, anchorY:84/96 };
  const pose = {...base, stretch:{width:1.125, height:.875}};
  for (const frame of [pose,pose,base]) {
    const sprite = layer.updateWorldSprite(pixi, frame);
    assert.deepEqual([sprite.width, sprite.height], frame === base ? [24, 32] : [27, 28]);
    assert.deepEqual([sprite.x, sprite.y, sprite.anchorX, sprite.anchorY], [10, 20, .5, 84 / 96]);
  }
  layer.clear();
  layer.disposeTextures();
});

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
    role: 'normal',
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
    weaponDef:()=>null,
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

test('elite windups follow locked feet on Canvas and GPU without reticles, progress arcs or instructions', () => {
  const sheets=[];
  const doc={ createElement() {
    const sheet={getContext:()=>({
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData:img=>{sheet.pixels=img.data;},
    })};
    sheets.push(sheet);
    return sheet;
  }};
  function capture(record) {
    const marks=[],stack=[];
    let offset=null;
    const c=record.ctx;
    const view=new Proxy(c,{get(ctx,key){
      if(key==='canvas')return {ownerDocument:doc};
      if(key==='save')return ()=>stack.push(offset);
      if(key==='restore')return ()=>{offset=stack.pop();};
      if(key==='translate')return (x,y)=>{offset=[x,y];};
      if(key==='drawImage')return (img,...args)=>{
        if(sheets.includes(img))marks.push({center:stack.at(-1),at:offset,bounds:args.slice(-4)});
        ctx.drawImage(img,...args);
      };
      return ctx[key];
    }});
    return {view,marks};
  }
  const elite = monster('goblin', { name: '山贼头目', targetX:CAM_X+231,targetY:CAM_Y+125,role: 'normal', elite: true, eliteWindup: 0.45, x: CAM_X + 220, y: CAM_Y + 120 });
  const normal = monster('goblin', { role: 'normal', elite: false, eliteWindup: 0.45, x: CAM_X + 80, y: CAM_Y + 80 });
  const dead = monster('goblin', { role: 'normal', elite: true, dead: true, eliteWindup: 0.45 });
  const session = {
    weaponDef:()=>null,
    viewW: 480, viewH: 270, npcs: [], monsters: [elite, normal, dead, {...elite,x:CAM_X+190,name:'常规精英'}],
    player: { x: CAM_X + 60, y: CAM_Y + 70, barrierT: 0, starlightT: 0, starlightCharges: 0 },
    hours: 12, world: { scenery: () => [] }, renderStrongholdAnchors() {}, lockTarget: elite,
    monsterCenterY: m => m.y - 12, assets: { sprites: { slime: SLIME_SHEET, goblin: GOBLIN_SHEET } }, time: 1.2,
    renderNpcDecor() {}, nightFactor: () => 0, poiFound: {}, drawHeroSprite() {},
  };
  const painter = createActorPainting(session);
  for (const overlay of [true, false]) {
    const record = recorder();
    const {view,marks}=capture(record);
    painter.renderDepthEntities(view, CAM_X, CAM_Y, overlay);
    assert.equal(sheets.length,1);
    assert.ok(sheets[0].pixels.some((v,i)=>i%4===3&&v>0));
    const centers=[...new Set(marks.map(m=>m.center))];
    assert.deepEqual(centers,[[231,125],[190,120]]);
    for(const center of centers){
      const r=center[0]===231?17:26;
      const group=marks.filter(m=>m.center===center);
      assert.ok(group.length>10);
      for(const {at:[x,y],bounds:[,,w,h]} of group)assert.ok(Math.hypot(x,y)+Math.hypot(w,h)/2<=r+1e-7);
    }
    assert.equal(record.calls.arcs.some(([x,y])=>y>=120&&[190,220,231].includes(x)),false);
    assert.equal(record.calls.texts.some(([s])=>s==='蓄力重击 · 闪避'||s==='落刀 · 离开'),false);
    const lines=[];
    record.ctx.stroke=()=>lines.push(1);
    painter.renderLockOn(record.ctx, CAM_X, CAM_Y);
    assert.deepEqual(lines,[]);
    assert.equal(record.calls.texts.filter(([s]) => s === '山贼头目').length, 1);
  }
  elite.eliteWindup = 0;
  session.monsters[3].eliteWindup=0;
  const after = recorder();
  const stopped=capture(after);
  painter.renderDepthEntities(stopped.view, CAM_X, CAM_Y, true);
  assert.equal(stopped.marks.length,0);
  assert.equal(after.calls.texts.some(([s]) => s === '蓄力重击 · 闪避'||s==='落刀 · 离开'), false);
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
