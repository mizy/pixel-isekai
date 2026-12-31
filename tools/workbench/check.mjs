import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
const out = mkdtempSync(resolve('.verify/workbench/check-'));
console.log(out);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1240, height: 1080 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('requestfailed', (r) => errors.push(r.url()));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  for (const url of [
    pathToFileURL(resolve(process.argv[2])).href,
    'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5219) + '/',
  ]) {
    await page.goto(url);
    await page.waitForSelector('.tile', { timeout: 4000 });
    assert.equal(await page.locator('.tile').count(), 9);
    await page.evaluate(async () => {
      await Promise.all(items.flatMap(images).map((im) => im.decode()));
    });
    await page.waitForTimeout(300);
    await page.screenshot({
      path: join(out, url.startsWith('file') ? 'gallery.png' : 'live.png'),
      fullPage: true,
    });
    for (let i = 0; i < 9; i++) {
      await page.locator('.tile').nth(i).click();
      await page.click('#pause');
      await page.waitForTimeout(60);
      assert(
        await page.evaluate(() =>
          document
            .querySelector('#big')
            .getContext('2d')
            .getImageData(0, 0, 540, 340)
            .data.some((v) => v > 0),
        ),
      );
      await page.click('#close');
    }
    await page.fill('#filter', '技能');
    assert.equal(await page.locator('.tile:visible').count(), 1);
    await page.fill('#filter', '');
  }
  await page.locator('.tile').nth(3).click();
  await page.selectOption('#value', 'fire');
  await page.click('#run');
  await page.waitForFunction(() => document.querySelector('#status').textContent.includes('已生成'), null, {
    timeout: 10000,
  });
  await page.selectOption('#history', { index: 1 });
  await page.waitForFunction(() => document.querySelector('#status').textContent === '历史快照');
  await page.click('#close');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.tile').first().click();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: join(out, 'mobile.png') });
  assert.deepEqual(errors, []);
  console.log('9 factories · offline + live · change, generate, history, mobile · clean');
} finally {
  await browser.close();
}
