import { verifyFirstImpact } from './first-impact.mjs';
import { verifySoftwareDungeon } from './canvas-monsters.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { observeLights } from '../visual/light-passes.mjs';
import { verifyCombatFailures, verifyDisplayFailures } from './renderer-failures.mjs';
import assert from 'node:assert/strict';
import { preview } from 'vite';
import { chromium } from 'playwright-core';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
// Inspect the actual resources passed to the browser queue. CPU frame selection
// alone cannot establish that the active backend displayed the procedural art.
async function verifyMonsterUploads(page) {
  const proof = await page.evaluate(async () => {
    const g = window.__pixelIsekai.game;
    const resolve = g.monsterFrame;
    const copy = GPUQueue.prototype.copyExternalImageToTexture;
    const kinds = new WeakMap();
    const uploads = new Set();
    const seen = new Map();
    let reused = 0;
    g.monsterFrame = (selection) => {
      const canvas = resolve(selection);
      if (!canvas) throw Error('Missing frame ' + selection.key);
      if (canvas.width >= 480 || canvas.height >= 270) throw Error('Unexpected full surface upload');
      kinds.set(canvas, selection.kind);
      if (seen.get(selection.key) === canvas) reused++;
      seen.set(selection.key, canvas);
      return canvas;
    };
    GPUQueue.prototype.copyExternalImageToTexture = function (input, ...rest) {
      const kind = kinds.get(input.source);
      if (kind) uploads.add(kind);
      return copy.call(this, input, ...rest);
    };
    try {
      g.debugSpawnMonster('eraser', -60, 0, 500);
      const king = g.debugSpawnMonster('goblin_king', 70, 0, 500);
      g.entities.monsterActions(king).receiveHit({ flashT: 0.25, hurtT: 0, crit: false });
      for (let i = 0; i < 20; i++) await new Promise((resolveFrame) => requestAnimationFrame(resolveFrame));
      return { kinds: [...uploads].sort(), reused: reused > 0, backend: document.body.dataset.renderer };
    } finally {
      g.monsterFrame = resolve;
      GPUQueue.prototype.copyExternalImageToTexture = copy;
      g.debugNewGame(0, true);
    }
  });
  assert.deepEqual(proof, { kinds: ['eraser', 'goblin_king'], reused: true, backend: 'webgpu' });
}
async function verifyAnimatedScenery(page) {
  const result = await page.evaluate(() => {
    const world = window.__pixelIsekai.game.world;
    // Sample the production terrain painter without creating a map-sized canvas.
    const terrain = time => {
      const tracks = { water: [], grass: [], reeds: [] };
      const context = {
        fillStyle: '',
        fillRect(x, y, w, h) {
          const channel = { '#56aeda': 'water', '#2078a5': 'water', '#a9c554': 'grass', '#d8ae57': 'reeds' }[this.fillStyle];
          if (channel) tracks[channel].push(x, y, w, h);
        },
      };
      world.drawMotion(context, 0, 0, time, false, 4096, 4096);
      return tracks;
    };
    const start = terrain(0), paused = terrain(0.05), moved = terrain(0.5);
    for (const key of Object.keys(start)) {
      const same = sample => JSON.stringify(start[key]) === JSON.stringify(sample[key]);
      if (!start[key].length || !same(paused) || same(moved)) throw Error('Terrain motion ' + key);
    }
    return [['wheel', 154, 174], ['laundry', 168, 138]].map(([motion, x, y]) => {
      const frame = (time, low = false) =>
        world.visibleDecorations(x * 16 - 80, y * 16 - 96, 200, 140, [], time, low)
          .find(item => item.motion === motion)?.source;
      const first = frame(0);
      if (!first) throw Error('Missing scenery ' + motion);
      const next = frame(0.5);
      const reused = first === frame(0.1) && first === frame(0.125, true) && first === frame(8);
      const changed = first !== next && first.toDataURL() !== next.toDataURL();
      world.clearDecorationFrames();
      return { motion, reused, changed, released: first !== frame(0) };
    });
  });
  assert.deepEqual(result, ['wheel', 'laundry'].map(motion =>
    ({ motion, reused: true, changed: true, released: true })));
  console.log('PASS water, grass, reeds, moving mill and laundry, frame reuse and release');
}

