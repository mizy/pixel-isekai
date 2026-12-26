import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
const { paintProjectiles } = (await runnerImport(resolve('src/effects/index.ts'), { configFile: false }))
  .module;

function context() {
  const stack = [],
    draws = [],
    transforms = [];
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
      transforms.push([x, y]);
    },
    rotate(angle) {
      transforms.push(angle);
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    fillRect(x, y, w, h) {
      draws.push([x, y, w, h, this.fillStyle, this.globalCompositeOperation]);
    },
  };
  return {
    ctx,
    draws,
    transforms,
    check() {
      assert.equal(stack.length, 0);
      assert.deepEqual(
        [ctx.globalAlpha, ctx.globalCompositeOperation, ctx.fillStyle],
        [0.4, 'source-over', 'old'],
      );
    },
  };
}
for (const owner of ['enemy', 'player'])
  for (const overlay of [true, false]) {
    test('projectile ' + owner + ' overlay=' + overlay, () => {
      const { ctx, draws, transforms, check } = context();
      const shot = Object.freeze({ x: 18, y: 26, vx: 0, vy: 2, owner });
      paintProjectiles(ctx, [shot], 1, 8, 6, overlay);
      assert.deepEqual(transforms, [[10, 20], Math.PI / 2]);
      assert.equal(draws[0][5], 'lighter');
      assert.deepEqual(
        draws.slice(1, 8).map((d) => d[2]),
        Array(7).fill(4),
      );
      const body = owner === 'enemy' || !overlay;
      assert.equal(draws.length, body ? 12 : 8);
      if (body) assert.equal(draws.at(-1)[4], owner === 'enemy' ? '#ff7ad9' : '#fff6d8');
      check();
    });
  }
test('empty and interrupted passes leave caller state intact', () => {
  const { ctx, draws, check } = context();
  paintProjectiles(ctx, [], 0, 0, 0, false);
  assert.equal(draws.length, 0);
  ctx.rotate = () => {
    throw Error('interrupted');
  };
  assert.throws(
    () => paintProjectiles(ctx, [{ x: 1, y: 1, vx: 1, vy: 0, owner: 'player' }], 0, 0, 0, true),
    /interrupted/,
  );
  check();
});

test('explicit kind controls sprite ownership even when the owner changes', () => {
  const { ctx, draws, check } = context();
  const base = { x: 1, y: 2, vx: 0, vy: 1 };
  paintProjectiles(ctx, [{ ...base, owner: 'enemy', kind: 'fireball' }], 0, 0, 0, true);
  assert.equal(draws.length, 8);
  paintProjectiles(ctx, [{ ...base, owner: 'player', kind: 'orb' }], 0, 0, 0, true);
  assert.equal(draws.length, 20);
  ctx.createRadialGradient = () => {
    throw Error('gradient');
  };
  assert.throws(() => paintProjectiles(ctx, [base], 0, 0, 0, false), /gradient/);
  check();
});
