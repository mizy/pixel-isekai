import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animation, assets, TAU, FAKE_ASSETS, idOf, monster, stateOf } from './visual-fixtures.mjs';

test('procedural frame selection covers facing, actions, hurt flash and telegraph', () => {
  const { sampleMonsterFrame } = animation;
  // Eraser: 8 clock steps, face-independent key, flash on hurt or flash timer.
  const e0 = sampleMonsterFrame('eraser', stateOf(), 0);
  assert.equal(e0.key, 'eraser:normal:0');
  assert.deepEqual([e0.width, e0.height, e0.anchorX, e0.anchorY], [44, 32, 30, 28]);
  const eFlash = sampleMonsterFrame('eraser', stateOf({ hurtT: 0.2 }), 0);
  assert.equal(eFlash.key, 'eraser:flash:0');
  assert.equal(eFlash.variant, 'flash');
  assert.equal(sampleMonsterFrame('eraser', stateOf({ flashT: 0.1 }), 0).variant, 'flash');
  assert.equal(sampleMonsterFrame('eraser', stateOf({ dir: 'left' }), 0).key, 'eraser:normal:0');
  const eStep = sampleMonsterFrame('eraser', stateOf(), ((6.5 / 8) * TAU) / 5);
  assert.equal(eStep.column, 6);
  assert.equal(
    sampleMonsterFrame('eraser', stateOf({ phase: Number.NaN }), Number.NaN).key,
    'eraser:normal:0',
  );

  // Goblin king: DIR_ROW mapping and 16 atlas columns.
  for (const dir of ['down', 'up', 'left', 'right']) {
    const s = sampleMonsterFrame('goblin_king', stateOf({ dir }), 0);
    assert.equal(s.row, idOf(dir));
    assert.equal(s.dir, dir);
  }
  const idle = sampleMonsterFrame('goblin_king', stateOf(), 0.1);
  assert.equal(idle.column, 4);
  assert.equal(sampleMonsterFrame('goblin_king', stateOf(), 1.0).column, 5);
  const walk = sampleMonsterFrame('goblin_king', stateOf({ moving: true, animT: 0.2 }), 0);
  assert.equal(walk.column, 1);
  assert.equal(sampleMonsterFrame('goblin_king', stateOf({ attackT: 0.225 }), 0).column, 8);
  assert.equal(sampleMonsterFrame('goblin_king', stateOf({ castT: 0.225 }), 0).column, 12);
  assert.equal(sampleMonsterFrame('goblin_king', stateOf({ hurtT: 0.18 }), 0).column, 14);
  assert.equal(sampleMonsterFrame('goblin_king', stateOf({ hurtT: 0.06 }), 0).column, 15);

  // Variant precedence: flash wins over telegraph, telegraph over normal.
  assert.equal(sampleMonsterFrame('goblin_king', stateOf(), 0).variant, 'normal');
  assert.equal(sampleMonsterFrame('goblin_king', stateOf({ telegraph: true }), 0).variant, 'telegraph');
  assert.equal(
    sampleMonsterFrame('goblin_king', stateOf({ telegraph: true, flashT: 0.1 }), 0).variant,
    'flash',
  );
  // Sway quantises to the five integer cape offsets used by Canvas.
  const sways = new Set();
  for (let i = 0; i < 64; i++) sways.add(sampleMonsterFrame('goblin_king', stateOf(), i * 0.05).sway);
  assert.deepEqual(
    [...sways].sort((a, b) => a - b),
    [-2, -1, 0, 1, 2],
  );

  // Negative: non-procedural kinds are rejected so the Canvas path stays active.
  assert.equal(sampleMonsterFrame('slime', stateOf(), 0), null);
  assert.equal(sampleMonsterFrame('goblin', stateOf(), 0), null);
  assert.equal(sampleMonsterFrame('dragon', stateOf(), 0), null);
});

