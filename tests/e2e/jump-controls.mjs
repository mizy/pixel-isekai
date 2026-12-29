// 可玩跳跃真实 Chrome 手机横屏验收：多点移动+跳跃+空中普攻、误触、技能与画笔、布局与错误。
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const VIEWPORTS = [
  { width: 568, height: 320 },
  { width: 844, height: 390 },
];
const MIN_HIT = 44;

await mkdir('.verify/sim', { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const proof = [];
const center = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
const gap = (a, b) => Math.hypot(center(a).x - center(b).x, center(a).y - center(b).y);

function touch(page, cdp, type, points) {
  return cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p, id) => ({ id, x: p.x, y: p.y })),
  });
}

try {
  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    page.on('pageerror', (e) => errors.push(`${viewport.width}:pageerror:${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`${viewport.width}:console:${m.text()}`);
    });
    page.on('requestfailed', (r) => errors.push(`${viewport.width}:request:${r.url()}`));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(`${viewport.width}:http:${r.status()}:${r.url()}`);
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const setup = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.debugNewGame(2, true);
      g.debugPlay();
      g.debugGiveWeapon('apprentice_sword');
      g.fadeIn = 0;
      g.flags.rewriteUnlocked = true;
      g.flags.fireLearned = true;
      const { isSolidAt } = g.activeCollision();
      const road = Array.from({ length: 17 }, (_, i) => 163 + i).find((y) =>
        [-12, -6, 0, 6].every((dy) =>
          Array.from({ length: 84 }, (_, i) => 2520 + 2 * i).every((x) => !isSolidAt(x, y * 16 + 8 + dy)),
        ),
      );
      g.debugWarp(160, road);
      g.motion.face('right');
      const m = g.createMonster('forest_wolf', g.player.x + 30, g.player.y, 'normal', { hp: 240 });
      g.monsters.push(m);
      window.target = m;
      window.jumpLog = [];
      g.onDamage((e) => window.jumpLog.push({ kind: 'damage', dmg: e.dmg, source: e.source }));
      return {
        road,
        slots: [...g.skillSlots],
        brushUnlocked: g.activeSkillUnlocked('rewrite'),
        hp: m.hp,
        x: g.player.x,
        y: g.player.y,
        mp: g.player.mp,
      };
    });
    assert.equal(setup.brushUnlocked, true);
    assert.equal(setup.slots.length, 3);

    const boxes = await page.evaluate(() => {
      const ids = ['jump', 'brush', 'skill1', 'skill2', 'skill3', 'potion', 'pause'];
      const out = {};
      for (const el of document.querySelectorAll('.tbtn')) {
        const id = el.dataset.act;
        if (!ids.includes(id)) continue;
        const r = el.getBoundingClientRect();
        out[id] = { x: r.x, y: r.y, width: r.width, height: r.height };
      }
      for (const id of ids) if (!out[id]) throw Error('missing button ' + id);
      {
        const el = document.querySelector('.tbtn.a');
        const r = el.getBoundingClientRect();
        out.attack = { x: r.x, y: r.y, width: r.width, height: r.height };
      }
      const joy = document.getElementById('joystick').getBoundingClientRect();
      out.joystick = { x: joy.x, y: joy.y, width: joy.width, height: joy.height };
      return out;
    });
    for (const id of Object.keys(boxes)) {
      assert.ok(boxes[id].width >= MIN_HIT - 0.01 && boxes[id].height >= MIN_HIT - 0.01,
        `${viewport.width} ${id} too small: ${JSON.stringify(boxes[id])}`);
    }
    const names = Object.keys(boxes);
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const a = boxes[names[i]], b = boxes[names[j]];
        const overlap = a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
        assert.equal(overlap, false, `${viewport.width} overlap ${names[i]}/${names[j]}`);
      }
    }
    const jumpDist = gap(boxes.attack, boxes.jump);
    assert.ok(jumpDist < 110, `${viewport.width} jump too far from attack: ${jumpDist}`);

    const cdp = await page.context().newCDPSession(page);
    const joy = center(boxes.joystick);
    const jump = center(boxes.jump);
    const attack = center(boxes.attack);
    const brush = center(boxes.brush);
    const skill1 = center(boxes.skill1);

    // 1) 独立跳跃：不移动、不耗魔、不加无敌，且空中普攻反复按只触发一次跳攻。
    await touch(page, cdp, 'touchStart', [{ x: jump.x, y: jump.y }]);
    await page.waitForFunction(() => window.__pixelIsekai.game.debugJumpState().airborne, null, { timeout: 3000 });
    await touch(page, cdp, 'touchEnd', []);
    const rise = await page.evaluate(() => window.__pixelIsekai.game.debugJumpState());
    assert.equal(rise.armed, false);
    assert.equal(rise.invulnT, 0);
    assert.equal(rise.mp, setup.mp);
    assert.ok(Math.abs(rise.x - setup.x) < 0.01 && Math.abs(rise.y - setup.y) < 0.01);
    await page.waitForFunction(() => !window.__pixelIsekai.game.debugJumpState().airborne && !window.__pixelIsekai.game.player.recoverT, null, { timeout: 3000 });
    const afterPureJump = await page.evaluate(() => ({
      state: window.__pixelIsekai.game.debugJumpState(),
      hp: window.target.hp,
      log: window.jumpLog,
    }));
    assert.equal(afterPureJump.hp, setup.hp);
    assert.equal(afterPureJump.log.length, 0);

    // 2) 多点同时：摇杆移动 + 跳跃 + 空中连续按两次普攻，只能触发一次跳攻命中。
    await touch(page, cdp, 'touchStart', [
      { x: joy.x, y: joy.y },
      { x: jump.x, y: jump.y },
    ]);
    await touch(page, cdp, 'touchMove', [
      { x: joy.x + boxes.joystick.width * 0.34, y: joy.y },
      { x: jump.x, y: jump.y },
    ]);
    await page.waitForFunction(() => window.__pixelIsekai.game.debugJumpState().airborne, null, { timeout: 3000 });
    const pair = [{ x: joy.x + boxes.joystick.width * 0.34, y: joy.y }, jump];
    await touch(page, cdp, 'touchStart', [...pair, attack]);
    await page.waitForFunction(() => window.__pixelIsekai.game.debugJumpState().armed, null, { timeout: 3000 });
    const armed = await page.evaluate(() => window.__pixelIsekai.game.debugJumpState());
    await touch(page, cdp, 'touchEnd', []);
    await touch(page, cdp, 'touchStart', [attack]);
    await touch(page, cdp, 'touchEnd', []);
    await page.waitForFunction(() => !window.__pixelIsekai.game.jump && !window.__pixelIsekai.game.player.recoverT, null, { timeout: 3000 });
    const afterAttack = await page.evaluate(() => ({
      state: window.__pixelIsekai.game.debugJumpState(),
      hp: window.target.hp,
      log: window.jumpLog,
      charges: window.__pixelIsekai.game.player.starlightCharges,
      brushBarrier: window.__pixelIsekai.game.player.barrierT,
      mp: window.__pixelIsekai.game.player.mp,
      x: window.__pixelIsekai.game.player.x,
      slots: [...window.__pixelIsekai.game.skillSlots],
    }));
    assert.ok(afterAttack.x > setup.x + 4, 'joystick + jump did not move');
    assert.equal(afterAttack.mp, setup.mp, 'shared jump attack cost no mana');
    assert.equal(afterAttack.charges, 0);
    assert.equal(afterAttack.brushBarrier, 0);
    assert.deepEqual(afterAttack.slots, setup.slots);
    assert.equal(afterAttack.log.length, 1, 'airborne attack fired once');
    assert.equal(afterAttack.log[0].source, 'skill');
    assert.equal(setup.hp - afterAttack.hp, afterAttack.log[0].dmg);

    // 3) 误触：空中按技能键与画笔不改写已承诺的跳攻；落地后技能/画笔仍可用。
    await touch(page, cdp, 'touchStart', [{ x: jump.x, y: jump.y }]);
    await page.waitForFunction(() => window.__pixelIsekai.game.debugJumpState().airborne, null, { timeout: 3000 });
    await touch(page, cdp, 'touchEnd', []);
    await touch(page, cdp, 'touchStart', [{ x: attack.x, y: attack.y }]);
    await touch(page, cdp, 'touchEnd', []);
    await page.waitForFunction(() => window.__pixelIsekai.game.debugJumpState().armed, null, { timeout: 3000 });
    const beforeMis = await page.evaluate(() => window.__pixelIsekai.game.debugJumpState());
    await touch(page, cdp, 'touchStart', [{ x: skill1.x, y: skill1.y }]);
    await touch(page, cdp, 'touchEnd', []);
    await touch(page, cdp, 'touchStart', [{ x: brush.x, y: brush.y }]);
    await touch(page, cdp, 'touchEnd', []);
    const afterMis = await page.evaluate(() => window.__pixelIsekai.game.debugJumpState());
    assert.deepEqual([afterMis.tx, afterMis.ty], [beforeMis.tx, beforeMis.ty]);
    assert.equal(afterMis.armed, true);
    await page.waitForFunction(() => !window.__pixelIsekai.game.debugJumpState().airborne && !window.__pixelIsekai.game.player.recoverT, null, { timeout: 3000 });
    await page.waitForTimeout(100);

    // 4) 落地后主动技能与独立画笔均保留原入口。
    await touch(page, cdp, 'touchStart', [{ x: skill1.x, y: skill1.y }]);
    await touch(page, cdp, 'touchEnd', []);
    await page.waitForTimeout(180);
    const skillUsed = await page.evaluate(() => window.__pixelIsekai.game.player.skillCd[window.__pixelIsekai.game.skillSlots[0]]);
    assert.ok(skillUsed > 0, 'active skill slot did not cast after landing');
    await touch(page, cdp, 'touchStart', [{ x: brush.x, y: brush.y }]);
    await touch(page, cdp, 'touchEnd', []);
    await page.waitForTimeout(180);
    const brushUsed = await page.evaluate(() => ({
      barrier: window.__pixelIsekai.game.player.barrierT,
      cd: window.__pixelIsekai.game.player.skillCd.rewrite,
    }));
    assert.ok(brushUsed.barrier > 0 || brushUsed.cd > 0, 'independent brush did not cast');
    await page.screenshot({ path: `.verify/sim/jump-${viewport.width}.png` });
    proof.push({ ...viewport, boxes, jumpDist, setup, rise, armed, afterPureJump, afterAttack, beforeMis, afterMis, skillUsed, brushUsed });
    await page.close();
  }
} finally {
  await writeFile('.verify/sim/jump-controls.json', JSON.stringify({ proof, errors }, null, 2));
  console.log('errors', errors.slice(0, 8));
  await browser.close();
  await server.close();
}
assert.deepEqual(errors, []);
console.log('layouts', proof.map((p) => ({
  width: p.width,
  jump: p.boxes.jump,
  jumpDist: Math.round(p.jumpDist),
  damage: p.setup.hp - p.afterAttack.hp,
})));
