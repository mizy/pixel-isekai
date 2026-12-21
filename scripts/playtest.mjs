// 浏览器无头试玩脚本：真实按键 + 截图 + 控制台错误收集
// 运行：node scripts/playtest.mjs [baseUrl]
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire('/Users/mizy/projects/claude-agent-hub/package.json');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, '.shots');
fs.mkdirSync(SHOTS, { recursive: true });
const BASE = process.argv[2] || 'http://localhost:5184';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const consoleErrors = [];
const pageErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => pageErrors.push(String(e)));

const shot = async (name) => {
  await page.screenshot({ path: path.join(SHOTS, name) });
};

const state = async () =>
  page.evaluate(() => {
    const g = window.__pixelIsekai?.game;
    if (!g) return null;
    return {
      mode: g.mode,
      player: { x: g.player.x, y: g.player.y, hp: g.player.hp, mp: g.player.mp, level: g.player.level, exp: g.player.exp },
      quest: { ...g.quest },
      items: { ...g.items },
      hours: g.hours,
      npcs: g.npcs.length,
      monstersAlive: g.monsters.filter((m) => !m.dead).length,
      monstersDead: g.monsters.filter((m) => m.dead).length,
      camera: { x: g.cam.x, y: g.cam.y },
      prompt: g.mode === 'play' ? g.currentPrompt() : null,
      region: typeof g.regionName === 'function' ? g.regionName() : null,
      guide: g.mode === 'play' && typeof g.buildGuide === 'function' ? g.buildGuide() : null,
      floaters: g.floaters.map((f) => f.text),
      audioEnabled: g.audio ? g.audio.isEnabled : null,
      pauseConfirm: g.pauseConfirm ?? null,
      canvasCss: (() => {
        const c = document.getElementById('game-canvas');
        return c ? { w: c.style.width, h: c.style.height, bw: c.width, bh: c.height } : null;
      })(),
    };
  });

const warps = async (tx, tz) => {
  await page.evaluate(([x, z]) => window.__pixelIsekai.game.debugWarp(x, z), [tx, tz]);
  await sleep(120);
};
const press = async (key, wait = 90) => {
  await page.keyboard.press(key);
  await sleep(wait);
};
const hold = async (key, ms) => {
  await page.keyboard.down(key);
  await sleep(ms);
  await page.keyboard.up(key);
};
const advanceDialogue = async (n = 8, wait = 160) => {
  for (let i = 0; i < n; i++) {
    const mode = await page.evaluate(() => window.__pixelIsekai.game.mode);
    if (mode !== 'dialogue') break;
    await page.keyboard.press('e');
    await sleep(wait);
  }
};

const report = { base: BASE, steps: [], consoleErrors, pageErrors };

