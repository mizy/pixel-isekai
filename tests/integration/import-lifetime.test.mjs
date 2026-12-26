import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const session = async (name) =>
  (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { initialState } = await session('state');
const { createTitleMenu } = await session('titleMenu');
const { createSaveSlots } = await session('saveSlots');
const { createSceneQueries } = await session('sceneQueries');
const { createNewAdventure } = await session('newAdventure');
const { createCpuArena } = await load('memory');
const { createInventory } = await load('inventory');
const { defaultSave } = await load('saves');
const { webDevices, webSaveImport } = await load('platform');

const json = (day) => JSON.stringify({ ...defaultSave(2), day });
const noop = () => {};

function game(pick) {
  const values = new Map();
  const devices = webDevices({ navigator: { hardwareConcurrency: 2 }, localStorage: {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  } });
  const world = {
    playerSpawn: { x: 80, y: 100 }, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
    tileKindAt: () => 'grass', circleBlocked: () => false,
  };
  const g = initialState(createInventory(), {}, {}, world, { takeClick: () => null },
    createCpuArena(1024 * 1024), () => g, undefined, undefined, devices, false, pick);
  const sounds = [];
  Object.assign(g, createSaveSlots(g), createSceneQueries(g), createTitleMenu(g), createNewAdventure(g), {
    clearMonsterFrames: noop, freshStrongholds: () => ({}), createGuard: () => ({}),
    audio: { play: (id) => sounds.push(id), setMusic: noop }, sounds,
    press(key) {
      g.pressed = (k) => k === key;
      g.updateSlots();
    },
  });
  g.openSlots('manage');
  return g;
}

function browser() {
  const inputs = [];
  const readers = [];
  const host = {
    document: {
      createElement(tag) {
        assert.equal(tag, 'input');
        return { style: {}, click: noop, remove() { this.removed = true; } };
      },
      body: { appendChild: (input) => inputs.push(input) },
    },
    FileReader: function () {
      readers.push(this);
      this.readAsText = (file) => {
        if (file.denied) throw new Error('denied');
        this.readyState = 1;
        this.result = file.text;
      };
      this.abort = () => {
        this.aborted = true;
        this.onabort?.();
      };
    },
  };
  function select(text, denied = false) {
    const input = inputs.at(-1);
    input.files = [{ text, denied }];
    input.onchange();
    assert.deepEqual([input.removed, input.onchange, input.oncancel], [true, null, null]);
    return readers.at(-1);
  }
  return { inputs, readers, select, pick: webSaveImport(host) };
}

test('同槽替换、文本导入和销毁均拒绝已排队的旧结果，另一实例独立', () => {
  const requests = [];
  const pick = (complete) => {
    const request = { complete, cancelled: false };
    requests.push(request);
    return () => {
      request.cancelled = true;
      complete({ kind: 'readError' });
    };
  };
  const a = game(pick);
  const b = game(pick);
  a.press('i');
  b.press('i');
  a.press('i');
  assert.equal(requests[0].cancelled, true);
  assert.equal(requests[1].cancelled, false);
  requests[0].complete({ kind: 'text', text: json(6) });
  assert.equal(a.slots.readSlot(0), null);
  assert.equal(a.slotMsg, '');
  requests[2].complete({ kind: 'text', text: json(8) });
  requests[2].complete({ kind: 'text', text: json(9) });
  assert.equal(a.slots.readSlot(0).day, 8);
  a.press('i');
  assert.equal(a.importSaveText(json(10), 0), true);
  requests[3].complete({ kind: 'text', text: json(2) });
  assert.equal(a.slots.readSlot(0).day, 10);
  a.press('i');
  a.dispose();
  requests[4].complete({ kind: 'text', text: json(1) });
  a.press('i');
  assert.equal(requests.length, 5);
  assert.equal(a.slots.readSlot(0).day, 10);
  requests[1].complete({ kind: 'text', text: json(3) });
  assert.equal(b.slots.readSlot(0).day, 3);
});

test('选择变化、退出再进入、重开和销毁中止读取并解除所有回调', () => {
  const web = browser();
  const g = game(web.pick);
  for (const leave of [
    () => g.press('s'), () => g.press('escape'), () => g.openSlots('manage'),
    () => g.resetRun(), () => g.dispose(),
  ]) {
    g.openSlots('manage');
    g.press('i');
    const reader = web.select(json(7));
    const { onload, onerror } = reader;
    leave();
    assert.deepEqual([reader.aborted, reader.onload, reader.onerror, reader.onabort], [true, null, null, null]);
    g.openSlots('manage');
    onload();
    onerror();
    assert.equal(g.slots.readSlot(0), null);
    assert.equal(g.slotMsg, '');
  }
});

test('回调时再次核对槽位、管理模式和确认框', () => {
  for (const change of [
    (g) => g.focus.select('slots', 1),
    (g) => { g.slotMode = 'new'; },
    (g) => { g.slotConfirm = { kind: 'delete', slot: 0, sel: 0 }; },
  ]) {
    let finish;
    const g = game((cb) => { finish = cb; return noop; });
    g.press('i');
    change(g);
    finish({ kind: 'text', text: json(5) });
    assert.equal(g.slots.latestSlot(), null);
    assert.equal(g.slotMsg, '');
  }
});

test('选择器取消和替换释放节点，滞后的 change 不启动读取', () => {
  const web = browser();
  const g = game(web.pick);
  g.press('i');
  const first = web.inputs[0];
  const stale = first.onchange;
  first.files = [{}];
  g.press('i');
  stale();
  assert.equal(web.readers.length, 0);
  web.inputs[1].oncancel();
  g.press('i');
  web.inputs[2].onchange();
  for (const input of web.inputs) {
    assert.deepEqual([input.removed, input.onchange, input.oncancel], [true, null, null]);
  }
  assert.equal(g.slotMsg, '');
  assert.equal(g.slots.latestSlot(), null);
});

test('读取拒绝与损坏 JSON 保留原档，随后可正常导入到选中槽位', () => {
  const web = browser();
  const g = game(web.pick);
  g.press('s');
  assert.equal(g.importSaveText(json(4), 1), true);
  for (const denied of [true, false]) {
    g.press('i');
    const reader = web.select(json(8), denied);
    if (!denied) reader.onerror();
    assert.deepEqual([reader.onload, reader.onerror, reader.onabort], [null, null, null]);
    assert.equal(g.slotMsg, '导入失败：无法读取文件');
    assert.equal(g.slots.readSlot(1).day, 4);
  }
  g.press('i');
  web.select('{').onload();
  assert.equal(g.sounds.at(-1), 'menu');
  assert.equal(g.slots.readSlot(1).day, 4);
  g.press('i');
  const reader = web.select(json(12));
  reader.readyState = 2;
  reader.onload();
  assert.deepEqual([reader.onload, reader.onerror, reader.onabort], [null, null, null]);
  assert.equal(g.slots.readSlot(1).day, 12);
  assert.equal(g.slots.readSlot(2), null);
  assert.match(g.slotMsg, /导入成功：槽位 2/);
  assert.equal(g.sounds.at(-1), 'trade');
});

test('无法打开选择器时仍可使用 JSON 文本入口', () => {
  const g = game(webSaveImport({}));
  g.press('i');
  assert.match(g.slotMsg, /当前环境不支持文件选择/);
  assert.equal(g.importSaveText(json(9), 2), true);
  assert.equal(g.slots.readSlot(2).day, 9);
});
