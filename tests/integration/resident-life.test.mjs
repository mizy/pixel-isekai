import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
import { lifeStore } from '../../tools/workbench/life-store.mjs';
const { lifeConfig, readLifeConfig } = await load('data');
const { createLife, lifeProfile } = await load('characters');
const { normalizeSave, defaultSave } = await load('saves');
const { createSpeech } = await load('dialogue');
const { bubbleLayout, paintSpeech } = (
  await runnerImport(resolve('src/scenes/overworld/speech.ts'), { configFile: false })
).module;
const ctx = { day: 1, hour: 10, blocked: () => false, danger: () => false };
const row = { id: 'mira', x: 50, y: 80 };
test('共享模板与个体差异分别解析，拒绝未知引用、非法参数与重复键', () => {
  const cfg = structuredClone(lifeConfig);
  const key = cfg.profiles[0].key;
  cfg.bindings = {
    a: { profile: key, voice: 'brief', shift: 'day' },
    b: { profile: key, voice: 'warm', shift: 'night', overrides: { kindness: 0 } },
  };
  const valid = readLifeConfig(cfg);
  assert.equal(lifeProfile('b', valid).kindness, 0);
  assert.equal(lifeProfile('a', valid).kindness, cfg.profiles[0].kindness);
  assert.equal(lifeProfile('b', valid).shift, 'night');
  assert.throws(() => readLifeConfig(cfg, new Set(['a'])));
  for (const problem of [
    { activities: ['bad'] },
    { activities: ['work', 'work'] },
    { profile: 'missing' },
    { overrides: { kindness: 101 } },
    { shift: 'bad' },
    { extra: 0 },
  ]) {
    assert.throws(() => readLifeConfig({ ...cfg, bindings: { a: { ...cfg.bindings.a, ...problem } } }));
  }
  assert.throws(() => readLifeConfig({ ...cfg, profiles: [...cfg.profiles, cfg.profiles[0]] }));
});
test('工作台实际名单与隔离文件写回，新会话载入、旧版本冲突和解除绑定', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'life-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'test.json');
  copyFileSync('src/data/characters/life.json', file);
  const { roster, config: previous } = await lifeStore(null, file);
  assert.ok(roster.some((n) => n.id === 'mira'));
  const config = structuredClone(previous);
  config.bindings.mira = { profile: 'town', shift: 'night', voice: 'brief', overrides: { sociability: 15 } };
  const send = () => lifeStore(Readable.from([JSON.stringify({ config, previous })]), file);
  await send();
  const loaded = (await lifeStore(null, file)).config;
  assert.equal(createLife(loaded).profile('mira').sociability, 15);
  await assert.rejects(send(), /其他窗口/);
  config.bindings.mira.profile = 'off';
  const sim = createLife(readLifeConfig(config));
  sim.step([row], 1, ctx);
  assert.equal(sim.action('mira'), undefined);
});
test('存档保留需求和口粮，恢复时隔离新旧实例并校验损坏数据', () => {
  const sim = createLife();
  sim.step([row], 0.5, ctx);
  const before = sim.snapshot();
  const saved = normalizeSave(JSON.parse(JSON.stringify({ ...defaultSave(0), life: before })));
  const copy = createLife();
  copy.restore(saved.life);
  assert.deepEqual(copy.snapshot(), before);
  copy.step([row], 1, ctx);
  assert.deepEqual(sim.snapshot(), before);
  assert.notDeepEqual(copy.snapshot(), before);
  assert.equal(
    normalizeSave({ ...defaultSave(0), life: { mira: { ...before.mira, food: 77 } } }).life.mira,
    undefined,
  );
  copy.restore();
  assert.deepEqual(copy.snapshot(), {});
});
test('发言替换、过期、跨场景与释放，隔离其他会话', () => {
  const a = createSpeech(),
    b = createSpeech(),
    seen = [];
  a.advance(0, 1);
  b.advance(0, 1);
  const off = a.on((line, started) => seen.push([line.text, started]));
  a.say('actor', '甲');
  a.say('actor', '乙');
  assert.deepEqual(seen, [
    ['甲', true],
    ['甲', false],
    ['乙', true],
  ]);
  assert.equal(b.read(1).length, 0);
  a.advance(4, 1);
  assert.equal(a.read(1).length, 0);
  off();
  a.say('actor', '丙');
  a.advance(0.1, 2);
  assert.equal(a.read(2).length, 0);
  a.dispose();
  assert.equal(seen.length, 4);
});
test('气泡不越界，绘制状态成对恢复，未匹配的旁白无气泡', () => {
  const first = bubbleLayout(198, 45, '今天想接什么委托呢？', 585, 270, []);
  assert.ok(first.x >= 168);
  const second = bubbleLayout(198, 45, '你好', 585, 270, [first]);
  assert.ok(second.y + second.h <= first.y || first.y + first.h <= second.y);
  assert.equal(bubbleLayout(-1, 100, '外面', 585, 270, []), undefined);
  const lines = [],
    stack = [];
  const canvas = {
    globalAlpha: 1,
    save() {
      stack.push(this.globalAlpha);
    },
    restore() {
      assert.ok(stack.length);
      this.globalAlpha = stack.pop();
    },
    fillRect() {},
    fillText(text) {
      lines.push(text);
    },
  };
  for (const speaker of ['旁白', '米拉', '你'])
    paintSpeech(
      canvas,
      {
        mode: 'dialogue',
        player: { x: 60, y: 120 },
        viewW: 585,
        viewH: 270,
        dialogue: { lines: [{ speaker, text: '你好' }], index: 0, charT: 1 },
      },
      0,
      0,
      [{ ...row, name: '接待员·米拉' }],
    );
  assert.deepEqual(lines, ['你好', '你好']);
  assert.equal(canvas.globalAlpha, 1);
  assert.equal(stack.length, 0);
});

test('同一人格可独立组合行为，禁用交谈时不能被邀请，危险响应保留', () => {
  const cfg = structuredClone(lifeConfig);
  const binding = { profile: 'town', shift: 'day', voice: 'brief' };
  cfg.bindings = { a: { ...binding, activities: ['chat'] }, b: { ...binding, activities: ['work'] } };
  const sim = createLife(readLifeConfig(cfg));
  const pair = [
    { id: 'a', x: 0, y: 0 },
    { id: 'b', x: 20, y: 0 },
  ];
  sim.step(pair, 0.5, ctx);
  assert.equal(sim.action('a'), 'wait');
  assert.equal(sim.action('b'), 'work');
  sim.step(pair, 0.5, { ...ctx, danger: () => true });
  assert.equal(sim.action('a'), 'safe');
  assert.equal(sim.action('b'), 'safe');
});
