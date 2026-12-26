// 环境灯光与萤火虫：日夜、视口剔除、低画质与 renderNight 顺序的真实正反例。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const load = async (path) => (await runnerImport(resolve(path), { configFile: false })).module;
const effects = await load('src/effects/index.ts');
const data = await load('src/data/index.ts');
const { createBattlePainting } = await load('src/application/sessions/battlePainting.ts');
const { paintNightAmbient, paintNightGlow, paintNightFireflies } = effects;

const FX = data.PLACES.fountain.tx * data.TILE + data.TILE / 2;
const FY = data.PLACES.fountain.tz * data.TILE + data.TILE / 2;

function harness() {
  const stack = [];
  const ops = [];
  const gradients = [];
  const gradient = (kind, args) => {
    const stops = [];
    const g = {
      kind,
      x0: args[0],
      y0: args[1],
      r0: args[2],
      x1: args[3] ?? args[0],
      y1: args[4] ?? args[1],
      r1: args[5] ?? args[2],
      stops,
      addColorStop(offset, color) {
        stops.push([offset, color]);
      },
    };
    gradients.push(g);
    ops.push({ op: 'gradient', gradient: g, composite: ctx.globalCompositeOperation });
    return g;
  };
  const ctx = {
    globalAlpha: 0.4,
    globalCompositeOperation: 'source-over',
    fillStyle: 'old',
    save() {
      stack.push([this.globalAlpha, this.globalCompositeOperation, this.fillStyle]);
    },
    restore() {
      [this.globalAlpha, this.globalCompositeOperation, this.fillStyle] = stack.pop();
    },
    translate(x, y) {
      ops.push({ op: 'translate', x, y });
    },
    scale(x, y) {
      ops.push({ op: 'scale', x, y });
    },
    transform(a, b, c, d, e, f) {
      ops.push({ op: 'transform', a, b, c, d, e, f });
    },
    createLinearGradient(x0, y0, x1, y1) {
      return gradient('linear', [x0, y0, undefined, x1, y1]);
    },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      return gradient('radial', [x0, y0, r0, x1, y1, r1]);
    },
    fillRect(x, y, w, h) {
      ops.push({
        op: 'rect',
        x,
        y,
        w,
        h,
        fill: this.fillStyle,
        composite: this.globalCompositeOperation,
        alpha: this.globalAlpha,
      });
    },
    beginPath() {},
    lineTo() {},
    closePath() {},
    fill() {
      ops.push({ op: 'fill', fill: this.fillStyle, composite: this.globalCompositeOperation });
    },
    strokeText(str, x, y) {
      ops.push({ op: 'strokeText', str, x, y, composite: this.globalCompositeOperation });
    },
    fillText(str, x, y) {
      ops.push({ op: 'fillText', str, x, y, composite: this.globalCompositeOperation });
    },
  };
  return {
    ctx,
    ops,
    gradients,
    stack,
    clean(fill = 'old') {
      assert.equal(stack.length, 0);
      assert.deepEqual(
        [ctx.globalAlpha, ctx.globalCompositeOperation, ctx.fillStyle],
        [0.4, 'source-over', fill],
      );
    },
  };
}

function view(over = {}) {
  return {
    time: 0,
    hours: 12,
    night: 0,
    camX: 0,
    camY: 0,
    viewW: 480,
    viewH: 270,
    lowDetail: false,
    decor: false,
    firstPageFinalized: false,
    player: { x: 100, y: 120 },
    portal: { x: -999, y: -999 },
    lamps: [],
    ...over,
  };
}

function ambient(over = {}) {
  const h = harness();
  paintNightAmbient(h.ctx, view(over));
  h.clean();
  return h;
}

function glow(over = {}) {
  const h = harness();
  paintNightGlow(h.ctx, view(over));
  h.clean();
  return h;
}

function fireflies(over = {}) {
  const h = harness();
  paintNightFireflies(h.ctx, view(over));
  h.clean();
  return h;
}

const rects = (h) => h.ops.filter((o) => o.op === 'rect');
const fullScreen = (h) => rects(h).filter((o) => o.x === 0 && o.y === 0 && o.w === 480 && o.h === 270);
const radial = (h, r) => h.gradients.filter((g) => g.kind === 'radial' && g.r1 === r);

test('daylight adds no warm or dark full-screen pass, night adds only the dark pass', () => {
  const day = ambient({ hours: 12, night: 0 });
  assert.equal(fullScreen(day).length, 0);
  assert.equal(day.ops.some((o) => o.op === 'gradient'), false);

  const night = ambient({ hours: 12, night: 0.5 });
  const pass = fullScreen(night);
  assert.equal(pass.length, 1);
  assert.equal(pass[0].fill, 'rgba(12,19,65,0.21)');
  assert.equal(pass[0].composite, 'source-over');
  assert.equal(night.gradients.length, 0);
});

