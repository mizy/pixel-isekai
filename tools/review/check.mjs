import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const root = 'http://127.0.0.1:5220',
  out = '.verify/review';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    const p = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    p.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text());
        console.error(m.text());
      }
    });
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    p.on('requestfailed', (r) => {
      if (!r.failure()?.errorText.includes('ERR_ABORTED')) errors.push(r.url());
    });
    const snap = (name) => p.screenshot({ path: out + '/' + name + '-' + width + '.png' });
    const ready = () => p.waitForFunction(() => !!window.__pixelIsekai, null, { timeout: 45000 });
    const at = (checkpoint) =>
      p.waitForFunction((c) => window.__pixelIsekai.trial.read().checkpoint === c, checkpoint, {
        timeout: 12000,
      });
    await p.goto(root + '/tools/review/');
    await p.waitForSelector('section a');
    await p.evaluate(() => localStorage.setItem('review-sentinel', 'keep'));
    const storage = () => p.evaluate(() => JSON.stringify({ ...localStorage }));
    const initial = await storage();
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          Array.from(document.querySelectorAll('button,a')).every(
            (b) => b.getBoundingClientRect().height >= 44,
          ),
      ),
    );
    await snap('menu');
    await p.tap('#start');
    await ready();
    await at('transition');
    await at('fall');
    await p.waitForFunction(() => window.__pixelIsekai.trial.read().sceneSeconds > 3);
    await snap('fall');
    await p.goBack();
    await p.tap('[href="/?at=bridge"]');
    await ready();
    await at('bridge');
    await snap('bridge');
    await p.touchscreen.tap(width / 2, height * 0.86);
    await at('after');
    assert(await p.evaluate(() => window.__pixelIsekai.trial.read().pages.includes('wet_bridge')));
    await p.reload();
    await ready();
    await at('bridge');
    assert(!(await p.evaluate(() => window.__pixelIsekai.trial.read().pages.includes('wet_bridge'))));
    await p.keyboard.press('F2');
    await p.tap('button:has-text("主线任务")');
    await p.tap('[href="/?at=gear"]');
    await ready();
    assert.equal(await p.evaluate(() => window.__pixelIsekai.trial.read().quest.stage), 1);
    await snap('gear');
    assert.equal(await storage(), initial);
    assert.deepEqual(errors, []);
    console.log(width, 'passed');
    await p.close();
  }
} finally {
  await browser.close();
}
