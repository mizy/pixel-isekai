import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

// Controlled encounter on a production build. Only placement, loadout and
// the start of the boss move are arranged. The UI, combat steps and scene
// transitions use the running game. There are no private or existing saves.
const out = '.verify/k02/mobile';
await mkdir(out, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [],
  samples = [];
try {
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('requestfailed', (r) => errors.push(r.url()));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push([r.status(), r.url()]);
    });
    const snap = (label) => page.screenshot({ path: out + '/' + width + '-' + label + '.png' });
    const wait = (fn) => page.waitForFunction(fn, null, { timeout: 6000 });
    const tap = async (id) => {
      const control = page.locator('[data-act="' + id + '"]');
      await control.waitFor({ state: 'visible', timeout: 4000 });
      const r = await control.boundingBox();
      await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    };
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const initial = await page.evaluate(() => {
      const g = (window.g = window.__pixelIsekai.game);
      g.debugNewGame(2, true);
      g.debugPlay();
      g.debugGiveWeapon('apprentice_sword');
      g.story.unlockRewrite();
      g.fadeIn = 0;
      const road = Array.from({ length: 17 }, (_, i) => 163 + i).find((y) =>
        Array.from({ length: 50 }, (_, i) => 2520 + 2 * i).every((x) => !g.world.circleBlocked(x, y * 16 + 8, 5)),
      );
      if (!road) throw Error('No training lane');
      g.debugWarp(160, road);
      g.motion.face('right');
      const m = (window.foe = g.debugSpawnMonster('goblin', 21, 0, 1));
      const id = 'monster:' + g.monsterId(m);
      window.kills = [];
      window.trace = [];
      g.onDamage((e) => {
        if (e.lethal) kills.push({ step: g.simTick, source: e.source, total: g.quest.totalKills });
      });
      function watch() {
        if (g.inDungeon) return;
        const s = g.sceneSnapshot(),
          exit = s.exits?.find((e) => e.creature === 'goblin');
        if (m.dead) {
          trace.push({
            step: g.simTick,
            clock: s.motionTime,
            heroTime: g.heroPose().time,
            frame: exit?.frame,
            alpha: exit?.alpha,
            live: s.actors.some((a) => a.id === id),
            locked: g.lockTarget === m,
            hitstop: g.hitstopT,
          });
          if (!exit) return;
        }
        requestAnimationFrame(watch);
      }
      requestAnimationFrame(watch);
      return { road, renderer: document.body.dataset.renderer, total: g.quest.totalKills };
    });
    assert.equal(initial.renderer, 'webgpu');
    await wait(() => g.lockTarget === foe);
    await tap('attack');
    await wait(() => window.trace.length > 0);
    await snap('fall');
    await page.locator('.tbtn.pause').tap();
    await wait(() => g.mode === 'pause');
    const paused = await page.evaluate(() => g.sceneSnapshot().exits?.[0]);
    assert.equal(paused?.clip, 'death');
    await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(() => g.sceneSnapshot().exits?.[0]), paused);
    await page.keyboard.press('Escape');
    await wait(() => g.mode === 'play');
    await wait(() => !g.sceneSnapshot().exits && trace.at(-1)?.frame == null);
    const result = await page.evaluate(() => ({
      trace,
      kills,
      retry: g.damageMonster(foe, 99, 'sword'),
      total: g.quest.totalKills,
      actor: g.entities.monsterActions(foe),
      saved: 'exits' in g.collectSave(2),
    }));
    const poses = result.trace.filter((p) => p.frame != null);
    assert.ok(poses.length >= 6);
    assert.ok(poses.every(p => p.heroTime === p.clock));
    assert.ok(poses.every((p, i) => !p.locked && !p.live && (!i || p.frame >= poses[i - 1].frame)));
    assert.ok(poses[0].alpha > 0.9 && poses.at(-1).alpha < 0.2);
    assert.deepEqual(
      [result.kills.length, result.total, result.retry, result.actor, result.saved],
      [1, initial.total + 1, null, null, false],
    );
    const crossing = await page.evaluate(() => {
      const old = g.debugSpawnMonster('slime', 22, 1, 1);
      g.damageMonster(old, 99, 'sword');
      const goblin = g.debugSpawnMonster('goblin', 25, 2, 1);
      g.damageMonster(goblin, 99, 'sword');
      const a = g.sceneSnapshot();
      const pair = g.entities.exits();
      if (
        !Object.isFrozen(a.exits) ||
        !Object.isFrozen(pair) ||
        !pair.every(Object.isFrozen) ||
        pair !== g.entities.exits() ||
        pair[0].id === pair[1].id ||
        pair.some((p) => p.frame !== 0 || 'hp' in p)
      )
        throw Error('Shared or mutable departure');
      g.debugEnterDungeon();
      g.fadeIn = 0;
      const b = g.sceneSnapshot();
      return [a.sceneId, a.exits?.length, b.sceneId, b.exits?.length ?? 0];
    });
    assert.deepEqual(crossing, ['world', 2, 'dungeon', 0]);
    await wait(() => g.inDungeon && g.mode === 'play');
    const brush = page.locator('[data-act="brush"]');
    await brush.waitFor({ state: 'visible' });
    const r = await brush.boundingBox();
    const start = await page.evaluate(() => {
      const b = (window.king = g.dungeon.boss);
      g.debugWarp((b.x - 85 - 8) / 16, (b.y - 8) / 16);
      // Leave room for regeneration even before the input arrives. Compare
      // the actual spend after accounting for every unpaused combat step.
      if (!g.vitals.spendMana(3)) throw Error('Fixture needs mana');
      const boss = g.entities.monsterActions(b).bossActions();
      boss.activate();
      boss.act(
        {
          kind: 'windup',
          delta: { dx: -85, dy: 0 },
          move: { bossMove: 'charge', bossTelegraph: 0.01, bossActT: 4, bossChargeX: -190, bossChargeY: 0 },
        },
        1 / 60,
        g.activeCollision(),
      );
      boss.startCharge(0.42);
      boss.finishMove();
      window.impacts = [];
      function observe() {
        impacts.push({
          x: b.x,
          step: g.simTick,
          stun: b.stunT,
          t: b.bossChargeT,
          hit: b.bossHitPlayer,
          hp: g.player.hp,
        });
        if (g.dungeon?.boss === b && impacts.length < 240) requestAnimationFrame(observe);
      }
      observe();
      return {
        x: b.x,
        hp: g.player.hp,
        t: b.bossChargeT,
        mp: g.player.mp,
        clock: g.sceneSnapshot().motionTime,
        rate: g.mpRegenRate(),
      };
    });
    await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await wait(() => king.stunT > 0);
    const stopped = await page.evaluate(() => ({
      x: king.x,
      t: king.bossChargeT,
      mp: g.player.mp,
      stun: king.stunT,
      clock: g.sceneSnapshot().motionTime,
    }));
    assert.ok(stopped.x < start.x && stopped.x > start.x - 77);
    assert.equal(stopped.t, 0);
    const cost = start.mp - stopped.mp + (stopped.clock - start.clock) * start.rate;
    assert.ok(Math.abs(cost - 6) < 1e-8, JSON.stringify({ start, stopped, cost }));
    await snap('interrupt');
    await wait(() => king.stunT === 0 && impacts.slice(-6).every((s) => s.stun === 0));
    const end = await page.evaluate(() => ({ hp: g.player.hp, hit: king.bossHitPlayer, impacts }));
    assert.equal(end.hp, start.hp);
    assert.equal(end.hit, false);
    const cancelled = end.impacts.findIndex((i) => i.stun > 0);
    assert.ok(cancelled > 0 && end.impacts.slice(cancelled).every((i) => i.t === 0 && !i.hit));
    const returned = await page.evaluate(() => {
      const next = g.debugSpawnMonster('goblin', 12, 0, 1);
      g.damageMonster(next, 100, 'sword');
      const before = g.sceneSnapshot();
      g.debugExitDungeon();
      const back = g.sceneSnapshot();
      g.debugEnterDungeon();
      const again = g.sceneSnapshot();
      return [
        before.exits?.length,
        back.sceneId,
        back.exits?.length ?? 0,
        again.sceneId,
        again.exits?.length ?? 0,
        again.actors.some((a) => a.bossChargeT > 0),
      ];
    });
    assert.deepEqual(returned, [1, 'world', 0, 'dungeon', 0, false]);
    samples.push({ width, height, initial, paused, ...result, crossing, start, stopped, end, returned });
    console.log({
      width,
      renderer: initial.renderer,
      first: poses[0],
      last: poses.at(-1),
      start,
      stopped,
      returned,
    });
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(out + '/receipt.json', JSON.stringify({ samples, errors }, null, 2));
  await browser.close();
  await server.close();
}