test('dusk and dawn warmth gradients keep exact stop coordinates and alphas', () => {
  const dusk = ambient({ hours: 18.5, night: 0.6 });
  const g = dusk.gradients[0];
  assert.deepEqual([g.kind, g.x0, g.y0, g.x1, g.y1], ['linear', 0, 0, 480, 270]);
  assert.deepEqual(g.stops, [
    [0, `rgba(255,198,112,${0.06})`],
    [1, `rgba(255,112,73,${0.22})`],
  ]);
  const pass = fullScreen(dusk);
  assert.equal(pass.length, 2);
  assert.equal(pass[0].fill, g);
  assert.equal(pass[1].fill, `rgba(12,19,65,${0.6 * 0.42})`);

  const dawn = ambient({ hours: 6.5, night: 0.25 });
  const d = dawn.gradients[0];
  assert.deepEqual(d.stops, [
    [0, `rgba(255,198,112,${0.19})`],
    [1, `rgba(255,112,73,${0.06})`],
  ]);
  assert.equal(fullScreen(dawn).length, 2);
  assert.equal(fullScreen(dawn)[1].fill, `rgba(12,19,65,${0.25 * 0.42})`);

  // 正午不在晨昏窗口内，即使有夜色也不应绘制暖色层。
  const noon = ambient({ hours: 12, night: 1 });
  assert.equal(noon.gradients.length, 0);
  assert.equal(fullScreen(noon).length, 1);
});

test('fountain ambient light requires decor and respects strict viewport bounds', () => {
  const shown = ambient({ decor: true, camX: FX - 10, camY: FY - 10 });
  assert.ok(shown.ops.some((o) => o.op === 'translate' && o.x === 10 && o.y === 10));
  const hidden = ambient({ decor: false, camX: FX - 10, camY: FY - 10 });
  assert.equal(hidden.ops.some((o) => o.op === 'translate'), false);

  const at = (fx, fy) => ambient({ decor: true, camX: FX - fx, camY: FY - fy });
  assert.equal(at(-320, 20).ops.some((o) => o.op === 'translate'), false);
  assert.ok(at(-319, 20).ops.some((o) => o.op === 'translate' && o.x === -319));
  assert.equal(at(480 + 220, 20).ops.some((o) => o.op === 'translate'), false);
  assert.ok(at(480 + 219, 20).ops.some((o) => o.op === 'translate'));
  assert.equal(at(20, -290).ops.some((o) => o.op === 'translate'), false);
  assert.ok(at(20, -289).ops.some((o) => o.op === 'translate'));
  assert.equal(at(20, 270 + 230).ops.some((o) => o.op === 'translate'), false);
  assert.ok(at(20, 270 + 229).ops.some((o) => o.op === 'translate'));
});

test('low detail keeps the core fountain blooms but drops rays, sparks and petals', () => {
  const base = { decor: true, camX: FX, camY: FY, time: 1, hours: 12, night: 0 };
  const high = ambient(base);
  const low = ambient({ ...base, lowDetail: true });
  assert.equal(high.ops.some((o) => o.op === 'transform'), true);
  assert.equal(low.ops.some((o) => o.op === 'transform'), false);
  assert.equal(high.gradients.filter((g) => g.kind === 'linear').length, 6);
  assert.equal(low.gradients.filter((g) => g.kind === 'linear').length, 0);
  assert.equal(rects(high).length, 74);
  assert.equal(rects(low).length, 14);
  assert.equal(radial(high, 22).length, 1);
  assert.equal(radial(low, 22).length, 1);
  assert.equal(radial(low, 42).length, 1);
});

const LAMP = { x: 100, y: 100, r: 50, color: [255, 200, 120], intensity: 1, kind: 'lamp' };
const pulseAt = (time, x) => 0.92 + 0.08 * Math.sin(time * 3 + x * 0.05);