let browser;
let reference;
let preparedWorlds = 0;
let preparedRoutes = 0;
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
      g.actions.lock(m);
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
  for (const mode of ['webgpu', 'no-worker', 'legacy-query', 'spark-failure', 'battle-failure', 'no-impacts']) {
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
    if (mode === 'webgpu' || mode === 'no-impacts') await page.addInitScript(observeLights);
    await page.addInitScript((mode) => {
      if (mode === 'no-worker') {
        Object.defineProperty(window, 'Worker', { value: undefined });
      }
      if (mode === 'battle-failure') {
        const create = GPUDevice.prototype.createRenderPipelineAsync;
        GPUDevice.prototype.createRenderPipelineAsync = function (desc) {
          if (desc.label === 'Battle particles') {
            window.battleRejected = true;
            return Promise.reject(Error('test: unsupported particle batch'));
          }
          return create.call(this, desc);
        };
      }
      window.markerRects = 0;
      const fill = CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect = function (...args) {
        if (this.fillStyle === '#fb12ae') window.markerRects++;
        return fill.apply(this, args);
      };
      if (mode === 'spark-failure') {
        const create = GPUDevice.prototype.createComputePipelineAsync;
        GPUDevice.prototype.createComputePipelineAsync = function (desc) {
          if (desc.label === 'Fire impact simulation') {
            window.sparkRejected = true;
            return Promise.reject(Error('test: unsupported impact kernel'));
          }
          return create.call(this, desc);
        };
      }
      if (mode !== 'webgpu') return;
      window.draws = 0;
      window.glows = 0;
      window.wave = false;
      const compile = GPUDevice.prototype.createShaderModule;
      GPUDevice.prototype.createShaderModule = function (config) {
        if (config.code.includes('ShockwaveUniforms')) window.wave = true;
        if (config.label === 'Projectile bounds') window.sharedCompute = this === window.testDevice;
        if (config.code.includes('view.night')) window.nightKernel = true;
        return compile.call(this, config);
      };
      const draw = GPURenderPassEncoder.prototype.draw;
      GPURenderPassEncoder.prototype.draw = function (...args) {
        if (args[0] === 4 && args[1] === 64) window.draws++;
        if (args[0] === 4 && [34, 44].includes(args[1])) window.glows++;
        return draw.apply(this, args);
      };
      const requestDevice = GPUAdapter.prototype.requestDevice;
      const configure = GPUCanvasContext.prototype.configure;
      GPUCanvasContext.prototype.configure = function (config) {
        window.testDevice = config.device;
        return configure.call(this, config);
      };
      window.deviceRequests = 0;
      GPUAdapter.prototype.requestDevice = async function (...args) {
        window.deviceRequests++;
        const device = await requestDevice.apply(this, args);
        device.addEventListener('uncapturederror', (e) => console.error(e.error.message));
        return device;
      };
    }, mode);
    await page.goto(server.resolvedUrls.local[0] + (mode === 'legacy-query' ? '?renderer=canvas' : mode === 'no-impacts' ? '?impacts=off' : ''));
    await page.waitForFunction(() => window.__pixelIsekai);
    const generation = await page.evaluate(() => window.__pixelIsekai.terrainBackend);
    if (mode === 'no-worker') assert.equal(generation, 'cpu');
    else if (generation === 'worker') preparedWorlds++;
    else assert.equal(generation, 'cpu');
    await page.evaluate(() => window.__pixelIsekai.game.debugNewGame(0, true));
    if (mode === 'no-impacts') {
      await page.waitForFunction(() => document.body.dataset.renderer === 'webgpu');
      await verifyBattle(page);
      await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.burst(g.player.x, g.player.y, '#fb12ae', 12);
      });
      await page.waitForFunction(() => window.__pixelIsekai.game.simTick > 12);
      assert.deepEqual(await page.evaluate(() => [
        window.__pixelIsekai.game.suppressImpacts, window.battleDraws, window.markerRects,
        window.__pixelIsekai.diagnostics().subscriptions, document.body.dataset.renderer,
      ]), [true, 0, 0, 0, 'webgpu']);
      await page.close();
      assert.deepEqual(errors, []);
      console.log('PASS disabled impacts retain combat rewards with no particle draws or hit subscription');
      continue;
    }
    if (mode === 'battle-failure') {
      await page.waitForFunction(() => window.battleRejected && document.body.dataset.renderer === 'webgpu');
      await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.burst(g.player.x, g.player.y, '#fb12ae', 12);
      });
      const tick = await page.evaluate(() => window.__pixelIsekai.game.simTick);
      await page.waitForFunction(t => window.__pixelIsekai.game.simTick > t + 12, tick);
      assert.equal(await page.evaluate(() => window.markerRects), 0);
      await verifyBattle(page);
      assert.equal(await page.evaluate(() => document.body.dataset.renderer), 'webgpu');
      await page.close();
      assert.deepEqual(errors, []);
      console.log('PASS rejected particle pipeline retains WebGPU combat without drawing particles on Canvas');
      continue;
    }
    if (mode === 'spark-failure') {
      await page.waitForFunction(() => window.sparkRejected && document.body.dataset.renderer === 'webgpu',
        null, { timeout: 8000 });
      await verifyBattle(page);
      await page.waitForFunction(() => window.__pixelIsekai.game.simTick > 10);
      assert.equal(await page.evaluate(() => document.body.dataset.renderer), 'webgpu');
      await page.close();
      assert.deepEqual(errors, []);
      console.log('PASS spark failure retains WebGPU world and combat parity');
      continue;
    }
    if (mode === 'webgpu') {
      await page
        .waitForFunction(() => document.body.dataset.renderer === 'webgpu', null, { timeout: 8000 })
        .catch((e) => {
          throw Error(errors.join('\n') || e.message);
        });
      await verifyMonsterUploads(page);
      await verifyAnimatedScenery(page);
      for (const scene of ['world', 'dungeon', 'world']) {
        await page.evaluate((scene) => {
          const g = window.__pixelIsekai.game;
          if (scene === 'dungeon') g.debugEnterDungeon();
          else if (g.inDungeon) g.debugExitDungeon();
          window.battleDraws = 0;
          g.burst(g.player.x, g.player.y, '#fb12ae', 12);
        }, scene);
        await page.waitForFunction(() => window.battleDraws > 0, null, { timeout: 5000 });
        assert.equal(await page.evaluate(() => window.markerRects), 0);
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
        g.hours = 23;
        g.debugWarp(200, 200);
        g.monsters = [];
        g.player.dir = 'right';
        const m = g.debugSpawnMonster('goblin', 30, 0, 500);
        g.actions.lock(m);
        window.hits = 0;
        g.onFireHit(() => {
          window.hits++;
          window.contactFrame = { ...window.__pixelIsekai.diagnostics(), passes: { ...window.lightPasses } };
        });
        g.castFireball();
      });
      await page
        .waitForFunction(() => window.draws > 0, null, { timeout: 4500 })
        .catch((e) => {
          throw Error(errors.join('\n') || e.message);
        });
      assert.equal(await page.evaluate(() => window.hits), 1);
      assert.equal(await page.evaluate(() => window.wave), true);
      await page.waitForFunction(() => window.nightKernel && window.glows > 1, null, { timeout: 4500 });
      await verifyBattle(page);
      assert.equal(await page.evaluate(() => window.hits), 1);
      await page.evaluate(async () => {
        const g = window.__pixelIsekai.game;
        for (let i = 0; i < 32; i++) {
          g.debugCamera((i % 8) * 600, Math.floor(i / 8) * 700);
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        g.debugCameraClear();
        g.debugWarp(200, 200);
      });
      assert.equal(await page.evaluate(() => document.body.dataset.renderer), 'webgpu');
      await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.monsters = [];
        g.flight.clear();
        g.entities.sync([], []);
        for (let i = 0; i < 740; i++) {
          g.debugSpawnMonster('goblin', 480 + (i % 32) * 10, 480 + (i >> 5) * 10, 800);
          g.flight.append(
            g.entities.projectile({
              x: g.player.x,
              y: g.player.y,
              vx: 0,
              vy: 0,
              life: 30,
              trail: 30,
              owner: 'player',
              kind: 'fireball',
              dmg: 1,
              crit: false,
            }),
          );
        }
      });
      await page
        .waitForFunction(() => window.sharedCompute && window.__pixelIsekai.forecastAccepted() > 0, null, {
          timeout: 8000,
        })
        .catch(async (error) => {
          const stats = await page.evaluate(() => {
            const g = window.__pixelIsekai.game;
            return [window.sharedCompute, g.monsters.length, g.projectiles.length, g.mode, g.simTick];
          });
          throw Error([error.message, ...errors, JSON.stringify(stats)].join('\n'));
        });
      const stats = await page.evaluate(() => window.__pixelIsekai.forecastStatistics());
      assert.ok(stats.accepted > 0 && stats.completed > stats.late && stats.submitted >= stats.completed);
      console.log('PASS large projectile batch on Pixi device', stats);
      const lighting = await page.evaluate(() => window.lightPasses);
      assert.deepEqual(Object.keys(lighting).sort(), [
        'ambient',
        'bloom',
        'downsample',
        'horizontal',
        'light',
        'vertical',
      ]);
      assert.ok(Object.values(lighting).every(count => count > 0), 'all six light passes must draw');
      console.log('PASS lighting draw calls', lighting);
      const [contact, dense] = await page.evaluate(() => [
        window.contactFrame, { ...window.__pixelIsekai.diagnostics(), passes: { ...window.lightPasses } },
      ]);
      assert.ok(contact.subscriptions >= 2 && contact.collision.candidates.length > 0);
      assert.ok(dense.peaks.monsters >= 740 && dense.peaks.projectiles >= 740);
      assert.ok(dense.collision.cells.length > 0);
      assert.ok([0, 1].includes(dense.inFlight));
      await mkdir('.verify', {recursive: true});
      for (const [name, frame] of Object.entries({contact, dense})) {
        await writeFile('.verify/renderer-' + name + '.json', JSON.stringify({frame}));
      }
      const beforeLoss = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.monsters = [];
        g.flight.clear();
        g.entities.sync([], []);
        window.lostDevice = window.testDevice;
        window.beforeRecovery = window.deviceRequests;
        window.lostDevice.destroy();
        return [g.quest.totalKills, g.player.exp, window.hits];
      });
      await page.waitForFunction(
        () =>
          document.body.dataset.rendererRecovery === 'ready' &&
          document.body.dataset.renderer === 'webgpu' &&
          window.testDevice !== window.lostDevice,
        null,
        { timeout: 8000 },
      );
      assert.deepEqual(
        await page.evaluate(() => {
          const g = window.__pixelIsekai.game;
          return [g.quest.totalKills, g.player.exp, window.hits];
        }),
        beforeLoss,
      );
      assert.equal(await page.evaluate(() => window.deviceRequests - window.beforeRecovery), 1);
      await page.evaluate(() => window.testDevice.destroy());
      await page.waitForFunction(() => document.body.dataset.renderer === 'none', null, { timeout: 4000 });
      assert.equal(await page.evaluate(() => document.body.dataset.rendererRecovery), 'failed');
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(() => window.deviceRequests - window.beforeRecovery), 1);
      assert.equal(await page.locator('#app canvas').count(), 0);
      const tick = await page.evaluate(() => window.__pixelIsekai.game.simTick);
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(() => window.__pixelIsekai.game.simTick), tick);
      await page.click('#retry');
      await page.waitForSelector('body[data-ready][data-renderer=webgpu]');
      assert.deepEqual(await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        return [g.quest.totalKills, g.player.exp, window.hits];
      }), beforeLoss);
      console.log('PASS first loss recovery, repeated loss pauses, manual recovery preserves gameplay');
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
      ['webgpu', 2, 'play'],
    );
    const routing = await page.evaluate(() => {
      const { world } = window.__pixelIsekai.game;
      const { x, y } = world.playerSpawn;
      if (!world.navigation.reachable(x, y, x, y)) throw Error('Spawn disconnected');
      return world.navigation.backend();
    });
    if (mode === 'no-worker') assert.equal(routing, 'cpu');
    if (routing === 'worker') preparedRoutes++;
    if (mode === 'legacy-query') {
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
    if (mode === 'no-worker') {
      const detached = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        const monster = g.debugSpawnMonster('goblin', 40, 0, 90);
        const shot = g.entities.projectile({ x: 2, y: 3, vx: 4, vy: 5, life: 1, trail: 0 });
        const hp = monster.hp;
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
        return [
          g.entities.monsterCount(),
          g.entities.projectileCount(),
          monster.hp === hp,
          shot.vx,
          g.damageMonster(monster, 1, 'fire'),
        ];
      });
      assert.deepEqual(detached, [0, 0, true, 4, null]);
    }
    if (mode === 'webgpu') await verifyFirstImpact(page);
    await page.close();
    assert.deepEqual(errors, []);
    console.log('PASS renderer', mode);
  }
  assert.ok(preparedRoutes > 0, 'no production world consumed the route worker result');
  console.log('PASS navigation worker worlds', preparedRoutes, 'and forced CPU fallback');
  assert.ok(preparedWorlds > 0, 'no production world consumed the landscape worker result');
  console.log('PASS terrain worker worlds', preparedWorlds, 'and forced CPU fallback');
  await verifyCombatFailures(browser, server.resolvedUrls.local[0]);
  await verifyDisplayFailures(browser, server.resolvedUrls.local[0]);
  await verifySoftwareDungeon(server.resolvedUrls.local[0]);
} finally {
  await browser?.close();
  await server.close();
}
