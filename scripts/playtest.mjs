// 《像素尽头》v1.2 无头试玩脚本：现代幕（高清 key art + 共情剧情 + 跳过回放卡）→ 落镇（现代冲锋衣/无剑/无魔法/0 金币）
// → 罗兰/米拉登记（预支 20）→ 格伦买剑 12（J 解锁）→ 莉莉买旧冒险装 8（换装、0 金币、冲锋衣入行囊）→ 露娜学火球（K 解锁）
// → 米拉接清剿 + 试用药 → 3 杀 → 地牢入口 → 艾拉 → 加点/改写 → 2 据点 → reload → 夜潮 → 加固 → 地牢 Boss → 镇子定稿
// → 行囊/卷轴/商店/暂停/药水/采集回归 → 槽位导出/导入/删除/读取 + v1.1 旧档迁移 → 终章（8:47 惊醒）→ 通关画面 → 后日谈 → 触屏。
// 运行：node scripts/playtest.mjs [baseUrl]
import { checkGrowth, checkForgeTouch } from './playtest-v17.mjs';
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, '.shots');
const VERIFY = path.join(ROOT, '.verify');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(VERIFY, { recursive: true });
const BASE = process.argv[2] || 'http://localhost:5184';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ANCHORS = {
  camp: { tx: 272, tz: 200 },
  pond: { tx: 188, tz: 70 },
  ruins: { tx: 82, tz: 76 },
  gate: { tx: 324.6, tz: 159.6 },
};