test('lamps fade out at night 0 unless magic, torch or finale omen raises them', () => {
  const dark = glow({ night: 0, lamps: [LAMP] });
  assert.equal(dark.gradients.length, 0);

  const torch = glow({ night: 0, lamps: [{ ...LAMP, kind: 'torch' }] });
  const tg = radial(torch, 50);
  assert.equal(tg.length, 1);
  assert.deepEqual(
    [tg[0].x0, tg[0].y0, tg[0].r0, tg[0].x1, tg[0].y1, tg[0].r1],
    [100, 100, 1, 100, 100, 50],
  );
  const strength = 0.42 * pulseAt(0, 100);
  assert.deepEqual(tg[0].stops, [
    [0, `rgba(255,200,120,${(0.45 * strength).toFixed(3)})`],
    [0.5, `rgba(255,200,120,${(0.16 * strength).toFixed(3)})`],
    [1, 'rgba(255,200,120,0)'],
  ]);

  const magic = glow({ night: 0, lamps: [{ ...LAMP, kind: 'magic', lightHeight: 40 }] });
  assert.deepEqual([radial(magic, 50)[0].x1, radial(magic, 50)[0].y1], [100, 60]);

  const omen = glow({ night: 0, firstPageFinalized: true, lamps: [LAMP] });
  const og = radial(omen, 50);
  assert.equal(og.length, 1);
  assert.equal(og[0].y1, 78); // kind lamp 默认挂在灯杆上方 22px
  const omenStrength = 0.12 * pulseAt(0, 100);
  assert.equal(og[0].stops[0][1], `rgba(255,200,120,${(0.45 * omenStrength).toFixed(3)})`);
});

test('night lamps use pulse strength, intensity and the 0.03 cutoff', () => {
  const grey = glow({ night: 0.02, lamps: [LAMP] });
  assert.equal(grey.gradients.length, 0); // 0.02 * pulseAt(0, 100) <= 0.03
  const faint = glow({ night: 0.02, lamps: [{ ...LAMP, intensity: 2 }] });
  assert.equal(radial(faint, 50).length, 1);

  const bright = glow({ night: 1, time: 0, lamps: [LAMP] });
  const g = radial(bright, 50)[0];
  const strength = 1 * 1 * pulseAt(0, 100);
  assert.deepEqual(g.stops, [
    [0, `rgba(255,200,120,${(0.45 * strength).toFixed(3)})`],
    [0.5, `rgba(255,200,120,${(0.16 * strength).toFixed(3)})`],
    [1, 'rgba(255,200,120,0)'],
  ]);
  const body = rects(bright).find((o) => o.w === 100 && o.h === 100);
  assert.deepEqual([body.x, body.y, body.fill, body.composite], [50, 28, g, 'lighter']);

  // time * 3 与 l.x * 0.05 参与脉动：同一盏灯换时间后亮度随之变化。
  const pulsed = glow({ night: 1, time: 1, lamps: [LAMP] });
  const pStrength = 1 * 1 * pulseAt(1, 100);
  assert.notEqual(pStrength, pulseAt(0, 100));
  assert.equal(radial(pulsed, 50)[0].stops[0][1], `rgba(255,200,120,${(0.45 * pStrength).toFixed(3)})`);
});

test('lamps are culled strictly at every viewport edge', () => {
  const torch = (x, y, lightHeight = 0) => {
    const h = glow({ night: 0, lamps: [{ ...LAMP, x, y, kind: 'torch', lightHeight }] });
    return radial(h, 50).length === 1;
  };
  assert.equal(torch(-51, 100), false);
  assert.equal(torch(-50, 100), true);
  assert.equal(torch(480 + 51, 100), false);
  assert.equal(torch(480 + 50, 100), true);
  assert.equal(torch(100, -51), false);
  assert.equal(torch(100, -50), true);
  assert.equal(torch(100, 270 + 51), false);
  assert.equal(torch(100, 270 + 50), true);
  // 镜头偏移后仍以屏幕坐标判定剔除。
  const shifted = glow({
    night: 0,
    camX: 1000,
    camY: 2000,
    lamps: [{ ...LAMP, x: 1000 - 51, y: 2000 + 100, kind: 'torch', lightHeight: 0 }],
  });
  assert.equal(radial(shifted, 50).length, 0);
  const visible = glow({
    night: 0,
    camX: 1000,
    camY: 2000,
    lamps: [{ ...LAMP, x: 1000 - 50, y: 2000 + 100, kind: 'torch', lightHeight: 0 }],
  });
  assert.equal(radial(visible, 50).length, 1);
});

test('player glow starts strictly above night 0.08 and follows camera rounding', () => {
  const dim = glow({ night: 0.08 });
  assert.equal(dim.gradients.length, 0);
  const lit = glow({ night: 0.1, player: { x: 100, y: 120 }, camX: 10, camY: 20 });
  const g = radial(lit, 28);
  assert.equal(g.length, 1);
  assert.deepEqual(
    [g[0].x0, g[0].y0, g[0].r0, g[0].x1, g[0].y1, g[0].r1],
    [90, 88, 1, 90, 88, 28],
  );
  assert.deepEqual(g[0].stops, [
    [0, `rgba(110,225,255,${(0.26 * 0.1).toFixed(3)})`],
    [1, 'rgba(80,180,255,0)'],
  ]);
  const body = rects(lit).find((o) => o.w === 56 && o.h === 56);
  assert.deepEqual([body.x, body.y, body.fill, body.composite], [62, 60, g[0], 'lighter']);
});

