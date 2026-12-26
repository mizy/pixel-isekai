import assert from 'node:assert/strict';

// Break only the secondary HUD or one real WebGPU draw. The game, save and
// retry must remain usable, including after a rejected first frame.
export async function verifyDisplayFailures(browser, base) {
  for (const fault of ['missing', 'hud', 'first', 'running']) {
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
        if (fault === 'missing') {
          Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true });
          window.testFault.injected = true;
          return;
        }
        if (fault === 'hud') {
          const get = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (...args) {
            if (!window.testFault.injected && this.id === 'game-hud-overlay' && args[0] === '2d') {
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
      await page.waitForSelector('body[data-renderer=none][data-renderer-failure]');
      await page.waitForSelector('#retry:visible');
      assert.equal(await page.locator('#app canvas').count(), 0);
      assert.match(await page.locator('#status').textContent(), /WebGPU/);
      const reason = await page.evaluate(() => document.body.dataset.rendererFailure);
      assert.equal(reason, { missing: 'capability', first: 'first-frame', running: 'render', hud: 'hud' }[fault]);
      if (fault === 'missing') await page.evaluate(() => { delete navigator.gpu; });
      await page.click('#retry');
      await page.waitForSelector('body[data-ready][data-renderer=webgpu]');
      await page.waitForFunction(() => window.__pixelIsekai);
      const start = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.debugNewGame(0, true);
        return { x: g.player.x };
      });
      await page.keyboard.down('d');
      await page.waitForFunction((x) => window.__pixelIsekai.game.player.x > x + 2, start.x, {
        timeout: 3000,
      });
      await page.keyboard.up('d');
      assert.deepEqual(errors, []);
      console.log('PASS WebGPU retry after', fault, 'failure');
    } finally {
      await page.close();
    }
  }
}

export async function verifyCombatFailures(browser, base) {
  const page = await browser.newPage();
  try {
    await page.goto(base);
    await page.waitForSelector('body[data-ready][data-renderer=webgpu]');
    const result = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.debugNewGame(0, true);
      const kills = [false, true].map((fail) => {
        const monster = g.debugSpawnMonster('slime', 40, 0, 1);
        const audio = g.audio;
        const xp = g.player.exp;
        try {
          if (fail) g.audio = { play() { throw Error('injected audio failure'); } };
          g.damageMonster(monster, monster.hp, 'fire');
          g.damageMonster(monster, 1, 'fire');
          return [monster.hp, monster.dead, g.player.exp - xp];
        } finally {
          g.audio = audio;
        }
      });
      while (g.entities.projectileCount() < 1024) {
        g.flight.append(g.entities.projectile({
          x: 4, y: 6, vx: 30, vy: 0, life: 1, trail: .2, owner: 'player', kind: 'fireball',
        }));
      }
      const mp = g.player.mp;
      g.castFireball();
      return { kills, count: g.entities.projectileCount(), spent: mp - g.player.mp };
    });
    assert.deepEqual(result, { kills: [[0, true, 10], [0, true, 10]], count: 1024, spent: 0 });
  } finally {
    await page.close();
  }
}
