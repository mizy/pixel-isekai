import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { load } from './load.mjs';
import { lineStore } from '../../tools/workbench/life-store.mjs';
const { readLineCatalog, residentLines } = await load('data');
const { createLinePicker, lineWeights } = await load('dialogue');
const { createGarden } = await load('characters');
const speaker = { seed: 12, voice: 'warm', sociability: 80, curiosity: 60 };
const fixture = () =>
  readLineCatalog({
    version: 1,
    banks: [
      { key: 'memory', kind: 'memory', name: '目击', lines: { witness: ['我看见了。'] } },
      {
        key: 'common',
        name: '通用',
        kind: 'common',
        lines: { greet: ['甲', '乙'], reply: ['你好'], refuse: ['忙'], safe: ['当心！'] },
      },
      ...['plain', 'warm', 'curious', 'brief'].map((key) => ({
        key,
        name: key,
        kind: 'personality',
        lines: { greet: ['丙', '丁', '戊', '己'] },
      })),
      { key: 'only', name: '角色', kind: 'personal', owner: 'mira', lines: { greet: ['登记簿', '羽毛笔'] } },
    ],
    bindings: { mira: { common: 10, warm: 30, only: 60 } },
  });
test('权重按库抽取，与库内条目数量无关，独立事件流可复跑', () => {
  const picker = createLinePicker(fixture());
  const counts = { common: 0, warm: 0, only: 0 };
  const first = [];
  let prev;
  for (let i = 0; i < 10000; i++) {
    const choice = picker.pick('mira', 'greet', speaker);
    counts[choice.bank]++;
    assert.notEqual(prev, choice.text);
    prev = choice.text;
    if (i < 20) first.push(choice);
  }
  console.log('10000 greetings', counts);
  for (const [id, n] of Object.entries({ common: 1000, warm: 3000, only: 6000 }))
    assert.ok(Math.abs(counts[id] - n) < 200);
  picker.reset();
  for (const expected of first) {
    picker.pick('other', 'greet', speaker);
    assert.deepEqual(picker.pick('mira', 'greet', speaker), expected);
  }
});
test('按语气与人格自动赋权，专属库禁止转借，缺句时通用回退或沉默', () => {
  const cfg = fixture();
  const a = lineWeights('guest', speaker, cfg);
  const b = lineWeights('guest', { ...speaker, voice: 'brief', sociability: 0 }, cfg);
  assert.ok(a.warm > (b.warm ?? 0) && b.brief > a.brief);
  assert.throws(() => readLineCatalog({ ...cfg, bindings: { geln: { only: 1 } } }));
  for (const patch of [{ invalid: 5 }, { warm: -1 }, { plain: 101 }, { plain: 0 }, {}]) {
    assert.throws(() => readLineCatalog({ ...cfg, bindings: { guest: patch } }));
  }
  const edited = structuredClone(cfg);
  edited.bindings.mira = { only: 100 };
  const picker = createLinePicker(readLineCatalog(edited));
  assert.equal(picker.pick('mira', 'safe', speaker).bank, 'common');
  assert.equal(picker.pick('mira', 'idle', speaker), undefined);
  assert.equal(
    picker.candidates('guest', 'greet', speaker).some((o) => o.key === 'only'),
    false,
  );
  for (const entries of [[''], ['同一句', '同一句'], ['字'.repeat(27)]]) {
    edited.banks.find((b) => b.key === 'common').lines.greet = entries;
    assert.throws(() => readLineCatalog(edited));
  }
});
test('药园选句只在目击、会面和无遮挡同时成立后发生，重复不触发', () => {
  const garden = createGarden();
  const a = { id: 'nico', x: 40, y: 40 },
    b = { id: 'vera', x: 50, y: 40 };
  const open = () => false;
  let calls = 0;
  const choose = () => {
    calls++;
    return '我刚看见旅人采了草。';
  };
  assert.equal(garden.exchange(a, b, open, choose), undefined);
  garden.picked({ id: 'herb', x: 40, y: 40 }, a, [a], open);
  assert.equal(
    garden.exchange(a, b, () => true, choose),
    undefined,
  );
  assert.equal(calls, 0);
  assert.match(garden.exchange(a, b, open, choose), /刚看见/);
  assert.equal(garden.exchange(a, b, open, choose), undefined);
  assert.equal(calls, 1);
});
test('隔离保存编辑、重载和版本冲突，正式文案资产不受影响', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'line-catalog-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'lines.json');
  copyFileSync('src/data/dialogues/resident-lines.json', file);
  const { config: previous } = await lineStore(null, file);
  assert.deepEqual(previous, residentLines);
  const config = structuredClone(previous);
  const bank = config.banks.find((b) => b.key === 'common');
  bank.lines.greet = ['又见面了！'];
  config.bindings.mira = { common: 100 };
  const send = () => lineStore(Readable.from([JSON.stringify({ previous, config })]), file);
  await send();
  const copy = (await lineStore(null, file)).config;
  assert.equal(createLinePicker(copy).pick('mira', 'greet', speaker).text, '又见面了！');
  await assert.rejects(send(), /其他窗口/);
});