// Default delivery always uses the installed Chrome. For a verified cloud
// machine, an explicitly selected official Chromium executable is permitted;
// retain every original WebGPU, gameplay and capture assertion.
const verifyBrowser = process.env.PIXEL_VERIFY_BROWSER;
const verifyVulkan = process.env.PIXEL_VERIFY_VULKAN === '1';
const browser = await chromium.launch({
  ...(verifyBrowser ? { executablePath: verifyBrowser } : { channel: 'chrome' }),
  ...(verifyVulkan ? { args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--enable-features=Vulkan', '--use-vulkan=swiftshader'] } : {}),
  headless: true,
});
const captureTimeout = Math.min(180000, Math.max(30000, Number(process.env.PIXEL_VERIFY_SCREENSHOT_TIMEOUT_MS) || 30000));
// Keep the same logical 480×270 viewport. On Actions use an integer 2×
// backing so a software compositor can capture the dungeon without stalling.
const onActions = process.env.GITHUB_ACTIONS === 'true';
const viewport = onActions ? { width: 960, height: 540 } : { width: 1440, height: 810 };
const context = await browser.newContext({
  viewport,
  deviceScaleFactor: 1,
  acceptDownloads: true,
});
const page = await context.newPage();
const consoleErrors = [];
const pageErrors = [];
const networkErrors = [];
context.on('requestfailed', (req) => networkErrors.push({ url: req.url(), error: req.failure() }));
context.on('response', (r) => {
  if (r.status() >= 400) networkErrors.push({ url: r.url(), status: r.status() });
});
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => pageErrors.push(String(e)));

const report = { base: BASE, version: 'v1.15.8', viewport, steps: [], checks: [], consoleErrors, pageErrors };
let shotNo = 0;
const shot = async (name) => {
  shotNo++;
  const file = `v17-${String(shotNo).padStart(2, '0')}-${name}.png`;
  if (onActions) console.log('Capturing', file, viewport.width, await page.getAttribute('body', 'data-renderer'));
  await page.screenshot({ path: path.join(SHOTS, file), timeout: captureTimeout });
  return file;
};
const check = (name, cond, info) => {
  const entry = { name, ok: !!cond, info: info === undefined ? null : info };
  report.checks.push(entry);
  if (!cond) throw new Error(`check failed: ${name} :: ${JSON.stringify(info)}`);
};
const step = async (name, extra = {}) => {
  report.steps.push({ step: name, state: await state(), ...extra });
};

const state = async () =>
  page.evaluate(() => {
    const g = window.__pixelIsekai?.game;
    if (!g) return null;
    const caps = Object.entries(g.strongholds).filter(([, s]) => s.captured);
    const inv = g.mode === 'panel' ? g.buildInventory() : null;
    return {
      mode: g.mode,
      inDungeon: g.inDungeon,
      player: {
        x: Math.round(g.player.x),
        y: Math.round(g.player.y),
        hp: Math.round(g.player.hp),
        maxHp: g.player.maxHp,
        mp: Math.round(g.player.mp),
        maxMp: g.player.maxMp,
        level: g.player.level,
        exp: g.player.exp,
        attackT: Number(g.player.attackT.toFixed(2)),
        castT: Number(g.player.castT.toFixed(2)),
      },
      equipment: { ...g.equipment },
      ownedWeapons: [...g.ownedWeapons],
      skillSlots: [...g.skillSlots],
      comboHits: g.comboHits,
      lockName: g.debugLockName ? g.debugLockName() : null,
      skillCd: { ...g.player.skillCd },
      attackStage: g.player.attackStage,
      comboNext: g.player.comboNext,
      starlightT: Number((g.player.starlightT ?? 0).toFixed(2)),
      heroSheet: g.heroCell() === 0 ? 'civil' : 'hero',
      heroPortrait: g.heroPortrait(),
      quest: { ...g.quest },
      items: { ...g.items },
      flags: { ...g.flags },
      skills: { ...g.skills },
      skillPoints: g.skillPoints,
      day: g.day,
      hours: Number(g.hours.toFixed(2)),
      absTime: Number(g.absTime().toFixed(2)),
      nextTideAbs: g.nextTideAbs,
      captured: caps.map(([id]) => id),
      strongholds: JSON.parse(JSON.stringify(g.strongholds)),
      tide: { ...g.tide },
      activeSlot: g.activeSlot,
      titleSel: g.titleSel,
      slotMode: g.slotMode,
      slotSel: g.slotSel,
      slotConfirm: g.slotConfirm,
      slotMsg: g.slotMsg,
      panelTab: g.panelTab,
      skillSel: g.skillSel,
      pauseSel: g.pauseSel,
      pauseConfirm: g.pauseConfirm,
      dialogue: g.dialogue
        ? {
            speaker: g.dialogue.lines[g.dialogue.index]?.speaker,
            text: g.dialogue.lines[g.dialogue.index]?.text,
            lines: g.dialogue.lines.map((l) => l.text),
          }
        : null,
      prompt: g.mode === 'play' && !g.inDungeon ? g.currentPrompt() : null,
      guide: g.mode === 'play' && !g.inDungeon && typeof g.buildGuide === 'function' ? g.buildGuide() : null,
      floaters: g.floaters.map((f) => f.text),
      thought: g.thought ? g.thought.text : null,
      audioEnabled: g.audio.isEnabled,
      swordDmg: g.swordDamage(),
      fireDmg: g.fireballDamage(),
      projectiles: g.projectiles.map((p) => ({ owner: p.owner, kind: p.kind })),
      monstersAlive: g.monsters.filter((m) => !m.dead).length,
      tideErasers: g.monsters.filter((m) => !m.dead && m.role === 'tide').length,
      guards: g.monsters.filter((m) => !m.dead && m.role === 'guard').map((m) => `${m.strongholdId}`),
      prologue: g.prologue
        ? {
            phase: g.prologue.phase,
            sel: g.prologue.sel,
            visited: { ...g.prologue.visited },
            canvasBeat: g.prologue.canvasBeat,
            dlg: !!g.prologue.dlg,
            dlgLines: g.prologue.dlg
              ? g.prologue.dlg.lines.map((l) => `${l.speaker}:${l.text}`).join('')
              : '',
            recapT: Number(g.prologue.recapT.toFixed(2)),
          }
        : null,
      modern: g.assets.modern
        ? {
            keyart: g.assets.modern.keyart
              ? [g.assets.modern.keyart.naturalWidth, g.assets.modern.keyart.naturalHeight]
              : null,
            phone: !!g.assets.modern.phone,
            canvas: !!g.assets.modern.canvas,
            window: !!g.assets.modern.window,
          }
        : null,
      heroCivilLoaded: !!g.assets.cast,
      cutsceneFlash: g.cutsceneFlash,
      inv: inv
        ? {
            items: inv.items.map((i) => i.name),
            equips: inv.equips.map((e) => ({ slot: e.slot, name: e.name, equipped: !!e.equipped })),
            skills: inv.skills.map((s) => ({ name: s.name, locked: !!s.locked, desc: s.desc })),
            stats: inv.stats,
            hero: inv.hero
              ? { outfit: inv.hero.outfit, swordDmg: inv.hero.swordDmg, fireDmg: inv.hero.fireDmg }
              : null,
          }
        : null,
      title: g.titleView(),
      slots: g.slotsView(),
      canvasCss: (() => {
        const c = document.getElementById('game-canvas-webgpu');
        return c ? { w: c.style.width, h: c.style.height, bw: c.width, bh: c.height } : null;
      })(),
    };
  });

const warps = async (tx, tz) => {
  await page.evaluate(([x, z]) => window.__pixelIsekai.game.debugWarp(x, z), [tx, tz]);
  await sleep(110);
};
const press = async (key, wait = 100) => {
  await page.keyboard.press(key);
  await sleep(wait);
};
const hold = async (key, ms) => {
  await page.keyboard.down(key);
  await sleep(ms);
  await page.keyboard.up(key);
};
const logicalClick = async (lx, ly) => {
  const box = await page.locator('#game-canvas-webgpu').boundingBox();
  await page.mouse.click(box.x + (lx / 480) * box.width, box.y + (ly / 270) * box.height);
};
const advanceDialogue = async (max = 40, wait = 120) => {
  for (let i = 0; i < max; i++) {
    const mode = await page.evaluate(() => window.__pixelIsekai.game.mode);
    if (mode !== 'dialogue') return;
    await page.keyboard.press('e');
    await sleep(wait);
  }
};
const advancePrologue = async (max = 40) => {
  for (let i = 0; i < max; i++) {
    const info = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      return { mode: g.mode, dlg: !!(g.prologue && g.prologue.dlg), phase: g.prologue?.phase ?? null };
    });
    if (info.mode !== 'prologue' || info.phase !== 'explore' || !info.dlg) return;
    await page.keyboard.press('e');
    await sleep(160);
  }
};

