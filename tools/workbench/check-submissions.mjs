// Exercise only isolated Studio previews, with disposable fixtures and no gameplay or saves.
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { studioFiles } from './studio-server.mjs';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
mkdirSync('.verify/workbench', { recursive: true });
const out = mkdtempSync(resolve('.verify/workbench/intake-'));
const dir = join(out, 'fixture');
mkdirSync(dir);
console.log(out);
const write = (file, data) => writeFileSync(join(dir, file), JSON.stringify(data));
const clip = {
  id: 'inspect',
  frames: 8,
  fps: 8,
  loop: false,
  base: 'idle',
  keys: [0, 4, 7].map((frame) => ({
    bone: 'near-sleeve',
    frame,
    x: 0,
    y: 0,
    angle: frame === 4 ? -44 : 0,
  })),
};
write('extra.json', { weapon: 'iron_sword', clips: [clip] });
mkdirSync(join(dir, 'edit'));
copyFileSync('public/assets/ai/portraits-hd/mira.png', join(dir, 'edit/test.png'));
write('edit/project.json', {
  width: 512,
  height: 512,
  chains: [],
  bones: { root: [null, 256, 256] },
  order: ['root'],
  parts: [{ id: 'face', bone: 'root', pivot: [256, 256], texture: 'test.png', width: 512, height: 512 }],
  clips: {
    wave: {
      duration: 800,
      tracks: {
        'root.x': [
          [0, 0],
          [400, 12],
          [800, 0],
        ],
      },
    },
  },
});
write('exit.json', {
  clips: [{ ...clip, id: 'death', keys: clip.keys.map((k) => ({ ...k, bone: 'body' })) }],
});
write('effect.json', { color: '#ffcc44', clips: [clip] });
write('quest.json', {
  minStage: 3,
  start: 'idle',
  steps: [
    { id: 'idle', text: '接取', next: { take: 'done' } },
    { id: 'done', text: '完成', next: {}, complete: true },
  ],
});
write('parts.json', { parts: { 5: [0, 0, 66, 90, 32, 71] } });
write('blade.json', { rect: [0, 0, 16, 56, 8, 49], tipLength: 47 });
copyFileSync('public/assets/ai/portraits-hd/mira.png', join(dir, 'test.png'));
const rows = [
  ['actor', 'roland', 'motions', 'extra.json'],
  ['actor', 'geln', 'motions', 'extra.json'],
  ['actor', 'cave_bat', 'creature', 'exit.json'],
  ['quest', 'sample', 'quest', 'quest.json'],
  ['skill', 'fire', 'effect', 'effect.json'],
  ['dress', 'silver-coat', 'garment', 'parts.json', { slot: 'coat', image: 'test.png' }],
  ['weapon', 'sample', 'weapon', 'blade.json', { base: 'iron_sword', image: 'test.png' }],
  ['scene', 'sample', 'image', undefined, { image: 'test.png' }],
].map(([factory, target, kind, file, attrs]) => ({
  factory,
  target,
  kind,
  file,
  ...attrs,
  name: '测试 ' + target,
  version: 'sample',
}));
const project = {
  factory: 'actor',
  target: 'mira',
  kind: 'project',
  name: '工程测试',
  version: 'v2',
  views: { down: 'edit', right: 'edit', up: 'edit', se: 'edit', ne: 'edit' },
};
write('studio.json', [...rows, project]);
const trace = JSON.parse(
  execFileSync(
    process.execPath,
    ['tools/workbench/review.mjs', 'quest', 'sample', 'stage=1', 'take', 'stage=3', 'at=idle', 'take', 'take'],
    { env: { ...process.env, STUDIO_CHAPTER_ONE: out }, encoding: 'utf8' },
  ),
);
assert.deepEqual(
  trace.trace.slice(1).map((r) => r.completed),
  [false, true, false],
);
const files = studioFiles(out);
const server = createServer(async (req, res) => {
  try {
    if (req.url === '/history') return res.end('[]');
    if (await files(req.url, res)) return;
    res.writeHead(404);
    res.end();
  } catch (e) {
    console.error(e);
    res.writeHead(500);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const host = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1250, height: 850 } });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const ready = async (key) => {
    await page
      .waitForFunction((key) => document.querySelector('#big')?.dataset.ready === key, key)
      .catch(async (e) => {
        throw Error(
          [
            key,
            await page.locator('#hint').textContent(),
            await page.locator('#status').textContent(),
            errors,
            e.message,
          ].join(' '),
        );
      });
  };
  async function preview(id, run) {
    console.log(id, run);
    await page.goto(host + '/' + id + '#' + run);
    await ready(run);
  }
  for (const r of rows) {
    const key = ['candidate', 'fixture', r.factory, r.target, r.version].join('/');
    await preview(r.factory, key);
    if (r.factory === 'actor') {
      const motion = r.target === 'cave_bat' ? 'death' : 'inspect';
      await page.selectOption('#clip', motion);
      await page.click('#practice');
      await page.click('#once');
      await page.waitForSelector('#stageCanvas[data-action="' + motion + '"]');
      await page.click('#practice');
    }
    if (r.factory === 'quest') {
      await page.getByText('执行', { exact: true }).click();
      assert.equal(await page.inputValue('#quest-step'), 'done');
    }
    if (r.factory === 'skill') await page.selectOption('#outcome', '2');
  }
  await preview('actor', 'candidate/fixture/actor/mira/v2');
  assert.equal(await page.locator('#direction option').count(), 9);
  await page.click('#practice');
  await page.click('#once');
  await page.waitForSelector('#stageCanvas[data-action=wave]');
  await page.click('#practice');
  for (const room of ['morningstar-smithy', 'morningstar-guild', 'moon-deer-tavern', 'star-tower']) {
    await preview('scene', 'scene-game-room-' + room);
    if (room === 'morningstar-smithy')
      await page.selectOption('#controls select:last-of-type >> nth=1', { index: 1 });
    await page.locator('#big').screenshot({ path: join(out, room + '.png') });
  }
  for (const id of ['mira', 'roland']) {
    await preview('actor', 'actor-' + id);
    assert.equal(await page.locator('#direction option').count(), 9);
    await page.locator('#big').screenshot({ path: join(out, id + '.png') });
    if (id === 'mira') {
      await page.selectOption('#compare', '1');
      await page.selectOption('#direction', 'se');
      await page.selectOption('#clip', 'walk');
      await page.waitForFunction(() => document.querySelector('#count').textContent.includes('右下'));
      await page.locator('#big').screenshot({ path: join(out, 'compare.png') });
    }
  }
  await preview('weapon', 'weapon-iron_sword');
  for (const label of ['接待员·米拉', '卫兵·罗兰']) {
    await page.selectOption('#wielder', { label });
    await page.selectOption('#clip', 'cut2');
    await page.locator('#big').screenshot({ path: join(out, label + '-sword.png') });
  }
  for (const id of [
    'rewrite',
    'jump_slash',
    'starlight',
    'gust',
    'crescent',
    'parry',
    'dodge',
    'frost',
    'stone',
  ]) {
    await preview('skill', 'skill-game-' + id);
    await page.selectOption('#aim', '7');
  }
  await preview('skill', 'skill-game-fire');
  for (const value of ['0', '1', '2']) {
    await page.selectOption('#outcome', value);
    await page.locator('#seek').evaluate((el) => {
      el.value = '410';
      el.dispatchEvent(new Event('input'));
    });
    await page.waitForTimeout(120);
    await page.locator('#big').screenshot({ path: join(out, 'fire' + value + '.png') });
  }
  await preview('quest', 'quest-game-pond');
  await page.getByText('推进', { exact: true }).click();
  assert.equal(await page.inputValue('#quest-step'), 'shore');
  await page.goto(host + '/map#assets');
  await page.waitForSelector('#big[data-ready]');
  await page.locator('#big').screenshot({ path: join(out, 'map.png') });
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await preview('actor', 'candidate/fixture/actor/roland/sample');
    await page.selectOption('#clip', 'inspect');
    await page.click('#practice');
    await page.click('#once');
    await page.waitForSelector('#stageCanvas[data-action=inspect]');
    await page.screenshot({ path: join(out, 'practice-' + width + '.png') });
    await page.click('#practice');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