test('baked frame parameters reproduce the selected column, sway and state flags', () => {
  const { sampleMonsterFrame, monsterFrameBake } = animation;
  const { entityFrameCol } = assets;
  const opts = {
    camX: 0,
    camY: 0,
    attackDuration: 0.45,
    castDuration: 0.45,
    hurtDuration: 0.24,
    walkRate: 8,
  };
  const states = [
    stateOf(),
    stateOf({ moving: true, animT: 0.01 }),
    stateOf({ moving: true, animT: 20.3 }),
    stateOf({ attackT: 0.45 }),
    stateOf({ attackT: 0.11 }),
    stateOf({ castT: 0.33 }),
    stateOf({ hurtT: 0.2 }),
    stateOf({ hurtT: 0.03 }),
    stateOf({ telegraph: true }),
    stateOf({ flashT: 0.1 }),
    stateOf({ dir: 'left', moving: true, animT: 0.6, telegraph: true }),
  ];
  const times = [0, 0.11, 0.23, 0.37, 0.5, 0.71, 1.0, 1.7, 2.3, 3.9];
  let checked = 0;
  for (const state of states) {
    for (const time of times) {
      for (const dir of ['down', 'up', 'left', 'right']) {
        const selection = sampleMonsterFrame('goblin_king', { ...state, dir }, time);
        const bake = monsterFrameBake(selection);
        const anim = {
          x: 0,
          y: 0,
          dir: bake.dir,
          moving: bake.moving,
          animT: bake.animT,
          attackT: bake.attackT,
          castT: bake.castT,
          hurtT: bake.hurtT,
          flashT: bake.flashT,
          phase: bake.phase,
        };
        assert.equal(entityFrameCol(anim, bake.time, { ...opts, time: bake.time }), selection.column);
        assert.equal(Math.round(Math.sin(4 * bake.time + bake.phase) * 2) + 0, selection.sway);
        assert.equal(bake.flashT > 0, selection.variant === 'flash');
        assert.equal(bake.bossTelegraph > 0, selection.variant === 'telegraph');
        checked++;
      }
    }
  }
  assert.ok(checked > 400);

  for (let step = 0; step < 8; step++) {
    const selection = sampleMonsterFrame('eraser', stateOf({ flashT: step % 2 ? 0.1 : 0 }), 0);
    const custom = { ...selection, column: step, variant: step % 2 ? 'flash' : 'normal' };
    const bake = monsterFrameBake(custom);
    const cycle = (((bake.time * 5 + bake.phase) % TAU) + TAU) % TAU;
    assert.equal(Math.min(7, Math.floor((cycle / TAU) * 8 + 1e-9)), step);
    assert.equal(bake.flashT > 0, custom.variant === 'flash');
  }
});

test('frame cache reuses frames, evicts least-recently-used entries and caps size', () => {
  const { createMonsterFrameCache, sampleMonsterFrame } = animation;
  let serial = 0;
  const cache = createMonsterFrameCache({
    sprites: FAKE_ASSETS.sprites,
    maxFrames: 3,
    rasterize: (selection) => ({ key: selection.key, serial: ++serial }),
  });
  assert.equal(cache.maxFrames, 3);
  const sel = (i) => ({ ...sampleMonsterFrame('eraser', stateOf(), 0), key: `k${i}`, column: 0 });
  const a = cache.resolve(sel(0));
  assert.equal(a, cache.resolve(sel(0)));
  assert.equal(cache.builds, 1);
  cache.resolve(sel(1));
  cache.resolve(sel(2));
  assert.equal(cache.size, 3);
  cache.resolve(sel(0)); // refresh k0 so k1 becomes the oldest
  assert.equal(cache.builds, 3);
  cache.resolve(sel(3));
  assert.equal(cache.size, 3);
  assert.equal(cache.builds, 4);
  assert.equal(cache.resolve(sel(0)), a);
  assert.equal(cache.builds, 4);
  const evicted = cache.resolve(sel(1));
  assert.notEqual(evicted, undefined);
  assert.equal(cache.builds, 5);
  assert.ok(cache.size <= 3);
  cache.clear();
  assert.equal(cache.size, 0);
  const rebuilt = cache.resolve(sel(0));
  assert.notEqual(rebuilt, a);
  assert.equal(cache.builds, 6);

  // Framer that cannot rasterise (SSR / missing context) never caches a miss.
  let attempts = 0;
  const failing = createMonsterFrameCache({
    sprites: FAKE_ASSETS.sprites,
    maxFrames: 2,
    rasterize: () => {
      attempts++;
      return null;
    },
  });
  assert.equal(failing.resolve(sel(9)), null);
  assert.equal(failing.resolve(sel(9)), null);
  assert.equal(attempts, 2);
  assert.equal(failing.size, 0);
  assert.equal(failing.builds, 0);

  // Default rasteriser is DOM-free safe in Node.
  const headless = createMonsterFrameCache({ sprites: FAKE_ASSETS.sprites });
  assert.equal(headless.resolve(sampleMonsterFrame('eraser', stateOf(), 0)), null);

  // Requesting more distinct selections than the cap never exceeds it.
  const many = createMonsterFrameCache({
    sprites: FAKE_ASSETS.sprites,
    maxFrames: 4,
    rasterize: (selection) => ({ key: selection.key, serial: ++serial }),
  });
  for (let i = 0; i < 32; i++) many.resolve(sel(i));
  assert.equal(many.size, 4);
  assert.equal(many.builds, 32);
  const single = createMonsterFrameCache({
    sprites: FAKE_ASSETS.sprites,
    maxFrames: 0,
    rasterize: (selection) => ({ key: selection.key, serial: ++serial }),
  });
  assert.equal(single.maxFrames, 1);
  single.resolve(sel(0));
  single.resolve(sel(1));
  assert.equal(single.size, 1);
});

