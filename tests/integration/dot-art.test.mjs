import test from 'node:test';
import assert from 'node:assert/strict';
import { loadImage } from '@napi-rs/canvas';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import { load } from '../../tools/workbench/frames.mjs';
const { dotFrames } = await load('assets');
const { appendDecorations, roomObjects } = (
  await runnerImport(resolve('src/scenes/overworld/decorations.ts'), { configFile: false })
).module;

test('DOT 正式图集边界、室内外分流、逐帧播放与视口裁剪', async () => {
  const atlas = await loadImage('public/assets/environments/dot.webp');
  const used = new Set();
  function register(x, y, width, height) {
    assert(
      x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= atlas.width && y + height <= atlas.height,
    );
    const id = Object.keys(dotFrames).find(
      (id) => dotFrames[id].frame.join() === [x, y, width, height].join(),
    );
    assert(id);
    used.add(id);
  }
  function visit(sceneId, source, time = 0, low = false, x = 0) {
    const out = [];
    appendDecorations(
      out,
      source,
      { sceneId, time, camera: { x, y: 0 }, viewport: { width: 8000, height: 8000 } },
      low,
    );
    for (const sprite of out) {
      const { x, y, width, height } = sprite.texture.frame;
      register(x, y, width, height);
      assert(Number.isFinite(sprite.anchorX + sprite.anchorY + sprite.sortY));
    }
    return out;
  }
  for (const id of ['world', 'dungeon']) {
    assert.equal(visit(id, null).length, 0);
    assert.equal(visit(id, atlas, 0, false, 10000).length, 0);
    const still = visit(id, atlas, 0, true);
    for (let i = 0; i < 12; i++) assert.equal(visit(id, atlas, i / 6).length, still.length);
  }
  assert.equal(visit('inn', atlas).length, 0);
  for (const room of ['moon-deer-tavern', 'morningstar-guild', 'star-tower', 'morningstar-smithy']) {
    assert.deepEqual(roomObjects(null, room), []);
    for (const prop of roomObjects(atlas, room)) prop.paint({ drawImage: (_, ...args) => register(...args) });
  }
  const guests = Object.keys(dotFrames).filter((id) => id.startsWith('norin-'));
  assert.equal(guests.length, 5);
  for (const id of guests) register(...dotFrames[id].frame);
  assert.deepEqual([...used].sort(), Object.keys(dotFrames).sort());
});
