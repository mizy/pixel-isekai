import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const base = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5279);
const dir = '.verify/cast/';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  for (const [width, height] of [
    [1360, 900],
    [680, 790],
  ]) {
    await p.setViewportSize({ width, height });
    for (const id of ['actor-roland', 'actor-mira', 'actor-hero-four', 'dress-wardrobe']) {
      await p.goto(base + '/' + id.split('-')[0] + '#' + id);
      const ready = () => p.waitForSelector('#big[data-ready="' + id + '"]');
      await ready();
      const before = await p.evaluate(() => JSON.stringify({ ...localStorage }));
      assert(!/撤销|还原|重做|保存|删除|另存|导出|更新角色/.test(await p.locator('#viewer').innerText()));
      assert.equal(await p.locator('.wardLibrary :is(input,button,select,[contenteditable])').count(), 0);
      const key = await p.inputValue('#wardrobeSet');
      await p.selectOption('#wardrobeSet', key === 'mira' ? 'rosa' : id === 'dress-wardrobe' ? 'mira' : 'bain');
      await p.selectOption('#clip', 'run');
      await p.selectOption('#direction', 'down');
      await p.selectOption('#wardrobe', 'reference');
      await p.getByRole('button', { name: '下一帧', exact: true }).click();
      assert.equal(await p.innerText('#pause'), '继续');
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await p.screenshot({ path: dir + id + '-' + width + '.png' });
      if (id === 'actor-roland') {
        await p.click('#practice');
        await p.waitForSelector('#arena:visible');
        await p.keyboard.down('d');
        await p.keyboard.press('j');
        await p.keyboard.up('d');
        await p.click('#practice');
      }
      await p.reload();
      await ready();
      assert.equal(await p.inputValue('#wardrobeSet'), key);
      assert.equal(await p.evaluate(() => JSON.stringify({ ...localStorage })), before);
      console.log(width, id, 'ok');
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
