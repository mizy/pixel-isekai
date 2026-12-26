import assert from 'node:assert/strict';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
let browser;
let reference;
async function verifyBattle(page) {
  const result = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugNewGame(1, true);
    g.debugWarp(200, 200);
    g.monsters = [];
    g.player.dir = 'right';
    const damage = [];
    const off = g.onFireHit((e) => damage.push(e.damage));
    for (let i = 0; i < 8; i++) {
      const m = g.debugSpawnMonster('goblin', 30, 0, 1);
      g.lockTarget = m;
      g.castFireball();
      for (let t = 0; t < 8; t++) g.updateProjectiles(1 / 60);
    }
    off();
    return {
      damage,
      items: g.items,
      quest: g.quest,
      experience: g.player.exp,
      pickups: g.pickups.map((p) => [p.kind, p.amount]),
    };
  });
  assert.equal(result.damage.length, 8);
  assert.equal(result.quest.totalKills, 8);
  if (reference) assert.deepEqual(result, reference);
  else reference = result;
}
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const mode of ['webgpu', 'missing', 'canvas']) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.on('console', (m) => {
      if (m.type() === 'error' || /ValidationError|while still bound|Error while parsing/.test(m.text()))
        errors.push(m.text());
    });
    await page.addInitScript((mode) => {
      if (mode === 'missing') Object.defineProperty(navigator, 'gpu', { value: undefined });
      if (mode !== 'webgpu') return;
      window.draws = 0;
      window.wave = false;
      const compile = GPUDevice.prototype.createShaderModule;
      GPUDevice.prototype.createShaderModule = function (config) {
        if (config.code.includes('ShockwaveUniforms')) window.wave = true;
        return compile.call(this, config);
      };
      const draw = GPURenderPassEncoder.prototype.draw;
      GPURenderPassEncoder.prototype.draw = function (...args) {
        if (args[0] === 4 && args[1] === 64) window.draws++;
        return draw.apply(this, args);
      };
      const requestDevice = GPUAdapter.prototype.requestDevice;
      GPUAdapter.prototype.requestDevice = async function (...args) {
        const device = await requestDevice.apply(this, args);
        window.testDevice = device;
        device.addEventListener('uncapturederror', (e) => console.error(e.error.message));
        return device;
      };
    }, mode);
    await page.goto(server.resolvedUrls.local[0] + (mode === 'canvas' ? '?renderer=canvas' : ''));
    await page.waitForFunction(() => window.__pixelIsekai);
    await page.evaluate(() => window.__pixelIsekai.game.debugNewGame(0, true));
    if (mode === 'webgpu') {
      await page
        .waitForFunction(() => document.body.dataset.renderer === 'webgpu', null, { timeout: 8000 })
        .catch((e) => {
          throw Error(errors.join('\n') || e.message);
        });
      for (const scene of ['world', 'dungeon', 'world']) {
        await page.evaluate((scene) => {
          const g = window.__pixelIsekai.game;
          if (scene === 'dungeon') g.debugEnterDungeon();
          else if (g.inDungeon) g.debugExitDungeon();
        }, scene);
        await page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        );
        assert.deepEqual(
          await page.evaluate(() => [
            window.__pixelIsekai.game.activeSceneId(),
            document.body.dataset.renderer,
          ]),
          [scene, 'webgpu'],
        );
      }
      await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.debugWarp(200, 200);
        g.monsters = [];
        g.player.dir = 'right';
        const m = g.debugSpawnMonster('goblin', 30, 0, 500);
        g.lockTarget = m;
        window.hits = 0;
        g.onFireHit(() => window.hits++);
        g.castFireball();
      });
      await page
        .waitForFunction(() => window.draws > 0, null, { timeout: 4500 })
        .catch((e) => {
          throw Error(errors.join('\n') || e.message);
        });
      assert.equal(await page.evaluate(() => window.hits), 1);
      assert.equal(await page.evaluate(() => window.wave), true);
      await verifyBattle(page);
      assert.equal(await page.evaluate(() => window.hits), 1);
      await page.evaluate(async () => {
        const g = window.__pixelIsekai.game;
        for (let i = 0; i < 32; i++) {
          g.debugCamera((i % 8) * 600, Math.floor(i / 8) * 700);
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        g.debugCameraClear();
      });
      assert.equal(await page.evaluate(() => document.body.dataset.renderer), 'webgpu');
      await page.evaluate(() => window.testDevice.destroy());
      await page.waitForFunction(() => document.body.dataset.renderer === 'canvas', null, { timeout: 4000 });
    } else {
      await page.waitForTimeout(1100);
      await verifyBattle(page);
    }
    assert.deepEqual(
      await page.evaluate(() => [
        document.body.dataset.renderer,
        document.querySelectorAll('canvas').length,
        window.__pixelIsekai.game.mode,
      ]),
      ['canvas', 1, 'play'],
    );
    if (mode === 'canvas') {
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      const save = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.backToTitle();
        return g.debugExportText(0);
      });
      assert.ok(save);
      await page.context().setOffline(true);
      await page.reload();
      await page.waitForFunction(() => window.__pixelIsekai);
      assert.equal(await page.evaluate(() => window.__pixelIsekai.game.debugExportText(0)), save);
      await page.context().setOffline(false);
    }
    await page.close();
    assert.deepEqual(errors, []);
    console.log('PASS renderer', mode);
  }
} finally {
  await browser?.close();
  await server.close();
}