/** 通用战斗循环：不在地牢时用 debugWarp 靠近；地牢内直接放置玩家（测试专用）。每次攻击前回满测试血量避免意外死亡。 */
const warpNear = async (tx, ty) => {
  const inD = await page.evaluate(() => window.__pixelIsekai.game.inDungeon);
  if (!inD) {
    await page.evaluate(([x, z]) => window.__pixelIsekai.game.debugWarp(x, z), [tx - 1.15, ty]);
  } else {
    await page.evaluate(
      ([x, y]) => {
        const g = window.__pixelIsekai.game;
        const d = g.dungeon.data;
        g.player.x = Math.max(40, Math.min(d.width - 40, x * 16 - 14));
        g.player.y = Math.max(40, Math.min(d.height - 40, y * 16 + 8));
        g.camera.move(Math.max(0, Math.min(Math.max(0, d.width - 480), g.player.x - 240)), Math.max(0, Math.min(Math.max(0, d.height - 270), g.player.y - 135)));
      },
      [tx, ty],
    );
  }
  await sleep(60);
};

const attackLoop = async (getTarget, arg, maxIters = 24, opts = {}) => {
  const hitWait = opts.hitWait ?? 450;
  for (let i = 0; i < maxIters; i++) {
    const mode = await page.evaluate(() => window.__pixelIsekai.game.mode);
    if (mode !== 'play') return i;
    const t = await page.evaluate(getTarget, arg);
    if (!t) return i;
    await warpNear(t.tx, t.ty);
    await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.player.hp = g.player.maxHp;
      if (g.player.mp < 8) g.player.mp = g.player.maxMp;
    });
    await hold('d', 70);
    if (opts.rewrite) {
      const ok = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        return g.flags.rewriteUnlocked && g.player.rewriteCd <= 0 && g.player.mp >= 6;
      });
      if (ok) await page.keyboard.press('l');
    }
    await page.keyboard.press(opts.fire ? 'k' : 'j');
    await sleep(hitWait);
  }
  return maxIters;
};

/** 只击杀一只目标：以 quest.totalKills 增加为完成条件 */
const attackOne = async (getTarget, arg, maxHits = 12) => {
  const before = await page.evaluate(() => window.__pixelIsekai.game.quest.totalKills);
  for (let i = 0; i < maxHits; i++) {
    const info = await page.evaluate((b) => {
      const g = window.__pixelIsekai.game;
      return { done: g.quest.totalKills > b || g.mode !== 'play' };
    }, before);
    if (info.done) return true;
    const t = await page.evaluate(getTarget, arg);
    if (!t) return true;
    await warpNear(t.tx, t.ty);
    await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.player.hp = g.player.maxHp;
    });
    await hold('d', 70);
    await page.keyboard.press('j');
    await sleep(450);
  }
  return false;
};

