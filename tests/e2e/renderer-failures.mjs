import assert from 'node:assert/strict';

// Break only the secondary HUD or one real WebGPU draw. The game, save and
// primary Canvas must remain usable, including after a rejected first frame.
export async function verifyDisplayFailures(browser, base) {
  for (const fault of ['hud', 'first', 'running']) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    try {
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      page.on('requestfailed', (req) => errors.push(req.url()));
      page.on('response', (res) => {
        if (res.status() >= 400) errors.push(res.url());
      });
      await page.addInitScript((fault) => {
        window.testFault = { injected: false, presented: false };
        if (fault === 'hud') {
          const get = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (...args) {
            if (this.id === 'game-hud-overlay' && args[0] === '2d') {
              window.testFault.injected = true;
              return null;
            }
            return get.apply(this, args);
          };
          return;
        }
        const observed = window.testFault;
        const stack = new WeakMap();
        const push = GPUDevice.prototype.pushErrorScope;
        const pop = GPUDevice.prototype.popErrorScope;
        const submit = GPUQueue.prototype.submit;
        GPUDevice.prototype.pushErrorScope = function (filter) {
          const scopes = stack.get(this.queue) ?? { device: this, filters: [] };
          stack.set(this.queue, scopes);
          scopes.filters.push(filter);
          return push.call(this, filter);
        };
        GPUDevice.prototype.popErrorScope = function () {
          stack.get(this.queue)?.filters.pop();
          return pop.call(this);
        };
        GPUQueue.prototype.submit = function (...args) {
          const scopes = stack.get(this);
          const ready = document.body.dataset.renderer === 'webgpu';
          if (ready) observed.presented = true;
          if (
            !observed.injected &&
            ready === (fault === 'running') &&
            scopes?.filters.slice(-3).join() === 'internal,out-of-memory,validation'
          ) {
            observed.injected = true;
            // Invalid usage signals GPUValidationError asynchronously through the active error scope.
            scopes.device.createBuffer({ size: 4, usage: 0 }).destroy();
          }
          return submit.apply(this, args);
        };
      }, fault);
      await page.goto(base);
      await page.waitForFunction(() => window.__pixelIsekai);
      await page.evaluate(() => window.__pixelIsekai.game.debugNewGame(0, true));
      await page.waitForFunction(
        () =>
          window.testFault.injected &&
          document.body.dataset.rendererFailure &&
          document.body.dataset.renderer === 'canvas',
        null,
        { timeout: 15000 },
      );
      await page.waitForSelector('#game-canvas-webgpu', { state: 'detached' });
      assert.equal(await page.locator('#game-hud-overlay').count(), 0);
      assert.ok(await page.locator('#game-canvas').isVisible());
      const start = await page.evaluate(() => ({
        x: window.__pixelIsekai.game.player.x,
        mode: document.body.dataset.gameMode,
        reason: document.body.dataset.rendererFailure,
        presented: window.testFault.presented,
      }));
      assert.equal(start.mode, 'play');
      if (fault === 'hud') assert.equal(start.reason, 'hud');
      else {
        assert.equal(start.reason, fault === 'first' ? 'first-frame' : 'render');
        assert.equal(start.presented, fault === 'running');
      }
      await page.keyboard.down('d');
      await page.waitForFunction((x) => window.__pixelIsekai.game.player.x > x + 2, start.x, {
        timeout: 3000,
      });
      await page.keyboard.up('d');
      assert.deepEqual(errors, []);
      console.log('PASS playable Canvas after', fault, 'failure');
    } finally {
      await page.close();
    }
  }
}
