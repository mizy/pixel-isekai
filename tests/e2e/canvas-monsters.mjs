import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

export async function verifySoftwareDungeon(url) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-accelerated-2d-canvas'] });
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url + '?renderer=canvas');
    await page.waitForFunction(() => window.__pixelIsekai);
    const proof = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.debugNewGame(0, true);
      g.debugEnterDungeon();
      const ctx = g.ctx;
      if (ctx.canvas.isConnected || document.body.dataset.renderer !== 'webgpu') throw Error('Unexpected display');
      const boss = g.dungeon.boss;
      let filtered = 0;
      const surfaces = new Set();
      const proto = CanvasRenderingContext2D.prototype;
      const fill = proto.fillRect;
      const draw = proto.drawImage;
      proto.fillRect = function (...args) {
        if (this.filter !== 'none') filtered++;
        return fill.apply(this, args);
      };
      proto.drawImage = function (image, ...args) {
        if (this.filter !== 'none') {
          if (this === ctx) filtered++;
          else {
            surfaces.add(this.canvas);
            surfaces.add(image);
          }
        }
        return draw.call(this, image, ...args);
      };
      function frame(flash, warning) {
        g.entities.monsterActions(boss).receiveHit({ flashT: flash, hurtT: 0, crit: false });
        if (!g.entities.monsterActions(boss).bossActions().telegraph(warning)) throw Error("Warning rejected");
        const start = performance.now();
        g.renderDungeon(ctx, false);
        ctx.getImageData(0, 0, 1, 1);
        return performance.now() - start;
      }
      try {
        const timings = [frame(0, 0), frame(0.1, 0), frame(0, 0.2), frame(0, 0)];
        const widths = [...surfaces].map(c => c.width);
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
        return { filtered, timings, widths, released: [...surfaces].every(c => c.width === 0), kind: boss.kind };
      } finally {
        proto.fillRect = fill;
        proto.drawImage = draw;
      }
    });
    assert.equal(proof.kind, 'goblin_king');
    assert.equal(proof.filtered, 0, 'avoid per-span or full-scene filters');
    assert.equal(proof.widths.length, 2, 'reuse both scratch surfaces across enemies and frames');
    assert.ok(proof.widths.every(w => w > 0 && w <= 300));
    assert.ok(proof.released, 'release both surfaces with the asset lease');
    assert.deepEqual(errors, []);
    console.log('PASS detached dungeon rasterization with WebGPU display', proof);
  } finally {
    await browser.close();
  }
}