test('正式居民逐人绑定专属、职业与人格，所有专属句都只向本人开放', async () => {
  const { roster, config } = await lineStore();
  const picker = createLinePicker(config);
  for (const { id } of roster) {
    const banks = config.banks.filter((b) => config.bindings[id]?.[b.key]);
    const personal = banks.find((b) => b.owner === id);
    assert.ok(personal && banks.some((b) => b.kind === 'job') && banks.some((b) => b.kind === 'personality'), id);
    assert.ok(Object.values(personal.lines).flat().length >= 100, id);
    for (const cue of Object.keys(personal.lines)) {
      assert.ok(picker.candidates(id, cue).some((o) => o.key === personal.key));
      assert.ok(!picker.candidates('visitor', cue).some((o) => o.key === personal.key));
    }
  }
});
test('记忆只在同一对象、正确轮次和有效期内参与选句，切场景清空', async () => {
  const { createSpeech } = await load('dialogue');
  const speech = createSpeech();
  speech.advance(0, 1);
  assert.deepEqual(speech.recall('a', 'b'), []);
  speech.remember('a', 'b', 'refused');
  assert.deepEqual(speech.recall('a', 'b'), ['busyBefore']);
  assert.deepEqual(speech.recall('b', 'a', true), ['freeNow']);
  assert.deepEqual(speech.recall('b', 'a'), []);
  assert.deepEqual(speech.recall('a', 'c'), []);
  speech.remember('a', 'b', 'interrupted');
  assert.deepEqual(speech.recall('a', 'b'), ['resume']);
  speech.remember('a', 'b', 'completed');
  assert.deepEqual(speech.recall('a', 'b', true), ['againReply']);
  assert.deepEqual(speech.recall('a', 'b'), ['again']);
  speech.advance(181, 1);
  assert.deepEqual(speech.recall('a', 'b'), []);
  speech.remember('a', 'b', 'completed');
  speech.advance(0, 2);
  assert.deepEqual(speech.recall('a', 'b'), []);
  assert.equal(speech.ambient('a'), false);
  speech.advance(5, 2);
  assert.equal(speech.ambient('a'), true);
  assert.equal(speech.ambient('b'), false);
  speech.advance(6, 2);
  assert.equal(speech.ambient('a'), false);
  assert.equal(speech.ambient('b'), true);
});
test('情境与常规文案按权重混选，阻止跨类型编造记忆或天气', () => {
  const picker = createLinePicker();
  const keys = (cue, ...extra) => picker.candidates('mira', cue, speaker, extra).map((o) => o.key);
  assert.ok(!keys('greet').includes('memory'));
  assert.ok(keys('greet', 'again').includes('memory'));
  assert.ok(keys('greet', 'again').includes('mira'));
  assert.ok(!keys('idle').includes('weather'));
  assert.ok(keys('idle', 'night').includes('weather'));
  for (const [key, cue] of [
    ['common', 'again'],
    ['memory', 'idle'],
    ['weather', 'witness'],
    ['mira', 'night'],
  ]) {
    const copy = structuredClone(residentLines);
    copy.banks.find((b) => b.key === key).lines[cue] = ['非法情境。'];
    assert.throws(() => readLineCatalog(copy), /不支持事件/);
  }
});

test('营业提示与普通闲聊同库时都能抽到，打烊句保持隔离', () => {
  const picker = createLinePicker();
  const cues = new Set();
  for (let i = 0; i < 200; i++) {
    const line = picker.pick('geln', 'idle', speaker, ['daylight', 'open']);
    if (line.bank === 'geln') cues.add(line.cue);
  }
  assert.deepEqual(cues, new Set(['idle', 'open']));
});
