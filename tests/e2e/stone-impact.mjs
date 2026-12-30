// Real touch input and production rendering. A controlled, immobilised goblin
// isolates the physics comparison. The field slime is the unmodified spawn.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { tapPanel } from '../../scripts/verify/panelPoint.mjs';
const out = process.env.PHYSICS_EVIDENCE_DIR ?? '.verify/stone-impact';
await mkdir(out, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const errors = [],
  results = [];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    const shot = (label) => page.screenshot({ path: out + '/' + width + '-' + label + '.png' });
    const tap = (key) => page.locator('[data-act="' + key + '"]').tap({ timeout: 3500 });
    const until = (fn) => page.waitForFunction(fn, null, { timeout: 4500 });
    try {
      await page.goto(server.resolvedUrls.local[0]);
      await page.waitForSelector('body[data-ready="1"]');
      const box = await page.locator('#game-canvas-webgpu').boundingBox();
      const panel = async (x, y) => {
        await tapPanel(page, box, x, y);
        await page.waitForTimeout(125);
      };
      const pair = [];
      for (const action of ['stone', 'kick', 'throw']) {
        await page.evaluate(() => {
          window.__pixelIsekai.game.debugNewGame(2, true);
          const g = window.__pixelIsekai.game;
          g.debugPlay();
          g.fadeIn = 0;
          g.debugClock(13);
          g.debugWarp(177, 161);
          g.motion.face('right');
          g.debugPanel(1);
          window.hits = [];
          g.onDamage((e) =>
            window.hits.push({
              tick: g.simTick,
              damage: e.dmg,
              source: e.source,
              physical: e.physical,
              health: window.goblin?.hp,
              x: window.goblin?.x,
              y: window.goblin?.y,
            }),
          );
        });
        await panel(204, 228);
        await panel(285, 184);
        const detail = await page.evaluate(() => {
          const g = window.__pixelIsekai.game;
          return [g.skillSlots[0], g.buildInventory().preview];
        });
        assert.deepEqual(detail, ['stone', '冷却缩短 0.2 秒']);
        if (action === 'stone') await shot('skill');
        await panel(435, 25);
        await tap('skill1');
        await until(() => window.__pixelIsekai.game.physics.read().some((s) => s.id > 5 && !s.flying));
        const drop = await page.evaluate(() => {
          const g = window.__pixelIsekai.game;
          const v = g.sceneSnapshot().props.find((s) => s.id > 5);
          g.debugWarp((v.x - 8) / 16, (v.y - 8) / 16);
          return { x: v.x, y: v.y, z: v.z, hits: window.hits.length };
        });
        assert.deepEqual(drop, { x: 2948, y: 2584, z: 3, hits: 0 });
        await until(() => window.__pixelIsekai.game.player.skillCd.stone === 0);
        await page.evaluate(() => {
          const g = window.__pixelIsekai.game;
          window.goblin = g.debugSpawnMonster('goblin', 60, 0, 40);
          g.entities.monsterActions(window.goblin).rewrite(6, false);
        });
        await until(() => window.__pixelIsekai.game.lockTarget === window.goblin);
        const prompt = await page.evaluate(() => window.__pixelIsekai.game.currentPrompt());
        assert.match(prompt, /踢石头/);
        if (action === 'kick') await shot('ready');
        if (action === 'throw') {
          const point = await page.locator('[data-act="interact"]').boundingBox();
          const cdp = await page.context().newCDPSession(page);
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: point.x + point.width / 2, y: point.y + point.height / 2 }],
          });
          await until(() => window.__pixelIsekai.game.physics.read().some((b) => b.flying));
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await cdp.detach();
        } else await tap(action === 'kick' ? 'interact' : 'skill1');
        await until(() => window.__pixelIsekai.game.physics.read().some((s) => s.flying && s.z >= 12));
        await shot(action + '-air');
        await until(() => window.hits.length > 0);
        await shot(action + '-hit');
        await page.waitForTimeout(200);
        const trial = await page.evaluate(() => {
          const g = window.__pixelIsekai.game;
          return {
            hits: window.hits,
            remaining: g.physics.read().filter((s) => s.id > 5).length,
            mp: g.player.mp,
          };
        });
        assert.equal(trial.hits.length, 1);
        const [h] = trial.hits;
        assert.equal(h.physical.part, 'head');
        assert.equal(h.source, 'physical');
        assert.equal(h.physical.velocity.x, action === 'throw' ? 220 : 180);
        const { velocity, normal } = h.physical;
        const speed = velocity.x * normal.x + velocity.y * normal.y + velocity.z * normal.z;
        assert.ok(Math.abs(speed - h.physical.normalSpeed) < 1e-8);
        assert.equal(h.damage, Math.round(12 * (speed / 180) ** 2));
        assert.ok(Math.abs(h.x - 3008 - 7 * (speed / 180) * normal.x) < 1e-8);
        if (action === 'throw') assert.ok(h.damage > 12);
        else {
          assert.equal(h.damage, 12);
          assert.ok(h.x > 3014 && h.x < 3015);
        }
        assert.equal(h.health, 40 - h.damage);
        assert.equal(trial.remaining, action === 'stone' ? 1 : 0);
        pair.push({ hp: h.health, damage: h.damage, dx: h.x - 3008, dy: h.y - 2584, contact: h.physical });
        results.push({ width, action, drop, ...trial });
        console.log(width, action, h.damage, h.physical.part, h.x - 3008);
        const restored = await page.evaluate(() => {
          const g = window.__pixelIsekai.game;
          const save = JSON.parse(JSON.stringify(g.collectSave(2)));
          const cd = g.player.skillCd.stone;
          g.applySave(save);
          const loaded = window.__pixelIsekai.game;
          return [loaded.skillSlots[0], loaded.player.skillCd.stone === cd, loaded.physics.read().length];
        });
        assert.deepEqual(restored, ['stone', true, 5]);
      }
      assert.deepEqual(pair[0], pair[1]);
      await page.evaluate(() => {
        window.__pixelIsekai.game.debugNewGame(2, true);
        const g = window.__pixelIsekai.game;
        g.debugPlay();
        g.fadeIn = 0;
        g.debugWarp(196.25, 156);
        window.hits = [];
        window.slime = g
          .activeMonsters()
          .find((m) => m.kind === 'slime' && Math.hypot(m.x - 3208, m.y - 2504) < 8);
        window.before = window.slime.hp;
        g.onDamage((e) =>
          window.hits.push({ damage: e.dmg, source: e.source, physical: e.physical, hp: window.slime.hp }),
        );
      });
      await until(() => window.__pixelIsekai.game.lockTarget === window.slime);
      await tap('interact');
      await until(() => window.hits.length > 0);
      await shot('farm');
      const farm = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        return {
          hits: window.hits,
          before: window.before,
          slots: g.skillSlots,
          mp: g.player.mp,
          after: g.physics.read().length,
          prompt: g.currentPrompt(),
        };
      });
      assert.equal(farm.hits.length, 1);
      assert.equal(farm.hits[0].source, 'physical');
      assert.equal(farm.hits[0].physical.part, 'body');
      assert.equal(farm.before - farm.hits[0].hp, farm.hits[0].damage);
      assert.ok(farm.hits[0].damage > 0 && !farm.slots.includes('stone'));
      assert.equal(farm.mp, 30);
      assert.equal(farm.after, 4);
      assert.ok(!farm.prompt?.includes('踢石头'));
      results.push({ width, action: 'farm', ...farm });
      console.log(width, 'farm', farm.before, '->', farm.hits[0].hp);

      const placeAtStone = () =>
        page.evaluate(() => {
          window.__pixelIsekai.game.debugNewGame(2, true);
          const g = window.__pixelIsekai.game;
          g.debugPlay();
          g.fadeIn = 0;
          g.debugClock(13);
          g.debugWarp(189.5, 164.5);
          g.motion.face('right');
          g.story.learnFire();
          window.bodies = [];
          g.physics.on((e) => window.bodies.push(e));
          return [g.player.x, g.player.y, g.skillSlots[0]];
        });
      assert.deepEqual(await placeAtStone(), [3040, 2640, 'fire']);
      await tap('interact');
      await until(() => window.bodies.some((e) => e.kind === 'rest' && e.body.appearance === 'crate'));
      const slide = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        return {
          events: window.bodies,
          mp: g.player.mp,
          crate: g.sceneSnapshot().props.find((b) => b.appearance === 'crate'),
        };
      });
      assert.equal(slide.mp, 30);
      assert.deepEqual(
        slide.events.map((e) => e.effect ?? e.kind),
        ['impulse', 'impact', 'damage', 'impulse', 'rest'],
      );
      assert.equal(slide.crate.x, slide.events.at(-1).body.x);
      assert.ok(slide.crate.x > 3100 && slide.crate.x < 3101);
      assert.equal(slide.crate.integrity, 6);
      results.push({ width, action: 'slide', ...slide });
      console.log(
        width,
        'cover',
        3100,
        '->',
        slide.crate.x,
        'ticks',
        slide.events.at(-1).tick - slide.events[1].tick,
      );
      await shot('slide');
      // Start a fresh encounter so this test still needs the full four burn ticks.
      assert.deepEqual(await placeAtStone(), [3040, 2640, 'fire']);
      await shot('cover');
      // The OS can cancel an already held interaction. Releasing it then
      // must not kick the stone, spend MP or block the next spell.
      const pad = await page.locator('[data-act="interact"]').boundingBox();
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 }],
      });
      await until(() => window.__pixelIsekai.game.down('e'));
      await page.waitForTimeout(60);
      await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await session.detach();
      await page.waitForTimeout(370);
      const cancelled = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        return [window.bodies.length, g.physics.read().length, g.player.mp, g.down('e')];
      });
      assert.deepEqual(cancelled, [0, 5, 30, false]);
      results.push({ width, action: 'cancel', cancelled });
      await tap('skill1');
      await until(() => window.bodies.some((e) => e.effect === 'ignite'));
      await shot('burn');
      await until(() => window.bodies.some((e) => e.kind === 'destroyed'));
      await shot('burnt');
      const changes = await page.evaluate(() => window.bodies.filter((e) => e.body.appearance === 'crate'));
      const fire = changes.filter((e) => e.effect === 'burn');
      assert.deepEqual(
        fire.map((e) => e.tick - changes[0].tick),
        [30, 60, 90, 120],
      );
      assert.equal(changes.at(-1).body.integrity, 0);
      assert.equal(changes.at(-1).kind, 'destroyed');
      results.push({ width, action: 'fire', changes });
      console.log(
        width,
        'crate',
        fire.map((e) => e.tick - changes[0].tick),
        'destroyed',
      );

      // Keep shooter and target in place. The first glancing arrow moves
      // the crate without breaking it. The next identical line must be open.
      await page.evaluate(() => {
        window.__pixelIsekai.game.debugNewGame(2, true);
        const g = window.__pixelIsekai.game;
        g.debugPlay();
        g.fadeIn = 0;
        g.debugClock(13);
        g.debugGiveWeapon('hunting_bow');
        g.debugWarp(191, 164.875);
        g.motion.face('right');
        window.goblin = g.debugSpawnMonster('goblin', 80, 0, 40);
        g.entities.monsterActions(window.goblin).rewrite(6, false);
        window.bodies = [];
        window.hits = [];
        g.physics.on((e) => window.bodies.push(e));
        g.onDamage((e) => window.hits.push(e.applied));
      });
      await until(() => window.__pixelIsekai.game.lockTarget === window.goblin);
      const sight = () =>
        page.evaluate(() => {
          const g = window.__pixelIsekai.game;
          const crate = g.sceneSnapshot().props.find((b) => b.appearance === 'crate');
          return { crate, hp: window.goblin.hp, pos: [g.player.x, g.player.y], hits: window.hits };
        });
      const before = await sight();
      await shot('archer-ready');
      await tap('attack');
      await until(() => window.bodies.some((e) => e.kind === 'rest' && e.body.appearance === 'crate'));
      const moved = await sight();
      await shot('archer-open');
      assert.deepEqual(moved.pos, before.pos);
      assert.deepEqual(moved.hits, []);
      assert.equal(moved.hp, 40);
      assert.equal(moved.crate.id, before.crate.id);
      assert.ok(moved.crate.integrity > 0 && moved.crate.integrity < before.crate.integrity);
      assert.ok(moved.crate.x > before.crate.x && moved.crate.y < before.crate.y);
      await tap('attack');
      await until(() => window.hits.length > 0);
      const through = await sight();
      assert.deepEqual(through.crate, moved.crate);
      assert.deepEqual(through.pos, before.pos);
      assert.ok(through.hp < moved.hp);
      assert.deepEqual(through.hits, [moved.hp - through.hp]);
      results.push({ width, action: 'open-path', before, moved, through });
      await shot('archer-hit');
      console.log(width, 'two arrows', before.hp, moved.hp, through.hp, 'intact cover', through.crate.integrity);

      // Arrow hits charged copper first. A wet jar carries the pulse around
      // the corner to a second goblin, without a second arrow or damage pass.
      await page.evaluate(() => {
        window.__pixelIsekai.game.debugNewGame(2, true);
        const g = window.__pixelIsekai.game;
        g.debugPlay();
        g.fadeIn = 0;
        g.debugClock(13);
        g.debugGiveWeapon('hunting_bow');
        g.debugWarp(189.5, 168.25);
        g.motion.face('right');
        window.bodies = [];
        window.hits = [];
        window.goblin = g.debugSpawnMonster('goblin', 80, 0, 40);
        window.other = g.debugSpawnMonster('goblin', 83, -30, 40);
        for (const m of [window.goblin, window.other]) g.entities.monsterActions(m).rewrite(6, false);
        g.physics.on((e) => window.bodies.push(e));
        g.onDamage((e) => window.hits.push({ damage: e.dmg, source: e.source }));
      });
      await until(() => window.__pixelIsekai.game.lockTarget === window.goblin);
      await tap('attack');
      await until(() => window.hits.length >= 2);
      await shot('conduct');
      const shock = await page.evaluate(() => ({
        effects: window.bodies.filter((e) => e.effect === 'conduct').map((e) => e.body.appearance),
        hits: window.hits,
        hp: [window.goblin.hp, window.other.hp],
      }));
      assert.deepEqual(shock.effects, ['coil', 'jar']);
      assert.deepEqual(shock.hp, [34, 34]);
      assert.equal(shock.hits.length, 2);
      results.push({ width, action: 'conduct', ...shock });
      console.log(width, 'conduct', shock.hp);
    } catch (e) {
      await shot('error');
      console.error(
        errors,
        await page.evaluate(() => {
          const g = window.__pixelIsekai?.game;
          return {
            mode: g?.mode,
            pos: [g?.player.x, g?.player.y],
            stones: g?.physics.read(),
            prompt: g?.currentPrompt(),
            slots: g?.skillSlots,
            hits: window.hits,
            lock: g?.lockTarget?.kind,
            bodies: window.bodies?.map((e) => e.effect ?? e.kind),
          };
        }),
      );
      throw e;
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(errors, []);
  await writeFile(out + '/report.json', JSON.stringify({ results, errors }, null, 2));
} finally {
  await browser?.close();
  await server.close();
}