test('default rasteriser bakes the selected frame through the public monster drawing', () => {
  const { createMonsterFrameCache, sampleMonsterFrame } = animation;
  const previousDocument = globalThis.document;
  const ops = [];
  const canvases = [];
  const fakeContext = (canvas) => {
    const state = {};
    const gradient = { addColorStop() {} };
    const methods = {
      fillRect(x, y, w, h) {
        ops.push(['fillRect', canvas.width, canvas.height, state.fillStyle, x, y, w, h]);
      },
      drawImage(...args) {
        ops.push(['drawImage', canvas.width, canvas.height, ...args]);
      },
      createRadialGradient() {
        return gradient;
      },
      createLinearGradient() {
        return gradient;
      },
    };
    return new Proxy(
      {},
      {
        get(_, prop) {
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
  };
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      const canvas = {
        width: 0,
        height: 0,
        getContext: (kind) => (kind === '2d' ? fakeContext(canvas) : null),
      };
      canvases.push(canvas);
      return canvas;
    },
  };
  try {
    const cache = createMonsterFrameCache({ sprites: FAKE_ASSETS.sprites });
    const eraser = sampleMonsterFrame('eraser', stateOf({ flashT: 0.1 }), 0);
    const eraserCanvas = cache.resolve(eraser);
    assert.ok(eraserCanvas);
    assert.deepEqual([eraserCanvas.width, eraserCanvas.height], [44, 32]);
    const shadow = ops.find((op) => op[0] === 'fillRect' && op[3] === 'rgba(4,6,16,0.42)');
    assert.ok(shadow, 'eraser shadow baked into the frame');
    assert.deepEqual(shadow.slice(4), [20, 26, 20, 4]); // anchor (30, 28): sx-10, sy-2, 20x4
    assert.ok(
      ops.some((op) => op[0] === 'fillRect' && op[3] === '#22243d'),
      'eraser outline baked',
    );
    const flashBodies = ops.filter(
      (op) => op[0] === 'fillRect' && op[3] === '#ffffff' && op[6] === 20 && op[7] === 16,
    );
    assert.ok(flashBodies.length >= 1, 'hurt/flash body colour baked');

    // Reusing the same selection must not draw or create another canvas.
    assert.equal(cache.resolve(eraser), eraserCanvas);
    assert.equal(canvases.length, 1);

    ops.length = 0;
    const king = sampleMonsterFrame('goblin_king', stateOf({ dir: 'left', telegraph: true }), 0);
    const kingCanvas = cache.resolve(king);
    assert.ok(kingCanvas);
    assert.deepEqual([kingCanvas.width, kingCanvas.height], [56, 76]);
    assert.equal(canvases.length, 2);
    const body = ops.find((op) => op[0] === 'drawImage');
    assert.ok(body, 'goblin king body sampled from the goblin sheet');
    assert.equal(body[3], FAKE_ASSETS.sprites.goblin);
    // Idle column 4, left row 2, 2x sprite at anchor (28, 66): dx=4, dy=10, 48x64.
    assert.deepEqual(body.slice(4), [96, 64, 24, 32, 4, 10, 48, 64]);
    assert.ok(
      ops.some((op) => op[0] === 'fillRect' && op[3] === 'rgba(4,6,16,0.48)'),
      'king shadow baked',
    );
    assert.ok(
      ops.some((op) => op[0] === 'fillRect' && op[3] === '#f0c75a'),
      'king crown baked',
    );
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('slime and goblin use independent walk rates and the same four-direction combat timing', () => {
  const { sampleMonsterAtlas } = animation;
  const walk = stateOf({ moving: true, animT: 0.12 });
  const slime = sampleMonsterAtlas('slime', walk, 0);
  const goblin = sampleMonsterAtlas('goblin', walk, 0);
  assert.equal(goblin.column, slime.column + 1);
  for (const kind of ['slime', 'goblin']) {
    const rows = new Set();
    for (const dir of ['up', 'left', 'down', 'right']) {
      const sample = change => sampleMonsterAtlas(kind, stateOf({ dir, ...change }), 0);
      const first = sample({ attackT: 0.4 });
      rows.add(first.row);
      assert.equal(sample({ attackT: 0.01 }).column, first.column + 3);
      assert.notEqual(sample({ castT: 0.4 }).column, first.column);
      assert.notEqual(sample({ hurtT: 0.2 }).column, sample({ hurtT: 0.01 }).column);
    }
    assert.equal(rows.size, 4);
  }
});
