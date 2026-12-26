import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { createProject } from '../../tools/skeleton/studio/project.mjs';

const { module: { gameFiles, loadPreview } } = await runnerImport(
  resolve('tools/skeleton/studio/playback.mjs'), { configFile: false },
);

// Only replace browser surfaces. Vite runs the game's public loader and drawActor.
function surfaces(t) {
  const sheets = [];
  function install(key, value) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (before) Object.defineProperty(globalThis, key, before);
      else delete globalThis[key];
    });
  }
  install('document', {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      const calls = [];
      const ctx = new Proxy({}, {
        get: (obj, key) => obj[key] ?? ((...args) => calls.push([key, ...args])),
      });
      const sheet = {
        calls, getContext: () => ctx,
        toDataURL: () => 'data:image/png;base64,' + btoa(String(sheets.indexOf(sheet))),
      };
      sheets.push(sheet);
      return sheet;
    },
  });
  install('Image', function Image() {
    this.decode = async () => {
      const sheet = sheets[Number(atob(this.src.split(',')[1]))];
      this.naturalWidth = sheet.width;
      this.naturalHeight = sheet.height;
    };
  });
  return sheets;
}

function layer(...pixels) {
  const data = new Uint8ClampedArray(128 * 128 * 4);
  for (const [x, y] of pixels) data[(y * 128 + x) * 4 + 3] = 1;
  return { width: 128, height: 128, getContext: () => ({ getImageData: () => ({ data }) }) };
}

function renderer() {
  return {
    async sample(project, id, index, dir) {
      assert.equal(id, project.clips[0].id);
      const wide = dir === 'up' && index === 2;
      return {
        canvas: wide ? layer([0, 0], [127, 127]) : layer([40, 20], [87, 102]),
        protectedHead: layer([48, 20], [79, 39]),
        joints: {
          head: { x: 64, y: 32 }, nearHand: { x: 80, y: 55 }, farHand: { x: 40, y: 55 },
          cast: index ? { x: 92, y: 40 } : undefined,
        },
      };
    },
  };
}

function project() {
  const source = createProject();
  source.clips[0].frames = 3;
  return source;
}

const decode = files => JSON.parse(Buffer.from(files[1].base64, 'base64').toString());

test('one transform covers all visible pixels, protected heads and hands across views', async t => {
  const sheets = surfaces(t);
  const source = project();
  const before = structuredClone(source);
  const files = await gameFiles(renderer(), source, 'strike1');
  assert.deepEqual(source, before);
  assert.deepEqual(files.map(f => f.name), ['game-atlas.png', 'game-clip.json']);
  const clip = decode(files);
  assert.deepEqual([clip.actorId, clip.cell, clip.clipId, clip.name, clip.fps, clip.loop],
    ['studio-guest', 16, 'strike1', '斜斩', 12, false]);
  const { manifest } = clip;
  assert.equal(manifest.length, 9);
  assert.deepEqual(manifest.slice(0, 3).map(m => m.durationMs), [83, 84, 83]);
  const sheet = sheets[0];
  assert.deepEqual([sheet.width, sheet.height, sheet.calls.length], [288, 288, 9]);
  for (const [i, m] of manifest.entries()) {
    const [op, , , , w, h, x, y, dw, dh] = sheet.calls[i];
    assert.equal(op, 'drawImage');
    assert.equal(dw / w, .75);
    assert.equal(dh / h, .75);
    assert.ok(x >= m.x && x + dw <= m.x + 96 && y >= m.y && y + dh <= m.y + 96);
    assert.equal(m.frameId, 'studio-guest/' + m.dir + '/custom:strike1/' + m.index);
    assert.deepEqual(m.protectedHead, { x: 36, y: 15, width: 24, height: 15 });
    assert.deepEqual(m.head, { x: 48, y: 24 });
    assert.deepEqual(m.nearHand, { x: 60, y: 41 });
    assert.deepEqual(m.farHand, { x: 30, y: 41 });
  }
  assert.deepEqual(manifest[3].cast, { x: 63, y: 39 });
  assert.deepEqual(manifest[4].cast, { x: 69, y: 30 });
});

test('game selects the requested frame in each direction and mirrors only left', async t => {
  surfaces(t);
  const source = project();
  source.clips[0].loop = true;
  const files = await gameFiles(renderer(), source, 'strike1');
  const play = await loadPreview([{ name: 'extra' }, ...files.reverse()]);
  for (const [dir, y] of Object.entries({ down: 0, right: 96, left: 96, up: 192 })) {
    for (const frame of [2, 0, 1]) {
      const { calls, width, height } = play(frame, dir);
      assert.deepEqual([width, height], [128, 128]);
      const draw = calls.find(c => c[0] === 'drawImage');
      assert.deepEqual(draw.slice(2, 6), [frame * 96, y, 96, 96]);
      assert.equal(calls.some(c => c[0] === 'scale' && c[1] === -1), dir === 'left');
    }
  }
  assert.throws(() => play(3, 'left'), RangeError);
  assert.throws(() => play(0, 'back'), RangeError);
});

test('invalid requests and corrupt attachments cannot produce fallback playback', async t => {
  surfaces(t);
  await assert.rejects(gameFiles(renderer(), project(), 'missing'), /Unknown clip/);
  const files = await gameFiles(renderer(), project(), 'strike1');
  await assert.rejects(loadPreview(files.slice(1)), /game-atlas.png/);
  await assert.rejects(loadPreview(files.slice(0, 1)), /game-clip.json/);
  const source = decode(files);
  source.manifest[7].nearHand.x = 96;
  files[1].base64 = Buffer.from(JSON.stringify(source)).toString('base64');
  await assert.rejects(loadPreview(files));
});
