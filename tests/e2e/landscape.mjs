import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { tapPanel } from '../../scripts/verify/panelPoint.mjs';

const dir = '.verify/wide';
await mkdir(dir, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2,
  });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('requestfailed', r => errors.push(r.url()));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
  const shot = name => page.screenshot({ path: dir + '/' + name + '.png', scale: 'css' });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForSelector('body[data-ready="1"]');
  await shot('title');
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugNewGame(2,true);
    g.debugPlay();
    g.fadeIn = 0;
  });
  async function measure(width, height, name) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(([w,h]) => {
      const g = window.__pixelIsekai.game;
      return ['#game-canvas-webgpu','#game-hud-overlay'].every(id => {
        const r = document.querySelector(id)?.getBoundingClientRect();
        return r && r.x === 0 && r.y === 0 && r.width === w && r.height === h;
      }) && Math.abs(g.viewW * h / g.viewH - w) < 1;
    }, [width,height], {timeout: 6000});
    const state = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      const c = document.querySelector('#game-canvas-webgpu');
      const {viewport} = g.sceneSnapshot();
      return [viewport.width,viewport.height,c.width,c.height,g.renderScale,g.portrait];
    });
    console.log(name,state);
    const [w,h,bw,bh,k,portrait] = state;
    assert.equal(portrait,height>width);
    assert.ok(Math.max(bw,bh)<=2880);
    if (!portrait) {
      assert.ok(w>=479.99 && h>=269.99);
      assert.ok(Math.abs(w*k-bw)<0.01 && Math.abs(h*k-bh)<0.01);
    }
    await shot(name);
  }
  for (const [w,h] of [[844,390],[568,320],[1024,768],[390,844],[932,430],[896,384],[844,390]]) {
    await measure(w,h,'world-'+w);
  }
  {
        await page.locator('.tbtn.pause').tap();
        await page.waitForSelector('body[data-game-mode="pause"]');
        await tapPanel(page,await page.locator('canvas').first().boundingBox(),180,59);
      }
  await page.waitForSelector('body[data-game-mode="panel"]');
  await shot('bag');
  const box = await page.locator('#game-canvas-webgpu').boundingBox();
  await tapPanel(page,box,166,26);
  await page.waitForFunction(() => window.__pixelIsekai.game.panelTab===2);
  await page.keyboard.press('b');
  await page.waitForSelector('body[data-game-mode="play"]');
  await page.evaluate(() => window.__pixelIsekai.game.debugEnterDungeon());
  await page.waitForFunction(() => window.__pixelIsekai.game.inDungeon && !window.__pixelIsekai.game.fadeIn);
  await measure(844,390,'dungeon');
  await measure(1024,768,'dungeon-tablet');
  await page.evaluate(() => window.__pixelIsekai.game.debugExitDungeon());
  await page.waitForFunction(() => !window.__pixelIsekai.game.inDungeon && !window.__pixelIsekai.game.fadeIn);
  await page.addStyleTag({content:'body.touch:not(.portrait) #app {padding:0 48px 21px 48px}'});
  await measure(844,390,'notch');
  assert.deepEqual(errors,[]);
  console.log('errors',errors);
} finally {
  await browser.close();
  await server.close();
}
