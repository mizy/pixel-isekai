import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';

const domain = async (name) =>
  (await runnerImport(resolve('src', name, 'index.ts'), { configFile: false })).module;
const { loadAssets } = await domain('assets');
const { createCastFrames } = await domain('animation');
const { impact, paintProjectiles } = await domain('effects');

function recorder() {
  const rects = [];
  const stack = [];
  const ctx = {
    globalAlpha: 0.8, globalCompositeOperation: 'source-over', fillStyle: 'initial',
    save() {
      stack.push([this.globalAlpha, this.globalCompositeOperation, this.fillStyle]);
    },
    restore() {
      [this.globalAlpha, this.globalCompositeOperation, this.fillStyle] = stack.pop();
    },
    createRadialGradient() { return { addColorStop() {} }; },
    translate() {}, rotate() {}, scale() {}, beginPath() {}, arc() {}, stroke() {},
    fillRect(x, y, w, h) {
      rects.push({ x, y, w, h, alpha: this.globalAlpha, color: this.fillStyle });
    },
  };
  const canvas = { getContext: () => ctx };
  const restored = () => {
    assert.equal(stack.length, 0);
    assert.deepEqual([ctx.globalAlpha, ctx.globalCompositeOperation, ctx.fillStyle],
      [0.8, 'source-over', 'initial']);
  };
  return { canvas, ctx, rects, restored };
}

function replaceGlobal(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else delete globalThis[name];
  });
}

test('loaded fireball keeps transparent corners, a forked wake and a cool leading edge', async (t) => {
  const { canvas, ctx, rects } = recorder();
  replaceGlobal(t, 'document', { createElement: () => canvas });
  // Exercise the public loader locally without requesting optional actor sheets.
  replaceGlobal(t, 'Image', function () {
    return {
      removeAttribute() {},
      set src(path) {
        if (path.endsWith('dawn-hero.webp')) this.onerror();
        else this.onload();
      },
    };
  });
  const { fireball } = await loadAssets();
  assert.equal(fireball, canvas);
  assert.deepEqual([fireball.width, fireball.height, ctx.imageSmoothingEnabled], [16, 16, false]);
  const pixel = (x, y) => rects.findLast(r =>
    x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)?.color;
  for (const x of [0, 15]) for (const y of [0, 15]) assert.equal(pixel(x, y), undefined);
  assert.equal(pixel(8, 8), '#fff6d8');
  assert.equal(pixel(13, 8), '#7fe7ff');
  assert.equal(pixel(2, 3), '#ba3841');
  assert.equal(pixel(2, 4), undefined);
  assert.equal(pixel(2, 11), '#ba3841');
  assert.ok(rects.every(r => r.x >= 0 && r.y >= 0 && r.x + r.w <= 16 && r.y + r.h <= 16));
});

test('both passes share the stepped wake and only Canvas needs the extra fireball body', () => {
  const shot = Object.freeze({ kind: 'fireball', owner: 'player', vx: 2, vy: 0, x: 50, y: 40 });
  function paint(time, overlay) {
    const { ctx, rects, restored } = recorder();
    paintProjectiles(ctx, [shot], time, 10, 5, overlay, true);
    restored();
    return rects;
  }
  const wake = paint(0, true);
  const full = paint(0, false);
  assert.equal(wake.length, 7);
  assert.deepEqual(full.slice(1, 8), wake);
  assert.equal(full.at(-1).color, '#fff6d8');
  assert.ok(wake.every(({ x, y, h }) => x < 0 && Number.isInteger(y) && Number.isInteger(h) && h > 0));
  assert.ok(wake.every((r, i) => !i || r.alpha < wake[i - 1].alpha));
  assert.ok(new Set(wake.map(r => r.color)).size >= 4);
  assert.ok(wake[0].h > wake.at(-1).h);
  assert.notDeepEqual(wake, paint(0.1, true));
});

test('cast nodes light in sequence, flare together then fade, with no idle frames allocated', (t) => {
  const frames = [];
  replaceGlobal(t, 'document', { createElement() {
    const frame = recorder();
    frames.push(frame);
    return frame.canvas;
  } });
  const sample = createCastFrames();
  for (const invalid of [0, 1, -1, NaN]) assert.equal(sample(invalid), null);
  assert.equal(frames.length, 0);
  assert.equal(sample(0.25), sample(0.251));
  sample(0.5);
  sample(0.8);
  sample(0.98);
  assert.equal(frames.length, 4);
  const lights = frames.map(({ rects, restored, canvas }) => {
    restored();
    assert.deepEqual([canvas.width, canvas.height], [96, 48]);
    assert.ok(rects.every(r => r.x >= -24 && r.x + r.w <= 24 && r.y >= -12 && r.y + r.h <= 12));
    return rects.filter(r => r.color === '#fffef2');
  });
  assert.deepEqual(lights.map(group => group.length), [1, 1, 6, 6]);
  assert.notDeepEqual(lights[0], lights[1]);
  assert.ok(lights[3][0].alpha < lights[2][0].alpha);
});

test('impact clears the target before the outward sparks expire and restores state on interruption', () => {
  function paint(t, radius = 14) {
    const { ctx, rects, restored } = recorder();
    impact(ctx, 30, 60, radius, t, '#ff9a4a');
    restored();
    return rects.filter(r => typeof r.color === 'string');
  }
  const coversCenter = r => r.x <= 0 && r.y <= 0 && r.x + r.w > 0 && r.y + r.h > 0;
  const first = paint(0);
  const late = paint(0.75);
  assert.ok(first.some(coversCenter));
  assert.ok(late.length && !late.some(coversCenter));
  assert.ok(late.every(r => r.alpha < first[0].alpha && (r.w === 1 || r.h === 1)));
  assert.equal(late.filter(r => r.color === '#fffce3').length, 10);
  for (const t of [-1, 1, 2, NaN]) assert.deepEqual(paint(t), []);
  assert.deepEqual(paint(0, 0), []);
  const { ctx, restored } = recorder();
  ctx.fillRect = () => { throw Error('interrupted'); };
  assert.throws(() => impact(ctx, 0, 0, 14, 0, '#ff9a4a'), /interrupted/);
  restored();
});
