import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { catalog, asset } from './catalog.mjs';
import { history } from './run.mjs';
const out = mkdtempSync(resolve('.verify/workbench/check-'));
console.log(out);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('requestfailed', (r) => errors.push(r.url()));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.on('request', (r) => {
    if (/\/result\/|\.mp4|\.webm|\/output.json/.test(r.url())) errors.push(r.url());
  });
  const local = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5219);
  const offline = pathToFileURL(resolve(process.argv[2])).href;
  const ready = async (run) => {
    await page.waitForFunction(
      (run) => {
        const c = document.querySelector('#big');
        return c?.dataset.ready && (!run || run === c.dataset.ready);
      },
      run,
      { timeout: 8000 },
    );
    assert(
      await page.evaluate(() =>
        document
          .querySelector('#big')
          .getContext('2d')
          .getImageData(0, 0, 1080, 680)
          .data.some((v, i) => i % 4 === 3 && v > 0),
      ),
    );
  };
  for (const base of [offline, local]) {
    const file = base === offline;
    await page.goto(base);
    await page.waitForSelector('.tile', { timeout: 8000 });
    assert.equal(await page.locator('.tile').count(), 9);
    await page.fill('#filter', '技能');
    assert.equal(await page.locator('.tile:visible').count(), 1);
    await page.fill('#filter', '');
    await page.screenshot({ path: join(out, file ? 'offline.png' : 'home.png') });
    for (const f of catalog) {
      await page.goto(base + (file ? '#' : '/') + f.id);
      await page.waitForFunction((s) => document.querySelector('h1').textContent === s, f.label + '工厂', {
        timeout: 8000,
      });
      await ready();
      if (file) {
        assert(await page.locator('#run').isHidden());
        if (f.id === 'actor') {
          await page.click('#practice');
          await page.waitForSelector('#stageCanvas[data-action]');
          assert.equal(page.frames().length, 1);
          await page.click('#practice');
        }
      } else {
        const candidates = history().filter((r) => r.id === f.id);
        if (f.id === 'actor')
          assert.equal(
            await page.locator('#library button').count(),
            new Set(candidates.filter((r) => r.ok).map((r) => asset(r).key)).size,
          );
        else assert.equal(await page.locator('#runs button').count(), candidates.length);
        for (const r of candidates.filter((r) => r.ok)) {
          if (f.id === 'actor' && !(await page.locator('#history option[value="' + r.run + '"]').count())) {
            await page.selectOption('#value', r.value);
            await ready();
          }
          await page.selectOption('#history', r.run);
          await ready(r.run);
        }
      }
      if (await page.locator('#pause').isVisible()) {
        await page.click('#pause');
        await page.locator('#seek').fill('670');
        assert.equal(await page.locator('#pause').innerText(), '继续');
      }
      const select = page.locator('#controls select').first();
      if (await select.count()) await select.selectOption({ index: 1 });
      if (f.id === 'quest') await page.locator('#controls button').first().click();
      if (f.id === 'scene') await page.locator('#big').click();
      await page.waitForTimeout(100);
      await ready();
      if (!file) await page.screenshot({ path: join(out, f.id + '.png') });
      console.log(file ? 'offline' : 'live', f.id);
    }
  }
  await page.goto(local + '/skill');
  await ready();
  await page.selectOption('#value', 'fire');
  await page.click('#run');
  await page.waitForFunction(() => document.querySelector('#status').textContent.includes('已生成'), null, {
    timeout: 15000,
  });
  await ready();
  await page.selectOption('#history', { index: 1 });
  await ready(await page.locator('#history').inputValue());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(local + '/actor');
  await ready();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: join(out, 'mobile.png'), fullPage: true });
  assert.deepEqual(errors, []);
  console.log('9 factories · offline + live · all candidates · generate · mobile · clean');
} finally {
  await browser.close();
}