test('portal vortex draws both rings and halo only while inside the expanded viewport', () => {
  const h = glow({ night: 0, time: 0, portal: { x: 200, y: 100 } });
  const pulse = 0.65;
  const r = rects(h);
  assert.equal(r.length, 21);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = Math.round(200 + Math.cos(a) * 17) - 1;
    const y = Math.round(90 + Math.sin(a) * 11) - 1;
    assert.deepEqual([r[i].x, r[i].y, r[i].w, r[i].h], [x, y, 3, 3]);
    assert.equal(
      r[i].fill,
      i % 2 === 0
        ? `rgba(127,231,255,${(0.85 * pulse).toFixed(2)})`
        : `rgba(255,122,217,${(0.85 * pulse).toFixed(2)})`,
    );
  }
  for (let i = 0; i < 8; i++) {
    const a = -(i / 8) * Math.PI * 2;
    assert.deepEqual(
      [r[12 + i].x, r[12 + i].y, r[12 + i].w, r[12 + i].h],
      [Math.round(200 + Math.cos(a) * 9), Math.round(90 + Math.sin(a) * 6), 2, 2],
    );
    assert.equal(r[12 + i].fill, `rgba(232,253,255,${(0.75 * pulse).toFixed(2)})`);
  }
  const g = radial(h, 40);
  assert.equal(g.length, 1);
  assert.deepEqual(
    [g[0].x0, g[0].y0, g[0].r0, g[0].x1, g[0].y1, g[0].r1],
    [200, 90, 2, 200, 90, 40],
  );
  assert.deepEqual(g[0].stops, [
    [0, `rgba(127,231,255,${(0.3 * pulse).toFixed(3)})`],
    [1, 'rgba(127,231,255,0)'],
  ]);
  const halo = r[20];
  assert.deepEqual([halo.x, halo.y, halo.w, halo.h, halo.fill], [160, 50, 80, 80, g[0]]);
  assert.equal(r.every((o) => o.composite === 'lighter'), true);

  const at = (x, y) => glow({ night: 0, portal: { x, y } }).gradients.length;
  assert.equal(at(-60, 100), 0);
  assert.equal(at(-59, 100), 1);
  assert.equal(at(480 + 60, 100), 0);
  assert.equal(at(480 + 59, 100), 1);
  // py = portal.y - camY - 10：视口上下界同样是严格比较。
  assert.equal(at(200, -49), 1);
  assert.equal(at(200, -50), 0);
  assert.equal(at(200, 270 + 69), 1);
  assert.equal(at(200, 270 + 70), 0);
});

test('fireflies respect the night threshold, finale count, colors and sizes', () => {
  assert.equal(rects(fireflies({ night: 0.12 })).length, 0);
  const h = fireflies({ night: 0.5, time: 0 });
  const r = rects(h);
  assert.equal(r.length, 34);
  assert.equal(r.every((o) => o.composite === 'lighter'), true);
  assert.deepEqual([r[0].x, r[0].y, r[0].w, r[0].h, r[0].fill], [240, 270, 2, 2, 'rgba(255,240,160,0.15)']);
  const x1 = Math.round((Math.sin(17.3 + 0) * 0.5 + 0.5) * 480);
  const y1 = Math.round((Math.cos(9.7 + 0) * 0.5 + 0.5) * 270);
  assert.deepEqual([r[1].x, r[1].y, r[1].w, r[1].h], [x1, y1, 1, 1]);
  assert.equal(r[1].fill.startsWith('rgba(150,245,215,'), true);
  assert.equal(r.filter((o) => o.fill.startsWith('rgba(255,240,160,')).length, 12);
  assert.equal(r.filter((o) => o.w === 2 && o.h === 2).length, 9);
  assert.equal(r.filter((o) => o.w === 1 && o.h === 1).length, 25);

  const finalized = fireflies({ night: 0.5, time: 0, firstPageFinalized: true });
  assert.equal(rects(finalized).length, 44);
  assert.equal(rects(finalized).filter((o) => o.w === 2).length, 11);
  // 不同视口复用同一快照公式，只是铺满新尺寸。
  const wide = rects(fireflies({ night: 0.5, time: 0, viewW: 960, viewH: 540 }));
  assert.deepEqual([wide[0].x, wide[0].y], [480, 540]);
});