try {
  await page.goto(BASE, { waitUntil: 'load', timeout: 20000 });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await sleep(900);
  await shot('02-title.png');
  report.steps.push({ step: 'title', state: await state() });

  // 点击开始（真实点击）
  const box = await page.locator('#game-canvas').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.47);
  await sleep(900);
  await shot('03-plaza-start.png');
  report.steps.push({ step: 'started-by-click', state: await state() });
  const audioState = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      enabled: g.audio.isEnabled,
      ctxState: g.audio.ctx ? g.audio.ctx.state : null,
      musicOn: g.audio.musicOn,
      musicSteps: g.audio.step ?? null,
    };
  });
  report.steps.push({ step: 'audio', info: audioState });

  // 真实移动键
  const before = await state();
  await page.keyboard.down('Shift');
  await hold('d', 650);
  await hold('s', 300);
  await page.keyboard.up('Shift');
  await sleep(250);
  const after = await state();
  await shot('04-moved.png');
  report.steps.push({
    step: 'move',
    movedBy: { dx: Math.round(after.player.x - before.player.x), dy: Math.round(after.player.y - before.player.y) },
    state: after,
  });

  // M7：阶段 0 触碰世界边缘裂隙只给暗示，不触发终章
  await warps(5.2, 46);
  await sleep(250);
  await shot('04b-early-rift.png');
  await press('e', 350);
  await advanceDialogue(6, 150);
  await sleep(150);
  const earlyRift = await page.evaluate(() => ({
    stage: window.__pixelIsekai.game.quest.stage,
    edgeTouched: window.__pixelIsekai.game.quest.edgeTouched,
    region: window.__pixelIsekai.game.regionName(),
  }));
  report.steps.push({ step: 'early-rift-gating', info: earlyRift });

  // 走到米拉旁边（warp 缩短路程）→ E 对话
  await warps(26, 39.6);
  await sleep(200);
  await shot('05-prompt-mira.png');
  report.steps.push({ step: 'near-mira', state: await state() });
  await press('e', 500);
  await sleep(650);
  await shot('06-dialogue-mira.png');
  report.steps.push({ step: 'dialogue-mira', state: await state() });
  // L9：对话中按 Esc 只补全本句，不关闭对话、不触发 onDone
  await press('Escape', 220);
  const escGuard = await page.evaluate(() => ({
    mode: window.__pixelIsekai.game.mode,
    stage: window.__pixelIsekai.game.quest.stage,
  }));
  report.steps.push({ step: 'dialogue-esc-guard', info: escGuard });
  await advanceDialogue(12, 220);
  await sleep(300);
  await shot('06b-after-mira-guide.png');
  report.steps.push({ step: 'after-mira', state: await state() });

  // H1：屏幕内任务目标标记（金色下指箭头 + 距离）
  const guideSlime = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const m = g.monsters.find((mm) => !mm.dead && mm.kind === 'slime');
    return m ? { x: m.x / 16, y: m.y / 16 } : null;
  });
  if (guideSlime) {
    await warps(guideSlime.x, guideSlime.y - 3.2);
    await sleep(320);
    await shot('06c-guide-onscreen.png');
    report.steps.push({ step: 'guide-onscreen', info: await page.evaluate(() => window.__pixelIsekai.game.buildGuide()) });
  }

  // 魔物战斗：warp 到池塘边史莱姆左侧，先按 D 面向右侧，再 J 挥剑
  const slime = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const m = g.monsters.find((mm) => mm.kind === 'slime' && !mm.dead);
    return { x: m.x / 16, y: m.y / 16, hp: m.hp, id: g.monsters.indexOf(m) };
  });
  await warps(slime.x - 1.6, slime.y);
  await hold('d', 90);
  await sleep(150);
  await shot('07-monster-approach.png');
  for (let i = 0; i < 8; i++) {
    const dead = await page.evaluate((id) => window.__pixelIsekai.game.monsters[id].dead, slime.id);
    if (dead) break;
    await page.keyboard.press('j');
    await sleep(120);
    if (i === 1) await shot('08-combat-slash.png');
    await sleep(340);
  }
  const afterSlime = await page.evaluate((id) => {
    const g = window.__pixelIsekai.game;
    const m = g.monsters[id];
    return { dead: m.dead, hp: m.hp, kills: g.quest.kills, coins: g.items.coin, pickups: g.pickups.length };
  }, slime.id);
  report.steps.push({ step: 'combat-slime', info: afterSlime, state: await state() });
  await shot('09-combat-after.png');

  // 火球：warp 到另一只史莱姆左侧 3 格并朝右，K 释放
  const slime2 = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const alive = g.monsters.filter((mm) => !mm.dead && mm.kind === 'slime');
    const m = alive[0];
    return m ? { x: m.x / 16, y: m.y / 16, hp: m.hp, id: g.monsters.indexOf(m) } : null;
  });
  if (slime2) {
    await warps(slime2.x - 3, slime2.y);
    await hold('d', 70);
    await sleep(80);
    await page.keyboard.press('k');
    await sleep(170);
    await shot('10-fireball.png');
    // M3：冷却中再按 K 应有「火球冷却中」飘字（不再静默吞键）
    await page.keyboard.press('k');
    await sleep(70);
    const cdFeedback = await page.evaluate(() => ({
      castCd: window.__pixelIsekai.game.player.castCd,
      floaters: window.__pixelIsekai.game.floaters.map((f) => f.text),
    }));
    await shot('10b-fireball-cooldown.png');
    report.steps.push({ step: 'fireball-cooldown-feedback', info: cdFeedback });
    await sleep(520);
    const fb = await page.evaluate((id) => {
      const g = window.__pixelIsekai.game;
      const m = g.monsters[id];
      return { hpBefore: null, hpAfter: m.hp, dead: m.dead, mp: Math.round(g.player.mp) };
    }, slime2.id);
    report.steps.push({ step: 'fireball-hit-check', info: { hpBefore: slime2.hp, ...fb }, state: await state() });
  }
  const items1 = await state();
  report.steps.push({ step: 'after-fireball', state: items1 });

  // 连续击杀 3 只魔物推进主线（自动化辅助：靠近每只魔物后 J）
  for (let round = 0; round < 6; round++) {
    const cur = await state();
    if (cur.quest.stage >= 2) break;
    const m = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      const alive = g.monsters.filter((mm) => !mm.dead);
      if (!alive.length) return null;
      alive.sort((a, b) => Math.hypot(a.x - g.player.x, a.y - g.player.y) - Math.hypot(b.x - g.player.x, b.y - g.player.y));
      return { x: alive[0].x / 16, y: alive[0].y / 16, kind: alive[0].kind };
    });
    if (!m) break;
    await warps(m.x - 1.1, m.y);
    for (let i = 0; i < 12; i++) {
      const done = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        return g.quest.stage >= 2;
      });
      if (done) break;
      await page.keyboard.press('j');
      await sleep(450);
    }
  }
  report.steps.push({ step: 'after-grind', state: await state() });

  // 地牢入口
  await warps(84, 40.8);
  await sleep(400);
  await shot('11-dungeon.png');
  await press('e', 450);
  await sleep(400);
  await advanceDialogue(10, 180);
  await sleep(250);
  report.steps.push({ step: 'after-dungeon', state: await state() });

  // 遗迹 + 觉醒者
  await warps(15.2, 18.6);
  await sleep(400);
  await shot('11b-ruins.png');
  await press('e', 500);
  await sleep(600);
  await shot('12-dialogue-aila.png');
  await advanceDialogue(14, 200);
  await sleep(300);
  await shot('13-ruins-after-aila.png');
  report.steps.push({ step: 'after-aila', state: await state() });

  // 行囊三页签 + 阅读旧卷轴（M4：旧卷轴有用途）
  await warps(38, 45);
  await sleep(300);
  await press('b', 350);
  await shot('14-panel-bag.png');
  await press('r', 450);
  const scrollMode = await page.evaluate(() => ({
    mode: window.__pixelIsekai.game.mode,
    speaker: window.__pixelIsekai.game.dialogue?.lines?.[0]?.speaker ?? null,
  }));
  await shot('14b-scroll-read.png');
  await advanceDialogue(8, 180);
  await sleep(200);
  report.steps.push({ step: 'scroll-read', info: scrollMode, state: await state() });
  await press('b', 300);
  await press('2', 300);
  await shot('15-panel-skills.png');
  await press('3', 300);
  await shot('16-panel-equip.png');
  report.steps.push({ step: 'panel', state: await state() });
  await press('b', 250);

  // M4：行商交易（莉莉）——买药水 + 卖素材
  await page.evaluate(() => window.__pixelIsekai.game.debugTalk('lily'));
  await sleep(300);
  await shot('16b-shop.png');
  const shopBefore = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.items.gel = Math.max(1, g.items.gel);
    return { mode: g.mode, coin: g.items.coin, potion: g.items.potion, gel: g.items.gel };
  });
  await press('1', 220);
  const shopAfterBuy = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { coin: g.items.coin, potion: g.items.potion, msg: g.shopMsg };
  });
  await press('2', 220);
  const shopAfterSell = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { coin: g.items.coin, gel: g.items.gel, msg: g.shopMsg };
  });
  await shot('16c-shop-after.png');
  await press('Escape', 250);
  report.steps.push({
    step: 'shop',
    info: { before: shopBefore, afterBuy: shopAfterBuy, afterSell: shopAfterSell, modeAfter: await page.evaluate(() => window.__pixelIsekai.game.mode) },
  });

  // 暂停 + 操作说明 + 音效开关 + 返回标题二次确认（M5）
  await press('Escape', 300);
  await shot('17-pause.png');
  await press('s', 150);
  await press('Enter', 300);
  await shot('18-help.png');
  await press('Escape', 200);
  // 暂停菜单 sel 仍为 1（操作说明）→ 下移到 2（音效）
  await press('s', 140);
  await press('Enter', 200);
  const audioOff = await page.evaluate(() => window.__pixelIsekai.game.audio.isEnabled);
  await press('Enter', 200);
  const audioOn = await page.evaluate(() => window.__pixelIsekai.game.audio.isEnabled);
  // 下移到 3（返回标题）→ Enter 弹确认 → 默认「取消」→ Enter 回到暂停
  await press('s', 140);
  await press('Enter', 280);
  await shot('17b-pause-confirm.png');
  const confirm0 = await page.evaluate(() => window.__pixelIsekai.game.pauseConfirm);
  await press('Enter', 220);
  const afterCancel = await page.evaluate(() => ({
    pauseConfirm: window.__pixelIsekai.game.pauseConfirm,
    mode: window.__pixelIsekai.game.mode,
  }));
  await press('Escape', 220);
  report.steps.push({ step: 'pause-audio-confirm', info: { audioOff, audioOn, confirm0, afterCancel }, state: await state() });
  report.steps.push({ step: 'after-pause', state: await state() });

  // 传送门夜景（保证是夜晚）
  await page.evaluate(() => window.__pixelIsekai.game.debugClock(21.5));
  await warps(63, 32.6);
  await sleep(500);
  await shot('19-portal-night.png');
  // 广场夜景 + 对话（罗莎）
  await warps(38, 45);
  await sleep(500);
  await shot('20-plaza-night.png');
  // 白天对照
  await page.evaluate(() => window.__pixelIsekai.game.debugClock(12));
  await warps(38, 45);
  await sleep(400);
  await shot('21-plaza-day.png');

  // 夜间魔物对比度（L4）：靠近一只史莱姆取景
  await page.evaluate(() => window.__pixelIsekai.game.debugClock(21.5));
  const nightSlime = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const m = g.monsters.find((mm) => !mm.dead && mm.kind === 'slime');
    return m ? { x: m.x / 16, y: m.y / 16 } : null;
  });
  if (nightSlime) {
    await warps(nightSlime.x - 2.2, nightSlime.y + 0.4);
    await sleep(350);
    await shot('20b-night-monster.png');
  }

  // 世界边缘裂隙（阶段 4）→ 终章 + 像素故障；再次触碰不再重复终章
  await warps(5.2, 46);
  await sleep(300);
  await press('e', 400);
  await sleep(200);
  await shot('22-rift-ending-dialogue.png');
  await advanceDialogue(8, 170);
  await sleep(60);
  await shot('22-glitch-rift.png');
  await sleep(500);
  await shot('23-glitch-rift-2.png');
  report.steps.push({ step: 'after-rift', state: await state() });
  await press('e', 350);
  await advanceDialogue(6, 160);
  await sleep(200);
  report.steps.push({ step: 'rift-repeat', state: await state() });

  // 酒馆回血对话
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.hp = 40;
    g.player.mp = 5;
  });
  await warps(55.4, 61.6);
  await sleep(250);
  await press('e', 450);
  await sleep(500);
  await shot('24-dialogue-rosa.png');
  await advanceDialogue(8, 180);
  await sleep(250);
  report.steps.push({ step: 'after-rosa', state: await state() });

  // 药草园：采月光草
  await warps(16, 64.4);
  await sleep(300);
  await shot('25-herb-garden.png');
  await press('e', 300);
  report.steps.push({ step: 'after-herb', state: await state() });
  await shot('25b-herb-collected.png');

  // 回复药水（H）
  const hpBeforePotion = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.hp = 50;
    return { hp: g.player.hp, potions: g.items.potion };
  });
  await press('h', 250);
  const hpAfterPotion = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { hp: g.player.hp, potions: g.items.potion };
  });
  report.steps.push({ step: 'potion', info: { before: hpBeforePotion, after: hpAfterPotion }, state: await state() });

  // 再击杀一只史莱姆验证升级（Lv.2）
  for (let round = 0; round < 4; round++) {
    const lv = await page.evaluate(() => window.__pixelIsekai.game.player.level);
    if (lv >= 2) break;
    const m = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      const alive = g.monsters.filter((mm) => !mm.dead && mm.kind === 'slime');
      const mm = alive[0];
      return mm ? { x: mm.x / 16, y: mm.y / 16 } : null;
    });
    if (!m) break;
    await warps(m.x - 1.5, m.y);
    await hold('d', 80);
    for (let i = 0; i < 10; i++) {
      const deadOrLv = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        return g.player.level >= 2 || g.quest.totalKills >= 4;
      });
      if (deadOrLv) break;
      await page.keyboard.press('j');
      await sleep(440);
    }
  }
  await sleep(300);
  await shot('26-levelup.png');
  report.steps.push({ step: 'levelup', state: await state() });

  report.finalState = await state();
} catch (err) {
  report.failed = String(err);
  try {
    await shot('99-failure.png');
  } catch {
    /* ignore */
  }
}

await browser.close();
fs.writeFileSync(path.join(SHOTS, 'playtest-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ failed: report.failed || null, consoleErrors, pageErrors, steps: report.steps.map((s) => ({ step: s.step, mode: s.state?.mode, quest: s.state?.quest, player: s.state?.player })) }, null, 2));
