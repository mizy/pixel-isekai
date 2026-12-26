import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';

const { createTextureCache } = (
  await runnerImport(resolve('src/graphics/materials/textures.ts'), { configFile: false })
).module;

test('reserve the whole visible set before reusing same-sized generated textures', (t) => {
  const old = globalThis.HTMLCanvasElement;
  t.after(() =>
    old === undefined ? delete globalThis.HTMLCanvasElement : (globalThis.HTMLCanvasElement = old),
  );
  globalThis.HTMLCanvasElement = function (width = 768) {
    this.width = width;
    this.height = 768;
  };
  const sprite = (width) => ({ texture: { source: new HTMLCanvasElement(width) } });
  let updates = 0,
    unloads = 0;
  const pixi = {
    Texture: {
      from: (resource) => ({
        source: {
          resource,
          style: {},
          update() {
            updates++;
          },
          unload() {
            unloads++;
          },
        },
        destroy(destroySource) {
          assert.equal(destroySource, false);
        },
      }),
    },
  };
  const cache = createTextureCache();
  function render(...sprites) {
    cache.beginFrame(sprites);
    const result = sprites.map((sprite) => cache.resolveTexture(pixi, sprite.texture));
    cache.endFrame();
    return result;
  }
  const a = sprite(),
    b = sprite(),
    c = sprite(),
    d = sprite(32);
  const [first, second] = render(a, b);
  const [third, late, other] = render(c, a, d);
  assert.equal(first, late);
  assert.equal(third, second);
  assert.equal(third.source.resource, c.texture.source);
  assert.equal(first.source.resource, a.texture.source);
  assert.notEqual(other, first);
  assert.notEqual(other, second);
  assert.equal(updates, 1);
  for (let i = 0; i < 100; i++) render(sprite(), sprite(), d);
  assert.equal(cache.cachedBaseTextures, 3);
  cache.disposeTextures();
  assert.equal(unloads, 3);
});
