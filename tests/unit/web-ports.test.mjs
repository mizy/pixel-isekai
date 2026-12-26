import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from '../integration/load.mjs';

const session = async (name) =>
  (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { initialState } = await session('state');
const { createSaveSlots } = await session('saveSlots');
const { createSettlementPainting } = await session('settlementPainting');
const { createSceneQueries } = await session('sceneQueries');
const { webDevices } = await load('platform');
const { createCpuArena } = await load('memory');
const { createInventory } = await load('inventory');
const { defaultSave } = await load('saves');

function game(devices) {
  const world = { playerSpawn: { x: 80, y: 100 } };
  const g = initialState(createInventory(), { sprites: { slime: {} } }, {}, world, {},
    createCpuArena(1024 * 1024), () => g, undefined, undefined, devices);
  const sounds = [];
  return Object.assign(g, createSaveSlots(g), createSettlementPainting(g), createSceneQueries(g), {
    sounds, audio: { play: (id) => sounds.push(id) }, clearMonsterFrames() {},
  });
}

function downloads(fail) {
  const links = [], blobs = [], released = [], timers = [];
  const devices = webDevices({
    Blob,
    URL: {
      createObjectURL(blob) { return 'blob:' + blobs.push(blob); },
      revokeObjectURL(url) { released.push(url); },
    },
    document: {
      createElement(tag) {
        assert.equal(tag, 'a');
        return {
          click() {
            assert.equal(links.at(-1), this);
            if (fail === 'click') throw new Error('click denied');
            this.clicked = true;
          },
          remove() { this.removed = true; },
        };
      },
      body: { appendChild(link) { links.push(link); } },
    },
    setTimeout(callback, delay) {
      if (fail === 'timer') throw new Error('timer denied');
      timers.push({ callback, delay });
    },
  });
  return { devices, links, blobs, released, timers };
}

test('导出保留槽位文件名、JSON 缩进和当前进度，独立延迟释放每次下载', async () => {
  const { devices, links, blobs, released, timers } = downloads();
  const g = game(devices);
  const saved = defaultSave(1);
  g.slots = { readSlot: (slot) => slot === 1 ? saved : null };
  assert.equal(g.exportSlot(0), false);
  assert.match(g.slotMsg, /为空/);
  assert.equal(blobs.length, 0);
  g.activeSlot = 1;
  g.collectSave = () => ({ ...saved, day: 42 });
  assert.equal(g.exportSlot(1), true);
  assert.equal(links[0].download, 'pixels-end-save-slot2.json');
  assert.equal(links[0].href, 'blob:1');
  assert.ok(links[0].clicked && links[0].removed);
  assert.equal(blobs[0].type, 'application/json');
  assert.equal(await blobs[0].text(), JSON.stringify(saved, null, 2));
  g.mode = 'play';
  assert.equal(g.exportSlot(1), true);
  assert.equal(await blobs[1].text(), JSON.stringify(g.collectSave(), null, 2));
  assert.deepEqual(g.sounds, ['menu', 'trade', 'trade']);
  g.dispose();
  assert.deepEqual(released, []);
  assert.deepEqual(timers.map((timer) => timer.delay), [1000, 1000]);
  timers[1].callback();
  timers[0].callback();
  assert.deepEqual(released, ['blob:2', 'blob:1']);
});

test('下载或定时器失败仍移除链接、释放 URL，并反馈原始错误', () => {
  for (const fail of ['click', 'timer']) {
    const { devices, links, released, timers } = downloads(fail);
    const g = game(devices);
    g.slots = { readSlot: defaultSave };
    assert.equal(g.exportSlot(0), false);
    assert.equal(g.slotMsg, '导出失败：' + fail + ' denied');
    assert.deepEqual(g.sounds, []);
    assert.equal(links[0].removed, true);
    assert.deepEqual(released, ['blob:1']);
    assert.deepEqual(timers, []);
    g.dispose();
  }
});

const monster = () => ({ dead: true, kind: 'slime', homeX: 40, homeY: 60, respawnT: 0.01 });

test('仅可见重生帧分配画布，同局复用，销毁后不重建或影响另一局', () => {
  const canvases = [], sprites = [], tiles = [];
  const devices = webDevices({ document: {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      const canvas = { getContext: (kind) => kind === '2d' ? context : null };
      const context = { canvas, clearRect() {}, drawImage(...args) { sprites.push(args); } };
      canvases.push(canvas);
      return canvas;
    },
  } });
  const a = game(devices), b = game(devices);
  const ctx = { drawImage(...args) { tiles.push(args); }, fillRect() {} };
  a.monsters.push({ ...monster(), dead: false }, { ...monster(), respawnT: 2 }, monster());
  a.renderRespawnFx(ctx, 200, 0);
  assert.equal(canvases.length, 0);
  a.renderRespawnFx(ctx, 0, 0);
  a.renderRespawnFx(ctx, 0, 0);
  assert.equal(canvases.length, 1);
  assert.deepEqual([canvases[0].width, canvases[0].height], [24, 32]);
  assert.deepEqual(sprites[0], [a.assets.sprites.slime, 96, 0, 24, 32, 0, 0, 24, 32]);
  assert.equal(tiles.length, 96);
  assert.deepEqual(tiles[0], [canvases[0], 0, 0, 4, 4, 28, 32, 4, 4]);
  b.monsters.push(monster());
  b.renderRespawnFx(ctx, 0, 0);
  a.dispose();
  a.renderRespawnFx(ctx, 0, 0);
  assert.deepEqual(canvases.map((c) => [c.width, c.height]), [[0, 0], [24, 32]]);
  assert.equal(sprites.length, 3);
  b.dispose();
});

test('无平台、画布被拒或缺少 2D 上下文时仍可运行，导出明确失败', () => {
  for (const devices of [undefined, webDevices({}),
    webDevices({ document: { createElement() { throw new Error('denied'); } } }),
    webDevices({ document: { createElement: () => ({ getContext: () => null }) } }),
  ]) {
    const g = game(devices);
    g.slots = { readSlot: defaultSave };
    assert.equal(g.exportSlot(0), false);
    assert.equal(g.slotMsg, '导出失败：当前环境不支持文件下载');
    g.monsters.push(monster());
    g.renderRespawnFx({}, 0, 0);
    g.dispose();
  }
});
