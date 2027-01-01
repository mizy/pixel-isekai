import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const root = 'http://127.0.0.1:'+(process.env.STUDIO_PORT||5219),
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
    let game;
    const ready = async () => {
      const iframe=await p.waitForSelector('#session iframe');
      game=await iframe.contentFrame();
      await game.waitForFunction(() => !!window.__pixelIsekai, null, { timeout: 45000 });
    };
    const at = (checkpoint) =>
      game.waitForFunction((c) => window.__pixelIsekai.trial.read().checkpoint === c, checkpoint, {
        timeout: 12000,
      });
    await p.goto(root+'/weapon');
    await p.tap('header a[href="/review#opening"]');
    await p.waitForSelector('#grid a');
    await p.evaluate(() => localStorage.setItem('review-sentinel', 'keep'));
    const storage = () => p.evaluate(() => JSON.stringify({ ...localStorage }));
    const initial = await storage();
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          Array.from(document.querySelectorAll('.review button,.review a')).filter(b=>b.getClientRects().length).every(
            (b) => b.getBoundingClientRect().height >= 44,
          ),
      ),
    );
    assert.equal(await p.evaluate(()=>scrollY),0);
    await snap('menu');
    await p.tap('#start');
    await ready();
    await at('transition');
    await at('street');
    await game.waitForFunction(() => window.__pixelIsekai.trial.read().sceneSeconds > 3);
    await snap('fall');
    await p.goBack();
    await p.tap('[href="#pockets"]');
    await ready();
    await at('pockets');
    await snap('pockets');
    await p.touchscreen.tap(width / 2, height * 0.86);
    await at('seam');
    assert(!(await game.evaluate(() => window.__pixelIsekai.trial.read().pages.includes('wet_bridge'))));
    await p.tap('#again');
    await ready();
    await at('pockets');
    await p.reload();
    await ready();
    await at('pockets');
    assert(!(await game.evaluate(() => window.__pixelIsekai.trial.read().pages.includes('wet_bridge'))));
    await p.keyboard.press('F2');
    await p.tap('button:has-text("主线任务")');
    await p.tap('[href="#gear"]');
    await ready();
    assert.equal(await game.evaluate(() => window.__pixelIsekai.trial.read().quest.stage), 1);
    await snap('gear');
    await p.tap('#leave');
    await p.waitForSelector('#grid a[href="#gear"]');
    assert.equal(new URL(p.url()).hash,'#main');
    assert.equal(await storage(), initial);
    assert.deepEqual(errors, []);
    console.log(width, 'passed');
    await p.close();
  }
} finally {
  await browser.close();
}
