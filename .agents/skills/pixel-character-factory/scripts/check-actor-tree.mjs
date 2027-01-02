import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const out = '.verify/actor-plan/';
mkdirSync(out, { recursive: true });
const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5279);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 920 }, hasTouch: true });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  p.setDefaultTimeout(10000);
  const ready = (id) => p.waitForSelector('#big[data-ready="' + id + '"]');
  await p.goto(base + '/actor');
  await ready('actor-mira');
  const ids = await p.locator('[data-npc]').evaluateAll((nodes) => nodes.map((n) => n.dataset.npc));
  assert.equal(new Set(ids).size, 23);
  const query = p.locator('.actorRack input'),
    filter = p.locator('.actorRack select');
  const pick = (k) => p.locator('[data-part="' + k + '"]');
  const shot = () => p.locator('#big').evaluate((c) => c.toDataURL());
  await p.waitForSelector('[data-part="hair/mira"]:enabled');
  await p.screenshot({ path: out + 'desktop.png' });
  for (const id of ids) {
    await p.locator('[data-npc="' + id + '"]').click();
    await ready('actor-' + id);
    assert.equal(await p.inputValue('#wardrobeSet'), id);
    await p.waitForSelector('[data-part="hair/mira"]:enabled');
  }
  console.log('NPC', ids.length);
  await p.locator('#filter').fill('米拉');
  await p.locator('[data-npc="mira"]').click();
  await ready('actor-mira');
  await p.locator('#filter').fill('');
  for (const [tag, n] of [
    ['男', 68],
    ['女', 93],
    ['通用', 38],
    ['儿童', 7],
  ]) {
    await filter.selectOption({ label: tag });
    await query.fill('/');
    const buttons = p.locator('.wardPicker button[data-part]');
    assert.equal(await buttons.count(), n);
  }
  await filter.selectOption('全部');
  await p.waitForFunction(
    () => document.querySelectorAll('.wardPicker button[data-part]:enabled').length === 199,
  );
  await query.fill('栗色短发');
  await p.selectOption('#direction', 'down');
  await p.selectOption('#clip', 'idle');
  await p.click('#pause');
  await p.waitForTimeout(160);
  const original = await shot();
  await pick('hair/bob').click();
  await p.waitForTimeout(160);
  assert.notEqual(await shot(), original, '换发后画布不变');
  assert.equal(await p.inputValue('#wardrobeSet'), 'custom');
  assert.equal(await p.inputValue('#direction'), 'down');
  await p.getByRole('button', { name: '撤销', exact: true }).click();
  await p.waitForTimeout(160);
  assert.equal(await p.inputValue('#wardrobeSet'), 'mira');
  assert((await shot()) === original, '撤销后原配画面不一致');
  await pick('hair/bob').click();
  await query.fill('不存在的部件');
  assert.equal(await p.locator('.rackItem').count(), 0);
  await query.fill('hair/bob');
  await p.locator('#library [data-key=hero]').click();
  await ready('actor-hero-four');
  assert.equal(await p.inputValue('#wardrobeSet'), 'hero-four');
  assert.equal(await query.inputValue(), 'hair/bob');
  assert.equal(await pick('hair/bob').getAttribute('aria-pressed'), 'false');
  for (const [width, height] of [
    [778, 790],
    [844, 390],
    [568, 320],
  ]) {
    await p.setViewportSize({ width, height });
    const buttons = p.locator('main>.line .actorDrawer:visible');
    assert.equal(await buttons.count(), 2);
    assert(await p.evaluate(() => {
      const canvas = document.querySelector('#big').getBoundingClientRect();
      const stage = document.querySelector('#stage').getBoundingClientRect();
      return document.documentElement.scrollHeight <= innerHeight && canvas.height > 0 &&
        canvas.height <= stage.height + 1 && canvas.width <= stage.width + 1 &&
        document.querySelector('#controls').getBoundingClientRect().bottom <= innerHeight;
    }), '预览与操作区应同屏完整可见');
    await buttons.first().tap();
    assert(await p.locator('#space > aside').isVisible());
    assert(await p.locator('.actorRack').isHidden());
    await p.locator('#filter').fill('roland');
    await p.locator('[data-npc=roland]').tap();
    await ready('actor-roland');
    assert(await p.locator('#space > aside').isHidden());
    await buttons.last().tap();
    await query.fill('hair/bob');
    await p.screenshot({ path: out + 'trees-' + width + '.png' });
    await pick('hair/bob').tap();
    assert(await p.locator('.actorRack').isHidden());
    assert.equal(await p.inputValue('#wardrobeSet'), 'custom');
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.screenshot({ path: out + 'preview-' + width + '.png' });
  }
  await p.goto(base + '/actor#resident-t0-fit');
  await ready('resident-t0-fit');
  assert.deepEqual(errors, []);
  console.log('all 199 choices, gender filters, live change, switching, touch and candidate links OK');
} finally {
  await browser.close();
}