const nearestMonster = (kindFilter) => {
  const g = window.__pixelIsekai.game;
  const p = g.player;
  const alive = g.monsters.filter(
    (m) => !m.dead && m.role !== 'tide' && (!kindFilter || m.kind === kindFilter),
  );
  alive.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  const m = alive[0];
  return m ? { tx: m.x / 16, ty: m.y / 16, kind: m.kind, name: m.name } : null;
};
const guardOf = (id) => {
  const g = window.__pixelIsekai.game;
  const m = g.monsters.find((mm) => !mm.dead && mm.role === 'guard' && mm.strongholdId === id);
  return m ? { tx: m.x / 16, ty: m.y / 16, kind: m.kind, name: m.name } : null;
};
const eraserTarget = () => {
  const g = window.__pixelIsekai.game;
  const p = g.player;
  const alive = g.monsters.filter((m) => !m.dead && m.role === 'tide');
  alive.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  const m = alive[0];
  return m ? { tx: m.x / 16, ty: m.y / 16, name: m.name } : null;
};
const dungeonMonsterTarget = () => {
  const g = window.__pixelIsekai.game;
  const d = g.dungeon;
  if (!d) return null;
  const alive = d.monsters.filter((m) => !m.dead && m.role !== 'boss' && m.role !== 'summon');
  const m = alive[0];
  return m ? { tx: m.x / 16, ty: m.y / 16, name: m.name } : null;
};
const bossTarget = () => {
  const g = window.__pixelIsekai.game;
  const b = g.dungeon?.boss;
  return b && !b.dead ? { tx: b.x / 16, ty: b.y / 16, name: b.name } : null;
};

import { playArrival } from './verify/playArrival.mjs';
import { playBattle } from './verify/playBattle.mjs';
import { playNightTide } from './verify/playNightTide.mjs';
import { playSaves } from './verify/playSaves.mjs';
import { playTouch } from './verify/playTouch.mjs';
try {
  const { s, firstKill } = await playArrival({
    BASE,
    sleep,
    page,
    shot,
    check,
    step,
    state,
    warps,
    press,
    logicalClick,
    advanceDialogue,
    advancePrologue,
    attackLoop,
    attackOne,
    nearestMonster,
  });
  await playBattle({
    sleep,
    ANCHORS,
    page,
    shot,
    check,
    step,
    state,
    warps,
    press,
    logicalClick,
    advanceDialogue,
    attackLoop,
    nearestMonster,
    guardOf,
    s,
  });
  await playNightTide({
    sleep,
    ANCHORS,
    page,
    report,
    shot,
    check,
    step,
    state,
    warps,
    press,
    advanceDialogue,
    attackLoop,
    eraserTarget,
    dungeonMonsterTarget,
    bossTarget,
    s,
  });
  await playSaves({
    path,
    fs,
    VERIFY,
    sleep,
    page,
    report,
    shot,
    check,
    step,
    state,
    warps,
    press,
    logicalClick,
    advanceDialogue,
    s,
    firstKill,
  });
  await playTouch({
    checkGrowth,
    checkForgeTouch,
    path,
    SHOTS,
    BASE,
    sleep,
    browser,
    context,
    page,
    consoleErrors,
    pageErrors,
    networkErrors,
    report,
    shot,
    check,
    nextShot: () => ++shotNo,
  });
} catch (err) {
  report.failed = String(err && err.stack ? err.stack : err);
  try {
    await shot('failure');
  } catch {
    /* ignore */
  }
}

report.networkErrors = networkErrors;
report.consoleErrors = consoleErrors;
report.pageErrors = pageErrors;
await browser.close();
fs.writeFileSync(path.join(VERIFY, 'v17-playtest-report.json'), JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(SHOTS, 'playtest-v17-report.json'), JSON.stringify(report, null, 2));
console.log(
  JSON.stringify(
    {
      failed: report.failed || null,
      checks: report.checks.length,
      failedChecks: report.checks.filter((c) => !c.ok),
      consoleErrors,
      pageErrors,
      steps: report.steps.map((s) => s.step),
      shots: shotNo,
    },
    null,
    2,
  ),
);
if (report.failed || report.checks.some((c) => !c.ok)) process.exitCode = 1;
