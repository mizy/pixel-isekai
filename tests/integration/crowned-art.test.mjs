import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animation, assets, FAKE_ASSETS, monster, stateOf } from './visual-fixtures.mjs';

const { sampleMonsterFrame, createMonsterFrameCache } = animation;
const directions = ['down', 'up', 'left', 'right'];
const kinds = ['goblin_king', 'eraser'];
const stages = [0.41, 0.3, 0.2, 0.05];
const actions = [
  ...[0, 1, 2, 3].map(i => ({ moving: true, animT: (i + 0.5) / 8 })),
  {},
  ...stages.map(attackT => ({ attackT })),
  ...stages.map(castT => ({ castT })),
  { hurtT: 0.2 }, { hurtT: 0.05 },
];

// Capture final visible procedural pixels, including overpaint. Sheet sampling
// is checked separately in visual-frames; the sheet here is transparent.
function surface() {
  const canvas = { width: 0, height: 0, pixels: [] };
  const ctx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {},
    fillRect(x, y, w, h) {
      const { width, height, pixels } = canvas;
      assert.ok([x, y, w, h].every(Number.isInteger));
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height,
        `outside ${width}×${height} at (${x}, ${y}) ${w}×${h}`);
      assert.ok(this.fillStyle);
      for (let row = y; row < y + h; row++) {
        for (let col = x; col < x + w; col++) pixels[row * width + col] = this.fillStyle;
      }
    },
  };
  canvas.getContext = () => ctx;
  return canvas;
}

function direct(kind, state, time = 0) {
  const selection = sampleMonsterFrame(kind, stateOf(state), time);
  const { width, height, anchorX: x, anchorY: y } = selection;
  const canvas = Object.assign(surface(), { width, height });
  const actor = Object.freeze(monster(1, kind, { ...state, x, y, bossTelegraph: state.telegraph ? 0.2 : 0 }));
  assets.drawMonsterSprite(canvas.getContext(), FAKE_ASSETS.sprites, actor, { time, camX: 0, camY: 0 });
  return canvas.pixels;
}

test('four distinct views and articulated walk, windup, contact, cast and recoil within fixed bounds', () => {
  for (const kind of kinds) {
    const views = directions.map(dir => direct(kind, { dir }).join());
    assert.equal(new Set(views).size, 4);
    for (const dir of directions) {
      const frames = actions.map(state => direct(kind, { ...state, dir }).join());
      for (const [start, end] of [[0, 4], [5, 9], [9, 13], [13, 15]]) {
        assert.equal(new Set(frames.slice(start, end)).size, end - start, `${kind} ${dir} stage ${start}`);
      }
    }
  }
});

test('eyes disappear on the back, hurt closes them, spell and telegraph do not leak into idle', () => {
  for (const kind of kinds) {
    const pupil = kind === 'eraser' ? '#ad277a' : '#fd4058';
    const front = direct(kind, {});
    const back = direct(kind, { dir: 'up' });
    const hurt = direct(kind, { hurtT: 0.2 });
    const count = frame => frame.filter(color => color === pupil).length;
    assert.ok(count(front) > count(back));
    assert.ok(count(front) > count(hurt));
    const charge = direct(kind, { castT: 0.2 });
    const light = kind === 'eraser' ? '#67f5ff' : '#65f7ff';
    const stars = frame => frame.filter(color => color === light).length;
    assert.ok(stars(charge) > stars(front));
  }
  const warning = direct('goblin_king', { telegraph: true });
  assert.ok(warning.includes('#ff364b'));
  assert.ok(!direct('goblin_king', {}).includes('#ff364b'));
  assert.ok(!direct('goblin_king', { telegraph: true, flashT: 0.2 }).includes('#ff364b'));
});

test('shared cache bakes Canvas poses without aliasing direction or gesture on equal eraser clock keys', () => {
  const original = globalThis.document;
  globalThis.document = { createElement: surface };
  try {
    const cache = createMonsterFrameCache({ sprites: FAKE_ASSETS.sprites });
    for (const kind of kinds) {
      for (const dir of directions) {
        for (const action of [...actions, { telegraph: true }, { flashT: 0.1 }]) {
          const state = stateOf({ dir, ...action });
          const time = 0.33;
          const selection = sampleMonsterFrame(kind, state, time);
          const baked = cache.resolve(selection);
          assert.equal(cache.resolve(selection), baked);
          assert.deepEqual(baked.pixels, direct(kind, state, time), JSON.stringify(selection));
        }
      }
    }
    const clocks = new Set();
    for (let i = 0; i < 8; i++) {
      const time = (i + 0.2) * Math.PI / 20;
      const selected = sampleMonsterFrame('eraser', stateOf(), time);
      const frame = cache.resolve(selected);
      assert.deepEqual(frame.pixels, direct('eraser', {}, time));
      clocks.add(frame.pixels.join());
    }
    assert.equal(clocks.size, 8);
    assert.ok(cache.size <= cache.maxFrames);
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
});