test('night painters accept frozen read-only snapshots without mutating them', () => {
  const frozen = Object.freeze({
    ...view({
      night: 0.6,
      hours: 18.5,
      decor: true,
      camX: FX - 20,
      camY: FY - 20,
      firstPageFinalized: true,
      portal: Object.freeze({ x: 200, y: 100 }),
      player: Object.freeze({ x: 100, y: 120 }),
      lamps: Object.freeze([Object.freeze({ ...LAMP, color: Object.freeze([255, 200, 120]) })]),
    }),
  });
  for (const paint of [paintNightAmbient, paintNightGlow, paintNightFireflies]) {
    const h = harness();
    paint(h.ctx, frozen);
    h.clean();
  }
  assert.equal(frozen.night, 0.6);
  assert.equal(frozen.lamps.length, 1);
});

test('renderNight keeps anchor lights between ambient light and glow with identical order', () => {
  const h = harness();
  const markers = [];
  const camX = FX - 100;
  const camY = FY - 50;
  const session = {
    time: 0,
    hours: 12,
    nightFactor: () => 1,
    viewW: 480,
    viewH: 270,
    lowDetail: false,
    assets: { decor: true },
    flags: { firstPageFinalized: false, endingSeen: true, epilogue: false },
    world: {
      lamps: [{ ...LAMP, x: camX + 200, y: camY + 100 }],
      portal: { x: camX + 300, y: camY + 120 },
    },
    player: { x: camX + 50, y: camY + 70 },
    anchorLights(ctx, camX, camY) {
      markers.push({ index: h.ops.length, composite: ctx.globalCompositeOperation, camX, camY });
      h.ops.push({ op: 'anchor', composite: ctx.globalCompositeOperation });
    },
  };
  const painting = createBattlePainting(session);
  painting.renderNight(h.ctx, camX, camY);
  assert.equal(h.stack.length, 0);
  assert.equal(h.ctx.globalCompositeOperation, 'source-over');
  assert.equal(markers.length, 1);
  assert.deepEqual([markers[0].camX, markers[0].camY, markers[0].composite], [camX, camY, 'lighter']);

  const anchor = markers[0].index;
  const fountain = h.ops.findIndex((o) => o.op === 'translate' && o.x === 100 && o.y === 50);
  const shade = h.ops.findIndex((o) => o.op === 'rect' && o.fill === 'rgba(12,19,65,0.42)');
  // 相机相对坐标：灯在 (200,100) 世界偏移处，默认灯高 22；传送门 (300,120)，旋涡 (300,110)。
  const lampGradient = h.ops.findIndex(
    (o) => o.op === 'gradient' && o.gradient.kind === 'radial' && o.gradient.x1 === 200 && o.gradient.r1 === 50,
  );
  const lampRect = h.ops.findIndex((o) => o.op === 'rect' && o.w === 100 && o.fill === h.gradients.find((g) => g.r1 === 50));
  const portalGradient = h.ops.findIndex((o) => o.op === 'gradient' && o.gradient.r1 === 40);
  const caption = h.ops.findIndex((o) => o.op === 'fillText');
  const firefly = h.ops.findIndex((o, i) => i > caption && o.op === 'rect' && o.w === 2 && o.h === 2);
  assert.equal(h.ops[shade].fill, 'rgba(12,19,65,0.42)');
  assert.ok(shade < fountain && fountain < anchor);
  assert.ok(anchor < lampGradient && lampGradient < lampRect);
  assert.ok(lampGradient < portalGradient && portalGradient < caption && caption < firefly);
  assert.equal(h.ops[caption].composite, 'lighter');
  assert.equal(h.ops[caption].x, 300);
  assert.equal(h.ops[caption].y, 68);
  assert.equal(h.ctx.globalCompositeOperation, 'source-over');
  assert.equal(h.ops.filter((o) => o.op === 'anchor').length, 1);
  assert.equal(h.ops.filter((o) => o.op === 'fillText').length, 1);
  // 无终章标记时不画 NEXT CANVAS 预告；锚点灯光依然恰好调用一次。
  session.flags.endingSeen = false;
  const second = harness();
  let anchors = 0;
  const plain = createBattlePainting({ ...session, anchorLights: () => anchors++ });
  plain.renderNight(second.ctx, camX, camY);
  assert.equal(second.ops.some((o) => o.op === 'fillText'), false);
  assert.equal(anchors, 1);
  assert.equal(second.ctx.globalCompositeOperation, 'source-over');
});
