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
const NEXT_CANVAS_V12 = 'NEXT CANVAS: ? / 96×96 GRID · 1536×1536 / UNTITLED';

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [];
const pageErrors = [];
const networkErrors = [];
context.on('requestfailed', req => networkErrors.push({ url: req.url(), error: req.failure() }));
context.on('response', r => { if (r.status() >= 400) networkErrors.push({ url: r.url(), status: r.status() }); });
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => pageErrors.push(String(e)));

const report = { base: BASE, version: 'v1.7.0', steps: [], checks: [], consoleErrors, pageErrors };
let shotNo = 0;
const shot = async (name) => {
  shotNo++;
  const file = `v17-${String(shotNo).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: path.join(SHOTS, file) });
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
      heroActionsLoaded: !!g.assets.heroActions,
      heroCivilActionsLoaded: !!g.assets.heroCivilActions,
      heroSheet: g.assets.heroCivil && g.heroSheet() === g.assets.heroCivil ? 'civil' : 'hero',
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
            dlgLines: g.prologue.dlg ? g.prologue.dlg.lines.map((l) => `${l.speaker}:${l.text}`).join('') : '',
            recapT: Number(g.prologue.recapT.toFixed(2)),
          }
        : null,
      modern: g.assets.modern
        ? {
            keyart: g.assets.modern.keyart ? [g.assets.modern.keyart.naturalWidth, g.assets.modern.keyart.naturalHeight] : null,
            phone: !!g.assets.modern.phone,
            canvas: !!g.assets.modern.canvas,
            window: !!g.assets.modern.window,
          }
        : null,
      heroCivilLoaded: !!g.assets.heroCivil,
      cutsceneFlash: g.cutsceneFlash,
      inv: inv
        ? {
            items: inv.items.map((i) => i.name),
            equips: inv.equips.map((e) => ({ slot: e.slot, name: e.name, equipped: !!e.equipped })),
            skills: inv.skills.map((s) => ({ name: s.name, locked: !!s.locked, desc: s.desc })),
            stats: inv.stats,
            hero: inv.hero ? { outfit: inv.hero.outfit, swordDmg: inv.hero.swordDmg, fireDmg: inv.hero.fireDmg } : null,
          }
        : null,
      title: g.titleView(),
      slots: g.slotsView(),
      canvasCss: (() => {
        const c = document.getElementById('game-canvas');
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
  const box = await page.locator('#game-canvas').boundingBox();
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
        g.cam.x = Math.max(0, Math.min(Math.max(0, d.width - 480), g.player.x - 240));
        g.cam.y = Math.max(0, Math.min(Math.max(0, d.height - 270), g.player.y - 135));
      },
      [tx, ty]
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
  const alive = g.monsters.filter((m) => !m.dead && m.role !== 'tide' && (!kindFilter || m.kind === kindFilter));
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

try {
  // ================= 标题 / 新游戏 / 序章（现代高清 key art） =================
  await page.goto(BASE, { waitUntil: 'load', timeout: 20000 });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await sleep(800);
  await shot('title');
  let s = await state();
  check('title mode', s.mode === 'title', s.mode);
  check('title menu (no save): 新游戏 / 存档管理', JSON.stringify(s.title.items.map((i) => i.label)) === JSON.stringify(['新游戏', '存档管理']), s.title.items);
  check('modern key art loaded 1920x1080 + crops', !!s.modern && s.modern.keyart && s.modern.keyart[0] === 1920 && s.modern.keyart[1] === 1080 && s.modern.phone && s.modern.canvas && s.modern.window, s.modern);
  check('hero-civil sprite + HD portrait loaded', s.heroCivilLoaded && s.heroSheet === 'civil' && s.heroPortrait === 16, { heroCivilLoaded: s.heroCivilLoaded, heroSheet: s.heroSheet, portrait: s.heroPortrait });
  const actionAssets = await page.evaluate(() => {
    const a = window.__pixelIsekai.assets;
    const dim = (img) => (img ? [img.naturalWidth, img.naturalHeight] : null);
    return { hero: dim(a.heroActions), civil: dim(a.heroCivilActions) };
  });
  check('v1.6 Doubao action sheets loaded (4×4, 288×384)', actionAssets.hero && actionAssets.hero[0] === 288 && actionAssets.hero[1] === 384 && actionAssets.civil && actionAssets.civil[0] === 288 && actionAssets.civil[1] === 384, actionAssets);
  await step('title');

  await logicalClick(240, 124);
  await sleep(350);
  s = await state();
  check('slots panel after clicking 新游戏', s.mode === 'slots' && s.slotMode === 'new', { mode: s.mode, slotMode: s.slotMode });
  await shot('slots-new');
  await press('Enter', 600);
  s = await state();
  check('prologue starts (slot 1)', s.mode === 'prologue' && s.prologue && s.activeSlot === 0, { mode: s.mode, activeSlot: s.activeSlot });
  check('v6 save created at prologue start (stage 0, no gear, 0 coin, default slots)', await page.evaluate(() => {
    const raw = window.localStorage.getItem('pixel-isekai-save-slot-0');
    const d = raw ? JSON.parse(raw) : null;
    return !!d && d.version === 6 && d.prologueSeen === false && d.quest.stage === 0 && d.items.coin === 0 && d.items.potion === 0 && d.equipment.sword === false && d.equipment.cloak === false && d.equipment.weapon === '' && d.equipment.outfit === 'civil' && Array.isArray(d.ownedWeapons) && d.ownedWeapons.length === 0 && JSON.stringify(d.skillSlots) === JSON.stringify(['fire', 'rewrite', 'jump_slash']) && d.flags.swordBought === false && Array.isArray(d.explored) && d.explored.length === 24 && !!d.discoveries;
  }), null);
  await step('new-game-prologue');

  // 序章：等章节卡结束 → E 与手机对话（手机特写）→ 便签 → 窗 → 画布
  await sleep(2800);
  await press('e', 500);
  s = await state();
  check('phone dialogue opened (civil empathy beats)', s.prologue && s.prologue.dlg === true && s.prologue.sel === 0, s.prologue);
  const phoneText = s.prologue.dlgLines;
  check('phone lines mention 9 点 / 房租 / 妈妈 / 够用', phoneText.includes('9 点') && phoneText.includes('房东') && phoneText.includes('够不够') && phoneText.includes('够用'), phoneText);
  await shot('prologue-phone');
  await advancePrologue(16);
  await press('d', 220);
  s = await state();
  check('A/D selects next hotspot (note)', s.prologue.sel === 1, s.prologue);
  await press('e', 420);
  s = await state();
  check('desk note dialogue (promise / bills)', s.prologue.dlg === true && s.prologue.dlgLines.includes('答应过自己') && s.prologue.dlgLines.includes('账单'), s.prologue.dlgLines);
  await shot('prologue-note');
  await advancePrologue(16);
  await logicalClick(120, 70);
  await sleep(400);
  s = await state();
  check('window dialogue via click', s.prologue.dlg === true && s.prologue.dlgLines.includes('像素'), s.prologue.dlgLines);
  await shot('prologue-window');
  await advancePrologue(16);
  await logicalClick(406, 110);
  await sleep(900);
  s = await state();
  check('canvas beat 1 (ink drop + blue-cloak figure moved)', s.prologue && s.prologue.canvasBeat === 1 && s.prologue.dlg === true, s.prologue);
  check('canvas dialogue mentions 不属于你的墨 / 少年时', s.prologue.dlgLines.includes('不属于你的墨') && s.prologue.dlgLines.includes('少年时'), s.prologue.dlgLines);
  await shot('prologue-canvas');
  await advancePrologue(40);
  s = await state();
  check('prologue transition started after watched', s.prologue && s.prologue.phase === 'transition', s.prologue);
  await sleep(650);
  await shot('prologue-transition');
  await sleep(3000);
  s = await state();
  check('entered Dawnstar after prologue', s.mode === 'play' && s.prologue === null, { mode: s.mode, prologue: s.prologue });
  check('landed in modern windbreaker, no sword / no magic / 0 coin / 0 potion', s.quest.stage === 0 && s.heroSheet === 'civil' && s.heroPortrait === 16 && s.equipment.sword === false && s.equipment.cloak === false && s.items.coin === 0 && s.items.potion === 0 && s.swordDmg === 0 && s.flags.fireLearned === false, { stage: s.quest.stage, eq: s.equipment, items: s.items, swordDmg: s.swordDmg, sheet: s.heroSheet, portrait: s.heroPortrait });
  check('prologue watched flag saved (v2)', await page.evaluate(() => {
    const d = JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-0'));
    return d.version === 6 && d.prologueSeen === true && d.prologueMode === 'watched';
  }), null);
  const groundRendered = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 270;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    g.world.drawStatic(x, Math.round(g.cam.x), Math.round(g.cam.y));
    const d = x.getImageData(0, 0, 480, 270).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return { n, total: 480 * 270 };
  });
  check('ground static rendered (map chunks not blank)', groundRendered.n > groundRendered.total * 0.5, groundRendered);
  await sleep(400);
  await shot('dawnstar-civil');
  await step('prologue-watched');

  // ================= 落镇：J/K 拦截 → 罗兰 / 世界边缘 → 米拉登记 =================
  await press('j', 160);
  s = await state();
  check('J blocked before sword purchase (hint)', s.player.attackT === 0 && s.floaters.some((f) => f.includes('手里没家伙')), { attackT: s.player.attackT, floaters: s.floaters });
  await sleep(450);
  await press('k', 180);
  s = await state();
  check('K blocked before learning fireball (hint)', s.projectiles.length === 0 && s.floaters.some((f) => f.includes('不会魔法')), { projectiles: s.projectiles, floaters: s.floaters });
  await sleep(300);

  await warps(161, 156.3);
  await sleep(220);
  s = await state();
  check('near Roland prompt', !!s.prompt && s.prompt.includes('罗兰'), s.prompt);
  await press('e', 420);
  await sleep(300);
  s = await state();
  check('Roland tells newcomer to register with Mira', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('米拉') && s.dialogue.lines.join('').includes('登记'), s.dialogue && s.dialogue.lines);
  await shot('roland-dialogue');
  await advanceDialogue(12, 130);

  await warps(6.2, 162);
  await sleep(160);
  s = await state();
  check('stage 0 newcomer is turned back from world edge by guard', s.player.x >= Math.floor(7.2 * 16) && s.mode === 'play', { x: s.player.x, y: s.player.y });

  await warps(154, 155.4);
  await sleep(220);
  s = await state();
  check('near Mira prompt', !!s.prompt && s.prompt.includes('米拉'), s.prompt);
  await press('e', 420);
  await sleep(450);
  await shot('mira-dialogue');
  const miraLines = (await state()).dialogue.lines.join('');
  check('Mira intro: 预支 20 金币 / 学徒短剑 12 / 旧冒险装 8 / 不白给饭', miraLines.includes('预支 20 金币') && miraLines.includes('12 金币') && miraLines.includes('8 金币') && miraLines.includes('不白给饭'), miraLines.slice(0, 220));
  await press('Escape', 220);
  const escGuard = await page.evaluate(() => ({ mode: window.__pixelIsekai.game.mode, stage: window.__pixelIsekai.game.quest.stage }));
  check('dialogue Esc only completes line', escGuard.mode === 'dialogue' && escGuard.stage === 0, escGuard);
  await advanceDialogue(24, 130);
  s = await state();
  check('Mira registration → stage 1 + 20 coin advance + 0 potion', s.quest.stage === 1 && s.items.coin === 20 && s.items.potion === 0, { stage: s.quest.stage, coin: s.items.coin, potion: s.items.potion });
  check('stage 1 guide exists (points to Geln first)', !!s.guide && s.guide.distTiles >= 1, s.guide);
  await step('after-mira');

  // ================= 格伦：12 金币买学徒短剑（J 解锁） =================
  await warps(174.5, 153);
  await sleep(240);
  s = await state();
  check('near Geln prompt', !!s.prompt && s.prompt.includes('格伦'), s.prompt);
  await press('e', 420);
  await sleep(350);
  await shot('geln-dialogue');
  const gelnLines = (await state()).dialogue.lines.join('');
  check('Geln dialogue: 学徒短剑 12 金币 + 教 J', gelnLines.includes('学徒短剑') && gelnLines.includes('12 金币') && gelnLines.includes('按 J'), gelnLines.slice(0, 180));
  const beforeSword = await state();
  await advanceDialogue(16, 140);
  await sleep(200);
  s = await state();
  check('bought 学徒短剑: -12 coin, sword equipped, swordDmg 6', beforeSword.items.coin === 20 && s.equipment.sword === true && s.flags.swordBought === true && s.items.coin === 8 && s.swordDmg === 6, { coin: s.items.coin, eq: s.equipment, dmg: s.swordDmg, flag: s.flags.swordBought });
  check('still in modern windbreaker before buying outfit', s.heroSheet === 'civil' && s.heroPortrait === 16, { sheet: s.heroSheet, portrait: s.heroPortrait, eq: s.equipment });
  await press('j', 150);
  s = await state();
  check('J unlocked after sword purchase', s.player.attackT > 0, { attackT: s.player.attackT });
  await sleep(380);
  await warps(164, 161.5);
  await sleep(300);
  await shot('before-outfit-civil');
  await step('after-sword');

  // ================= 莉莉：8 金币买旧冒险装（换装 + 冲锋衣收进背包） =================
  await page.evaluate(() => window.__pixelIsekai.game.debugTalk('lily'));
  await sleep(350);
  await shot('lily-dialogue');
  const lilyLines = (await state()).dialogue.lines.join('');
  check('Lily dialogue: 旧冒险装 8 金币 + 冲锋衣太扎眼', lilyLines.includes('旧冒险装') && lilyLines.includes('8 金币') && lilyLines.includes('冲锋衣'), lilyLines.slice(0, 180));
  await advanceDialogue(16, 140);
  await sleep(300);
  s = await state();
  check('bought outfit: coin 8→0, cloak on, maxHp 60→70, outfit flag', s.equipment.cloak === true && s.flags.outfitBought === true && s.items.coin === 0 && s.player.maxHp === 70, { eq: s.equipment, coin: s.items.coin, maxHp: s.player.maxHp, flag: s.flags.outfitBought });
  check('sprite + portrait switched to adventurer outfit', s.heroSheet === 'hero' && s.heroPortrait === 0, { sheet: s.heroSheet, portrait: s.heroPortrait });
  check('stage still 1 before learning fireball', s.quest.stage === 1, s.quest.stage);
  await warps(164, 161.5);
  await sleep(300);
  await shot('after-outfit-adventurer');

  await press('b', 320);
  await press('3', 280);
  s = await state();
  check('equipment page records 现代冲锋衣（已换下）', !!s.inv && s.inv.equips.some((e) => e.name.includes('现代冲锋衣（已换下）')) && s.inv.equips.find((e) => e.name.includes('学徒短剑')).equipped && s.inv.equips.find((e) => e.name.includes('旧冒险装')).equipped, s.inv && s.inv.equips);
  await shot('equip-page');
  await press('1', 260);
  s = await state();
  check('bag records 现代冲锋衣（已换下）', !!s.inv && s.inv.items.includes('现代冲锋衣（已换下）'), s.inv && s.inv.items);
  await shot('bag-page');
  await press('b', 260);

  // ================= 露娜：星辉试纸认墨 → 学火球（K 解锁） =================
  await warps(151, 180);
  await sleep(240);
  s = await state();
  check('near Luna prompt', !!s.prompt && s.prompt.includes('露娜'), s.prompt);
  await press('e', 420);
  await sleep(400);
  await shot('luna-dialogue');
  const lunaLines = (await state()).dialogue.lines.join('');
  check('Luna: 星辉认不认你 + 试纸亮 + 4MP / 7 伤 + 17 秒刷新', lunaLines.includes('星辉认不认你') && lunaLines.includes('纸亮了') && lunaLines.includes('4 点魔力') && lunaLines.includes('17 秒'), lunaLines.slice(0, 220));
  await advanceDialogue(24, 140);
  await sleep(320);
  s = await state();
  check('learned fireball → flag + stage 2 (go back to Mira)', s.flags.fireLearned === true && s.quest.stage === 2 && s.player.mp === 30, { fire: s.flags.fireLearned, stage: s.quest.stage, mp: s.player.mp });
  const mpBeforeK = s.player.mp;
  await press('k', 160);
  s = await state();
  check('K unlocked after learning fireball: cast + MP cost', s.player.castT > 0 && (s.player.mp < mpBeforeK - 2 || s.projectiles.some((p) => p.kind === 'fireball')), { castT: s.player.castT, mp: s.player.mp, mpBeforeK, projectiles: s.projectiles });
  await sleep(700);
  await step('after-luna');

  // ================= 米拉接清剿委托（1 瓶试用药） =================
  await warps(154, 155.4);
  await sleep(240);
  await press('e', 420);
  await sleep(400);
  const reportLines = (await state()).dialogue.lines.join('');
  check('Mira gives 清剿委托 + 回复药试用品', reportLines.includes('清剿委托') && reportLines.includes('试用品'), reportLines.slice(0, 180));
  await shot('mira-quest');
  await advanceDialogue(16, 140);
  await sleep(260);
  s = await state();
  check('accepted quest → stage 3, potion trial ×1', s.quest.stage === 3 && s.items.potion === 1, { stage: s.quest.stage, potion: s.items.potion });
  await step('quest-accepted');

  // ================= 第一次打怪：3 杀 → 阶段 4 + 尾款 =================
  const firstKill = await attackOne(nearestMonster, 'slime', 12);
  await sleep(250);
  s = await state();
  check('first slime killed by sword (J)', firstKill === true && s.quest.totalKills === 1 && s.quest.kills === 1, { totalKills: s.quest.totalKills, kills: s.quest.kills, iters: firstKill });
  check('ink gained from kill', s.items.ink >= 1, s.items.ink);
  check('firstKill flag', s.flags.firstKill === true, s.flags.firstKill);
  await shot('first-combat');
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const m = g.monsters.find((mm) => mm.dead && mm.role === 'normal');
    if (m) m.respawnT = 1.35;
  });
  await sleep(900);
  await shot('respawn-assemble');
  await sleep(1200);
  s = await state();
  check('first respawn event fired', s.flags.firstRespawnSeen === true, s.flags);
  check('protagonist thought shown', !!s.thought && s.thought.includes('我怎么没被刷回去'), s.thought);
  await shot('respawn-thought');
  for (let i = 0; i < 8; i++) {
    s = await state();
    if (s.quest.stage >= 4) break;
    await attackLoop(nearestMonster, null, 12);
    await sleep(200);
  }
  s = await state();
  check('3 kills → stage 4 + 委托尾款 +20 金币 +10 墨', s.quest.stage === 4 && s.quest.kills >= 3 && s.items.ink >= 10 && s.items.coin >= 20, { stage: s.quest.stage, kills: s.quest.kills, ink: s.items.ink, coin: s.items.coin });
  await step('after-grind');

  // ================= v1.6：自动锁定 / 3 段连击 / 跳斩 / 火球自动瞄准 =================
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    window.__v16SavedMonsters = g.monsters;
    window.__v16SavedPos = { x: g.player.x, y: g.player.y };
    g.monsters = [];
    g.debugWarp(200, 200);
    g.player.dir = 'right';
    g.player.level = Math.max(2, g.player.level);
    g.player.maxMp = Math.max(60, g.player.maxMp);
    g.player.mp = g.player.maxMp;
    g.comboHits = 0;
    g.debugSpawnMonster('goblin', 30, 0, 500);
    const m2 = g.debugSpawnMonster('goblin', 58, 14, 500);
    m2.name = '哥布林·乙';
  });
  await sleep(320);
  s = await state();
  check('v1.6 auto-lock picks nearest enemy', s.lockName === '哥布林', s.lockName);
  await sleep(500);
  const lock2 = (await state()).lockName;
  check('v1.6 auto-lock stable (no jitter)', lock2 === '哥布林', lock2);
  await shot('v17-lock');
  const dummyHp0 = await page.evaluate(() => window.__pixelIsekai.game.monsters[0].hp);
  for (let i = 0; i < 3; i++) await press('j', 200);
  for (let i = 0; i < 18; i++) {
    if ((await state()).comboHits >= 3) break;
    await sleep(100);
  }
  const comboInfo = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const m = g.monsters[0];
    return { hp: m.hp, hits: g.comboHits, stage: g.player.attackStage, next: g.player.comboNext, floaters: g.floaters.map((f) => f.text), actions: !!g.assets.heroActions, critFloater: g.floaters.some((f) => !!f.crit) };
  });
  check('v1.6 3-hit combo: 3 hits with stages, damage, action frames', comboInfo.hits >= 3 && comboInfo.hp < dummyHp0 - 20 && comboInfo.actions === true, { dummyHp0, ...comboInfo });
  await shot('v17-combo-3hit');
  const jumpBefore = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.mp = g.player.maxMp;
    g.monsters[1].x = g.player.x + 420;
    g.lockTarget = null;
    g.lockT = 0;
    return { mp: g.player.mp, hp: g.monsters[0].hp };
  });
  await press('u', 260);
  for (let i = 0; i < 20; i++) {
    if (!(await page.evaluate(() => !!window.__pixelIsekai.game.jump))) break;
    await sleep(80);
  }
  await sleep(250);
  const jumpInfo = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { mp: g.player.mp, cd: g.player.skillCd.jump_slash, hp: g.monsters[0].hp, jump: !!g.jump };
  });
  check('v1.6 jump slash (U): 5 MP + cooldown + landing damage', jumpInfo.cd > 0 && jumpInfo.mp <= jumpBefore.mp - 3 && jumpInfo.hp < jumpBefore.hp && jumpInfo.jump === false, { jumpBefore, ...jumpInfo });
  await shot('v17-jump-slash');
  const fireBefore = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.mp = g.player.maxMp;
    g.monsters[0].x = g.player.x + 88;
    g.monsters[0].y = g.player.y;
    g.monsters[1].x = g.player.x + 420;
    g.lockTarget = null;
    g.lockT = 0;
    return { hp: g.monsters[0].hp, mp: g.player.mp };
  });
  for (let i = 0; i < 20; i++) {
    const ready = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      return !g.jump && !g.pendingSkill && !g.dash && g.player.recoverT <= 0;
    });
    if (ready) break;
    await sleep(80);
  }
  await press('k', 250);
  for (let i = 0; i < 18; i++) {
    if ((await page.evaluate(() => window.__pixelIsekai.game.monsters[0].hp)) < fireBefore.hp) break;
    await sleep(100);
  }
  const fireInfo = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { hp: g.monsters[0].hp, cd: g.player.skillCd.fire, mp: g.player.mp };
  });
  check('v1.6 fireball (K) auto-aims locked target', fireInfo.cd > 0 && fireInfo.hp < fireBefore.hp && fireInfo.mp < fireBefore.mp - 1, { fireBefore, ...fireInfo });
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.monsters = window.__v16SavedMonsters;
    g.player.x = window.__v16SavedPos.x;
    g.player.y = window.__v16SavedPos.y;
    g.player.mp = g.player.maxMp;
    g.projectiles = [];
    g.lockTarget = null;
    g.lockT = 0;
  });
  await sleep(150);
  await step('v17-combat');

  // ================= v1.5：掉落以素材为主，少数怪才直接掉金币 =================
  const dropRates = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      slime: g.debugDropRates('slime', 'normal', false),
      goblin: g.debugDropRates('goblin', 'normal', false),
      guard: g.debugDropRates('goblin', 'guard', false),
      elite: g.debugDropRates('goblin', 'normal', true),
      eraser: g.debugDropRates('eraser', 'tide', false),
    };
  });
  check('drops: normal monsters mostly drop materials, rarely coins', dropRates.slime.avgMaterials > 0.9 && dropRates.slime.coinRate < 0.2 && dropRates.goblin.avgMaterials > 0.9 && dropRates.goblin.coinRate < 0.25, dropRates);
  check('drops: guards/elites add materials & coin chance; erasers drop no coins', dropRates.guard.avgMaterials > dropRates.goblin.avgMaterials && dropRates.elite.coinRate > dropRates.goblin.coinRate && dropRates.elite.avgMaterials >= 2 && dropRates.eraser.avgMaterials === 0 && dropRates.eraser.coinRate === 0, dropRates);
  await step('drop-rates');

  await warps(318, 158.6);
  await sleep(250);
  await press('e', 420);
  await sleep(300);
  const doorLines = (await state()).dialogue.lines.join('');
  check('dungeon entrance whisper mentions 觉醒者/墨锚/守夜', doorLines.includes('觉醒者') && doorLines.includes('两枚') && doorLines.includes('守夜'), doorLines.slice(0, 180));
  await advanceDialogue(24, 130);
  s = await state();
  check('dungeon entrance investigation → stage 5', s.quest.stage === 5, s.quest);
  await step('after-dungeon-entrance');

  // ================= 艾拉：落墨 / 守夜 / 墨王 / 旧卷轴来历 / 96×96 画布 =================
  await warps(74.2, 73);
  await sleep(300);
  await shot('ruins-aila');
  await press('e', 500);
  await sleep(600);
  await shot('aila-dialogue');
  const ailaLines = (await state()).dialogue.lines.join('');
  check('Aila fixes cosmology: 480×270 取景框 / 96×96 格 / 1536×1536', ailaLines.includes('480×270') && ailaLines.includes('96×96') && ailaLines.includes('1536×1536'), ailaLines.slice(0, 240));
  check('Aila explains 守夜 + 墨王 + 卷轴封条来历 + 掉进画里的墨', ailaLines.includes('守过一夜') && ailaLines.includes('墨王') && ailaLines.includes('封条') && ailaLines.includes('掉进来的墨'), ailaLines.slice(0, 360));
  await advanceDialogue(48, 140);
  await sleep(350);
  s = await state();
  check('Aila → stage 6 + rewards (scroll/ink/skill point/rewrite)', s.quest.stage === 6 && s.items.scroll === 1 && s.items.ink >= 6 && s.skillPoints >= 1 && s.flags.rewriteUnlocked === true, { stage: s.quest.stage, scroll: s.items.scroll, ink: s.items.ink, sp: s.skillPoints, rw: s.flags.rewriteUnlocked });
  await shot('after-aila');
  await step('after-aila');

  await press('b', 350);
  await press('2', 250);
  await sleep(200);
  await shot('skills-panel');
  const swBefore = (await state()).swordDmg;
  const spBefore = (await state()).skillPoints;
  await press('s', 150);
  await press('w', 150);
  await press('Enter', 300);
  s = await state();
  check('skill point allocated to 基础斩击', s.skills.slash === 1 && s.skillPoints === spBefore - 1 && s.swordDmg === swBefore + 2, { skills: s.skills, spBefore, spAfter: s.skillPoints, swBefore, swAfter: s.swordDmg });
  await sleep(200);
  await shot('skills-panel-after');
  // v1.6：技能页切换 3 个技能槽 + 技能升级数值生效
  await page.evaluate(() => window.__pixelIsekai.game.debugGrantPoints(2));
  for (let i = 0; i < 4; i++) await press('s', 140);
  await press('3', 260);
  s = await state();
  check('v1.6 skill page assigns selected skill to slot 3 (U)', s.skillSlots[2] === 'starlight' && s.skillSlots.length === 3, s.skillSlots);
  await shot('skills-panel-slot3');
  await press('w', 140);
  await press('3', 260);
  s = await state();
  check('v1.6 skill slot restored to 跳斩 (U)', s.skillSlots[2] === 'jump_slash', s.skillSlots);
  const fireRankBefore = await page.evaluate(() => ({ rank: window.__pixelIsekai.game.skills.fire, dmg: window.__pixelIsekai.game.fireballDamage() }));
  await press('w', 140);
  await press('w', 140);
  await press('Enter', 300);
  const fireRankAfter = await page.evaluate(() => ({ rank: window.__pixelIsekai.game.skills.fire, dmg: window.__pixelIsekai.game.fireballDamage() }));
  check('v1.6 skill upgrade raises fireball rank + damage', fireRankAfter.rank === fireRankBefore.rank + 1 && fireRankAfter.dmg === fireRankBefore.dmg + 2, { fireBefore: fireRankBefore, fireAfter: fireRankAfter });
  await press('b', 300);
  const hudCheck = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const h = g.buildHud();
    return { slots: (h.skillSlots ?? []).map((x) => `${x.key}:${x.name}`), weapon: h.weaponName, touch: h.touch, combo: h.comboActive };
  });
  check('v1.6 HUD exposes 3 skill slots (K/L/U) + weapon name', hudCheck.slots.length === 3 && hudCheck.slots[0] === 'K:火球术' && hudCheck.slots[1] === 'L:像素改写' && hudCheck.slots[2] === 'U:跳斩' && hudCheck.weapon === '学徒短剑' && hudCheck.touch === false, hudCheck);

  const rwT = await page.evaluate(nearestMonster, null);
  if (rwT) await warps(rwT.tx - 1.4, rwT.ty);
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.mp = g.player.maxMp;
    g.player.rewriteCd = 0;
  });
  const mpRwBefore = (await state()).player.mp;
  await press('l', 220);
  await sleep(120);
  const rwInfo = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      mp: g.player.mp,
      cd: g.player.rewriteCd,
      barrier: g.player.barrierT,
      tried: g.flags.rewriteTried,
      stunned: g.monsters.filter((m) => !m.dead && (m.stunT ?? 0) > 0).length,
    };
  });
  check('pixel rewrite consumes 6 MP + barrier + cooldown', rwInfo.mp <= mpRwBefore - 5 && rwInfo.cd > 0 && rwInfo.barrier > 0 && rwInfo.tried && rwInfo.stunned >= 1, { mpRwBefore, ...rwInfo });
  await shot('rewrite-barrier');
  const shieldTest = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.barrierT = 3;
    const hp0 = g.player.hp;
    g.player.invulnT = 0;
    g.damagePlayer(10, null);
    return { hp0, hp1: g.player.hp, barrier: g.player.barrierT, invuln: g.player.invulnT };
  });
  check('pixel barrier blocks one hit', shieldTest.hp1 === shieldTest.hp0 && shieldTest.barrier === 0, shieldTest);
  await step('rewrite-tested');

  // ================= 落墨定稿（月影池塘岸 + 森林营地） =================
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugSetDayHour(1, 8);
  });
  const tryCapture = async (id) => {
    const a = ANCHORS[id];
    for (let round = 0; round < 5; round++) {
      const left = await page.evaluate((sid) => window.__pixelIsekai.game.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === sid).length, id);
      if (left === 0) break;
      await attackLoop(guardOf, id, 12);
      await sleep(150);
    }
    const left = await page.evaluate((sid) => window.__pixelIsekai.game.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === sid).length, id);
    check(`guards cleared at ${id}`, left === 0, left);
    await warps(a.tx + 0.2, a.tz + 0.9);
    await sleep(250);
    s = await state();
    check(`anchor prompt at ${id}`, !!s.prompt && s.prompt.includes('落墨定稿'), s.prompt);
    await press('e', 420);
    s = await state();
    check(`anchor panel opened at ${id}`, s.mode === 'anchor', s.mode);
    if (id === 'pond') await shot('anchor-panel');
    const inkBefore = s.items.ink;
    await press('1', 380);
    s = await state();
    check(`stronghold captured: ${id}`, s.strongholds[id].captured === true && s.items.ink === inkBefore - 8, { captured: s.strongholds[id].captured, inkBefore, inkAfter: s.items.ink });
    if (id === 'pond') await shot('anchor-captured');
    await press('Escape', 300);
    s = await state();
    check('anchor panel closed', s.mode === 'play', s.mode);
  };
  await tryCapture('pond');
  s = await state();
  check('first capture grants 1 skill point', s.skillPoints >= 1, s.skillPoints);
  await tryCapture('camp');
  s = await state();
  check('2 strongholds captured → stage 7 (守夜)', s.captured.length === 2 && s.quest.stage === 7, { captured: s.captured, stage: s.quest.stage });
  await shot('two-strongholds');
  await step('strongholds-captured');

  // ================= v1.4：沿路发现点 / 探索雾格 / 精英怪 =================
  const eliteCount = await page.evaluate(() => window.__pixelIsekai.game.monsters.filter((m) => m.elite).length);
  check('elite monsters spawned (4 named elites)', eliteCount >= 4, eliteCount);
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.hp = 20;
  });
  await warps(171.5, 99.5);
  await sleep(450);
  const poiFound = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { found: !!g.poiFound.camp_north?.found, explored: g.exploredRows.some((r) => r !== 0), seen: [...g.seenRegions] };
  });
  check('POI auto-discovered on approach (camp_north) + fog marked', poiFound.found === true && poiFound.explored === true, poiFound);
  await shot('poi-camp');
  const coinBeforeCamp = (await state()).items.coin;
  await press('e', 380);
  s = await state();
  check('POI dialogue opened (camp)', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('营地'), s.dialogue);
  await advanceDialogue(8, 120);
  await sleep(300);
  const campAfter = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { opened: !!g.poiFound.camp_north?.opened, hp: Math.round(g.player.hp), maxHp: g.player.maxHp, coin: g.items.coin };
  });
  check('camp POI heals + one-time coin reward', campAfter.opened === true && campAfter.hp === campAfter.maxHp && campAfter.coin === coinBeforeCamp + 2, { campAfter, coinBeforeCamp });
  await warps(104.5, 64.5);
  await sleep(450);
  const chestBefore = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { ink: g.items.ink, coin: g.items.coin };
  });
  await press('e', 380);
  await advanceDialogue(8, 120);
  await sleep(300);
  const chestAfter = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { ink: g.items.ink, coin: g.items.coin, opened: !!g.poiFound.chest_west?.opened };
  });
  check('chest POI grants ink +3 / coin +6 once', chestAfter.opened === true && chestAfter.ink === chestBefore.ink + 3 && chestAfter.coin === chestBefore.coin + 6, { chestBefore, chestAfter });
  await shot('poi-chest-opened');
  await press('e', 380);
  s = await state();
  check('opened chest shows empty text, no reward', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('空'), s.dialogue);
  await advanceDialogue(4, 120);
  const chestAgain = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { ink: g.items.ink, coin: g.items.coin };
  });
  check('chest does not reward twice', chestAgain.ink === chestAfter.ink && chestAgain.coin === chestAfter.coin, { chestAgain, chestAfter });
  await step('poi-discovered');

  // ================= 存档：自动保存（v4）→ reload → 继续游戏 =================
  const savedBefore = await page.evaluate(() => JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-0')));
  check('autosave v6 contains equipment/flags/gear state + weapons/slots + exploration', savedBefore.version === 6 && savedBefore.equipment.sword === true && savedBefore.equipment.cloak === true && savedBefore.equipment.weapon === 'apprentice_sword' && savedBefore.equipment.outfit === 'adventurer' && savedBefore.ownedWeapons.includes('apprentice_sword') && Array.isArray(savedBefore.skillSlots) && savedBefore.skillSlots.length === 3 && savedBefore.flags.swordBought === true && savedBefore.flags.outfitBought === true && savedBefore.flags.fireLearned === true && savedBefore.skills.slash === 1 && savedBefore.strongholds.pond.captured === true && savedBefore.explored.length === 24 && savedBefore.explored.some((r) => r !== 0) && savedBefore.discoveries.camp_north?.found === true && savedBefore.seenRegions.length >= 2, { v: savedBefore.version, eq: savedBefore.equipment, owned: savedBefore.ownedWeapons, slots: savedBefore.skillSlots, flags: { sword: savedBefore.flags.swordBought, outfit: savedBefore.flags.outfitBought, fire: savedBefore.flags.fireLearned }, slash: savedBefore.skills.slash, explored: savedBefore.explored.filter((r) => r !== 0).length, seen: savedBefore.seenRegions });
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await sleep(800);
  s = await state();
  check('title shows 继续游戏 after reload', s.mode === 'title' && s.title.items[0].label === '继续游戏', s.title.items);
  await shot('title-continue');
  await logicalClick(240, 124);
  await sleep(700);
  s = await state();
  check('continue restores run after reload (stage 7 / gear / flags / skill)', s.mode === 'play' && s.quest.stage === 7 && s.captured.length === 2 && s.equipment.sword === true && s.equipment.cloak === true && s.flags.fireLearned === true && s.skills.slash === 1 && s.flags.rewriteUnlocked === true && s.heroSheet === 'hero' && s.prologue === null, { mode: s.mode, stage: s.quest.stage, captured: s.captured, eq: s.equipment, flags: s.flags, sheet: s.heroSheet });
  await shot('continued');
  await step('reloaded');

  // ================= 夜潮：触发 → 真实清怪守住 → 阶段 8 =================
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugSetDayHour(g.day, 20.94);
  });
  await sleep(2400);
  s = await state();
  check('night tide triggered at 21:00', s.tide.active === true && !!s.tide.strongholdId, s.tide);
  const tideId = s.tide.strongholdId;
  const tideAnchor = ANCHORS[tideId];
  await warps(tideAnchor.tx + 0.2, tideAnchor.tz + 1.0);
  await sleep(400);
  await shot('tide-alert');
  s = await state();
  check('erasers spawned for tide', s.tideErasers >= 2, s.tideErasers);
  const defendedBefore = s.flags.tidesDefended;
  await attackLoop(eraserTarget, null, 26);
  await sleep(400);
  s = await state();
  check('tide defended by clearing erasers', s.tide.active === false && s.flags.tidesDefended === defendedBefore + 1, { tide: s.tide, defended: s.flags.tidesDefended });
  check('stability restored to max after defend', s.strongholds[tideId].stability === 3, s.strongholds[tideId]);
  check('tide defended → stage 8', s.quest.stage === 8, s.quest.stage);
  await shot('tide-defended');
  await step('tide-defended');

  await page.evaluate(() => window.__pixelIsekai.game.debugTideNow());
  await sleep(200);
  s = await state();
  check('debug tide started for fail path', s.tide.active === true, s.tide);
  const failId = s.tide.strongholdId;
  const lvBeforeFail = s.player.level;
  await page.evaluate(() => window.__pixelIsekai.game.debugResolveTide(false));
  await sleep(300);
  s = await state();
  check('unattended tide: stability -1, no level loss', s.flags.tidesFailed >= 1 && s.strongholds[failId].stability === 2 && s.player.level === lvBeforeFail && s.strongholds[failId].captured === true, { failed: s.flags.tidesFailed, st: s.strongholds[failId], lv: s.player.level });
  await step('tide-fail-path');

  const fort = ANCHORS[failId];
  await warps(fort.tx + 0.2, fort.tz + 0.9);
  await sleep(250);
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.items.coin = Math.max(g.items.coin, 30);
    g.items.ink = Math.max(g.items.ink, 8);
  });
  const coinBeforeFort = (await state()).items.coin;
  await press('e', 400);
  s = await state();
  check('captured anchor panel open', s.mode === 'anchor', s.mode);
  await press('2', 300);
  s = await state();
  check('repair stability +1 (10 coin)', s.strongholds[failId].stability === 3 && s.items.coin === coinBeforeFort - 10, { st: s.strongholds[failId].stability, coin: s.items.coin });
  await press('1', 360);
  s = await state();
  check('fortify anchor → level 2, stability 5', s.strongholds[failId].anchorLevel === 2 && s.strongholds[failId].stability === 5 && s.strongholds[failId].captured === true, s.strongholds[failId]);
  await shot('anchor-fortified');
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.hp = 20;
    g.player.mp = 2;
  });
  await press('3', 320);
  s = await state();
  const maxInfo = await page.evaluate(() => {
    const p = window.__pixelIsekai.game.player;
    return { maxHp: p.maxHp, maxMp: p.maxMp };
  });
  check('fortified supply point restores HP/MP', s.player.hp === maxInfo.maxHp && s.player.mp === maxInfo.maxMp, s.player);
  await shot('anchor-supply');
  // v1.4：墨锚传送（面板第 4 行）→ 回晨星镇广场
  await press('4', 320);
  const tele = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { mode: g.mode, teleporting: g.anchorTeleport, rows: g.anchorView().rows.map((r) => r.label) };
  });
  check('anchor panel teleport submenu lists town + captured anchors', tele.mode === 'anchor' && tele.teleporting === true && tele.rows[0] === '晨星镇广场' && tele.rows.length >= 2, tele);
  await shot('anchor-teleport');
  await press('1', 420);
  const tp = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { mode: g.mode, x: Math.round(g.player.x), y: Math.round(g.player.y), sx: Math.round(g.world.playerSpawn.x), sy: Math.round(g.world.playerSpawn.y), teleporting: g.anchorTeleport };
  });
  check('teleport to Dawnstar plaza closes panel', tp.mode === 'play' && tp.teleporting === false && Math.hypot(tp.x - tp.sx, tp.y - tp.sy) < 30, tp);

  // ================= 地牢：内部 → 哥布林王 =================
  await warps(318, 158.6);
  await sleep(250);
  await press('e', 420);
  await sleep(300);
  s = await state();
  check('dungeon gate dialogue mentions 封印', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('封印'), s.dialogue);
  await advanceDialogue(12, 140);
  await sleep(500);
  s = await state();
  check('entered dungeon interior', s.inDungeon === true && s.mode === 'play', { inDungeon: s.inDungeon, mode: s.mode });
  await shot('dungeon-entry');
  const dx0 = (await state()).player.x;
  await hold('d', 400);
  await sleep(120);
  check('moves inside dungeon', (await state()).player.x > dx0 + 10, { dx0, dx1: (await state()).player.x });
  const killsBeforeDungeon = (await state()).quest.totalKills;
  await attackLoop(dungeonMonsterTarget, null, 14);
  await sleep(250);
  s = await state();
  check('dungeon monster killed', s.quest.totalKills > killsBeforeDungeon, { before: killsBeforeDungeon, after: s.quest.totalKills });
  await shot('dungeon-combat');
  await step('dungeon-cleared-partly');

  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const d = g.dungeon.data;
    const b = g.dungeon.boss;
    g.player.x = b.x - 46;
    g.player.y = b.y;
    g.cam.x = Math.max(0, Math.min(Math.max(0, d.width - 480), g.player.x - 240));
    g.cam.y = Math.max(0, Math.min(Math.max(0, d.height - 270), g.player.y - 120));
    g.player.hp = g.player.maxHp;
    g.player.mp = g.player.maxMp;
  });
  await sleep(900);
  const bossInfo = await page.evaluate(() => {
    const b = window.__pixelIsekai.game.dungeon?.boss;
    return b ? { active: b.bossActive, hp: b.hp, phase: b.bossPhase, maxHp: b.maxHp } : null;
  });
  check('goblin king activated', !!bossInfo && bossInfo.active === true && bossInfo.hp === 260, bossInfo);
  await shot('boss');
  await sleep(800);
  await shot('boss-telegraph');
  await attackLoop(bossTarget, null, 4, { hitWait: 520 });
  let b2 = await page.evaluate(() => {
    const b = window.__pixelIsekai.game.dungeon?.boss;
    return b ? { hp: b.hp, phase: b.bossPhase, err: b.bossTelegraph, move: b.bossMove } : null;
  });
  check('boss takes real sword damage', !!b2 && b2.hp < 260, b2);
  await page.evaluate(() => window.__pixelIsekai.game.debugBossHp(150));
  await sleep(700);
  b2 = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const b = g.dungeon?.boss;
    return b ? { hp: b.hp, phase: b.bossPhase, adds: g.dungeon.monsters.filter((m) => !m.dead && m.role === 'summon').length } : null;
  });
  check('boss phase 2 at ≤66% + summons', !!b2 && b2.phase === 2 && b2.adds >= 1, b2);
  await shot('boss-phase2');
  await page.evaluate(() => window.__pixelIsekai.game.debugBossHp(70));
  await sleep(700);
  b2 = await page.evaluate(() => {
    const b = window.__pixelIsekai.game.dungeon?.boss;
    return b ? { hp: b.hp, phase: b.bossPhase } : null;
  });
  check('boss phase 3 at ≤33%', !!b2 && b2.phase === 3, b2);
  await shot('boss-phase3');
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.mp = g.player.maxMp;
    g.player.rewriteCd = 0;
    g.player.hp = g.player.maxHp;
    const b = g.dungeon.boss;
    g.player.x = b.x - 30;
    g.player.y = b.y;
  });
  await press('l', 150);
  const bossStun = await page.evaluate(() => {
    const b = window.__pixelIsekai.game.dungeon?.boss;
    return b ? b.stunT ?? 0 : 0;
  });
  report.checks.push({ name: 'pixel rewrite stuns boss', ok: bossStun > 0, info: bossStun });
  await page.evaluate(() => window.__pixelIsekai.game.debugBossHp(6));
  await sleep(250);
  await attackLoop(bossTarget, null, 10, { hitWait: 480 });
  await sleep(600);
  s = await state();
  check('boss defeated → 镇子定稿 dialogue (第一页)', s.mode === 'dialogue' && s.dialogue && s.dialogue.speaker === '第一页', { mode: s.mode, dlg: s.dialogue && s.dialogue.speaker });
  const finalizedLines = (await state()).dialogue.lines.join('');
  check('boss ending clarifies 镇子定稿 vs 第 0 笔收笔', finalizedLines.includes('镇子定稿') && finalizedLines.includes('停掉重置') && finalizedLines.includes('第 0 笔'), finalizedLines.slice(0, 240));
  await shot('boss-defeated-dialogue');
  await advanceDialogue(32, 150);
  await sleep(600);
  s = await state();
  check('镇子定稿 → overworld stage 9 + crown', s.mode === 'play' && s.inDungeon === false && s.quest.stage === 9 && s.flags.bossDefeated === true && s.flags.firstPageFinalized === true && s.items.crown === 1, { mode: s.mode, inDungeon: s.inDungeon, stage: s.quest.stage, flags: s.flags, crown: s.items.crown });
  await shot('first-page-finalized');
  await step('boss-defeated');

  // ================= 旧功能回归抽查 =================
  await press('b', 350);
  await shot('panel-bag');
  await press('r', 420);
  s = await state();
  check('scroll readable before finale (墨锚 clue)', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('落墨'), s.dialogue);
  await advanceDialogue(16, 130);
  await press('b', 300);
  await press('4', 300);
  s = await state();
  check('role page shows adventurer outfit + fullbody', !!s.inv && s.inv.hero && s.inv.hero.outfit === true, s.inv && s.inv.hero);
  await shot('panel-role');
  await press('3', 300);
  await shot('panel-equip');
  // v1.6：装备页购买/切换武器 + 时装切换（地图小人/头像/立绘一致）
  const eqBefore = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { coin: g.items.coin, owned: [...g.ownedWeapons], weapon: g.equipment.weapon, outfit: g.equipment.outfit, sword: g.equipment.sword };
  });
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.items.coin = Math.max(g.items.coin, 100);
    g.skillSel = 0;
  });
  await press('Enter', 300);
  s = await state();
  check('v1.6 equipment page buys/equips 铁剑 (weapon stats apply)', s.equipment.weapon === 'iron_sword' && s.ownedWeapons.includes('iron_sword') && s.swordDmg > 6, { eq: s.equipment, owned: s.ownedWeapons, dmg: s.swordDmg });
  await press('Enter', 300);
  s = await state();
  check('v1.6 equipment page buys/equips 疾风双刃', s.equipment.weapon === 'gale_dualblade' && s.ownedWeapons.includes('gale_dualblade'), { eq: s.equipment, owned: s.ownedWeapons });
  await shot('v17-equip-weapons');
  await press('s', 160);
  await press('Enter', 300);
  s = await state();
  check('v1.6 outfit switch to civil syncs sprite + portrait', s.equipment.outfit === 'civil' && s.heroSheet === 'civil' && s.heroPortrait === 16, { outfit: s.equipment.outfit, sheet: s.heroSheet, portrait: s.heroPortrait });
  await shot('v17-outfit-civil');
  await press('Enter', 300);
  s = await state();
  check('v1.6 outfit switch back to adventurer syncs sprite + portrait', s.equipment.outfit === 'adventurer' && s.heroSheet === 'hero' && s.heroPortrait === 0, { outfit: s.equipment.outfit, sheet: s.heroSheet, portrait: s.heroPortrait });
  await page.evaluate((b) => {
    const g = window.__pixelIsekai.game;
    g.items.coin = b.coin;
    g.ownedWeapons = b.owned;
    g.equipment.weapon = b.weapon;
    g.equipment.outfit = b.outfit;
    g.equipment.sword = b.sword;
    g.saveNow();
  }, eqBefore);
  await press('b', 280);
  await page.evaluate(() => window.__pixelIsekai.game.debugTalk('lily'));
  await sleep(300);
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.items.gel = Math.max(1, g.items.gel);
  });
  const shopBefore = (await state()).items;
  await press('1', 220);
  const shopAfterBuy = (await state()).items;
  check('shop buy potion (-10 coin)', shopAfterBuy.potion === shopBefore.potion + 1 && shopAfterBuy.coin === shopBefore.coin - 10, { before: shopBefore, after: shopAfterBuy });
  await press('2', 220);
  const shopAfterSell = (await state()).items;
  check('shop sell gel (+4 coin)', shopAfterSell.gel === shopBefore.gel - 1 && shopAfterSell.coin === shopBefore.coin - 6, { before: shopBefore, after: shopAfterSell });
  await shot('shop');
  await press('Escape', 250);

  await press('Escape', 320);
  s = await state();
  check('pause menu opens', s.mode === 'pause' && s.pauseSel === 0, { mode: s.mode, sel: s.pauseSel });
  await shot('pause');
  await press('s', 160);
  await press('Enter', 320);
  check('help overlay opens', (await state()).mode === 'help', (await state()).mode);
  await shot('help');
  await press('Escape', 220);
  await press('s', 140);
  await press('Enter', 200);
  const audioOff = (await state()).audioEnabled;
  await press('Enter', 200);
  const audioOn = (await state()).audioEnabled;
  check('audio toggle off→on', audioOff === false && audioOn === true, { audioOff, audioOn });
  await press('s', 140);
  await press('Enter', 280);
  s = await state();
  check('return-to-title confirm opens (default cancel)', s.mode === 'pause' && s.pauseConfirm === 0, { mode: s.mode, confirm: s.pauseConfirm });
  await shot('pause-confirm');
  await press('Escape', 220);
  await press('Escape', 240);
  s = await state();
  check('back to play after pause', s.mode === 'play', s.mode);

  await warps(143, 186.5);
  await sleep(250);
  const herbBefore = (await state()).items.herb;
  await press('e', 320);
  check('herb harvested', (await state()).items.herb === herbBefore + 1, (await state()).items.herb);
  await page.evaluate(() => window.__pixelIsekai.game.debugSetPlayerHp(50, 12));
  const potBefore = (await state()).items.potion;
  await press('h', 280);
  s = await state();
  check('potion heals +40', s.player.hp === 90 && s.items.potion === potBefore - 1, { hp: s.player.hp, potion: s.items.potion });
  await step('old-features');

  // ================= 返回标题 / 存档管理：导出 / 非法导入 / v1 迁移 / 合法导入 / 删除 / 读取 =================
  await press('Escape', 300);
  for (let i = 0; i < 3; i++) await press('s', 130);
  await press('Enter', 260);
  await press('d', 150);
  await press('Enter', 500);
  s = await state();
  check('returned to title (progress kept)', s.mode === 'title' && s.title.items[0].label === '继续游戏', { mode: s.mode, menu: s.title.items.map((i) => i.label) });
  await logicalClick(240, 178);
  await sleep(400);
  s = await state();
  check('slots manage panel opened', s.mode === 'slots' && s.slotMode === 'manage', { mode: s.mode, slotMode: s.slotMode });
  await shot('slots-manage');
  let downloadInfo = null;
  try {
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 2500 }), logicalClick(124, 208)]);
    const outPath = path.join(VERIFY, 'v17-exported-save-slot1.json');
    await download.saveAs(outPath);
    downloadInfo = { name: download.suggestedFilename(), bytes: fs.statSync(outPath).size };
  } catch (err) {
    downloadInfo = { error: String(err) };
  }
  report.steps.push({ step: 'export-download', info: downloadInfo });
  s = await state();
  check('export slot message shown', s.slotMsg.includes('已导出') || !!downloadInfo, { slotMsg: s.slotMsg, downloadInfo });
  const exported = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const txt = g.debugExportText(0);
    try {
      return JSON.parse(txt);
    } catch {
      return null;
    }
  });
  check('exported JSON is save version 6 with gear/flags/weapons/slots/exploration', !!exported && exported.version === 6 && exported.equipment.sword === true && exported.equipment.cloak === true && exported.equipment.weapon === 'apprentice_sword' && exported.equipment.outfit === 'adventurer' && Array.isArray(exported.ownedWeapons) && exported.ownedWeapons.includes('apprentice_sword') && Array.isArray(exported.skillSlots) && exported.skillSlots.length === 3 && exported.flags.fireLearned === true && exported.flags.swordBought === true && Array.isArray(exported.explored) && exported.explored.length === 24 && !!exported.discoveries, exported && { v: exported.version, eq: exported.equipment, owned: exported.ownedWeapons, slots: exported.skillSlots, flags: exported.flags });

  const badImport = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { ok: g.importSaveText('{this is not valid json', 1), msg: g.slotMsg, slots: g.slotsView().slots.map((x) => !!x.summary) };
  });
  check('invalid import rejected with message', badImport.ok === false && badImport.msg.includes('导入失败') && badImport.slots[1] === false, badImport);
  await sleep(220);
  await shot('import-failed');

  const v1Import = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const v1 = {
      version: 1,
      savedAt: Date.now(),
      slot: 2,
      playTime: 1234,
      prologueSeen: true,
      prologueMode: 'watched',
      day: 3,
      hours: 12,
      player: { x: 616, y: 728, dir: 'down', level: 3, exp: 5, hp: 100, mp: 20 },
      skillPoints: 2,
      skills: { slash: 1, fire: 0, ward: 0, step: 1, rewrite: 0 },
      equipment: { sword: true, cloak: true, amulet: true, boots: true, crown: false },
      items: { herb: 1, potion: 2, gel: 3, ear: 0, coin: 45, ink: 14, scroll: 1, crown: 0 },
      quest: { stage: 4, kills: 3, herbsPicked: 1, totalKills: 9, edgeTouched: 0, portalUsed: false },
      strongholds: {
        camp: { captured: false, stability: 0, anchorLevel: 1, nextYieldAbs: 0, lastTideAbs: -999, supplyReadyAbs: 0 },
        pond: { captured: false, stability: 0, anchorLevel: 1, nextYieldAbs: 0, lastTideAbs: -999, supplyReadyAbs: 0 },
        ruins: { captured: false, stability: 0, anchorLevel: 1, nextYieldAbs: 0, lastTideAbs: -999, supplyReadyAbs: 0 },
        gate: { captured: false, stability: 0, anchorLevel: 1, nextYieldAbs: 0, lastTideAbs: -999, supplyReadyAbs: 0 },
      },
      tide: { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false },
      nextTideAbs: 21,
      flags: { firstKill: true, firstRespawnSeen: true, firstDeathSeen: false, rewriteUnlocked: false, rewriteTried: false, bossDefeated: false, firstPageFinalized: false, endingSeen: false, epilogue: false, tidesDefended: 0, tidesFailed: 0, strongholdsLost: 0 },
    };
    const ok = g.importSaveText(JSON.stringify(v1), 2);
    const raw = JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-2'));
    const stageMap = {};
    for (const oldStage of [0, 1, 2, 3, 5, 7, 8]) {
      const probe = JSON.parse(JSON.stringify(v1));
      probe.quest.stage = oldStage;
      const n = g.debugNormalizeSave(probe);
      stageMap[oldStage] = { stage: n.quest.stage, sword: n.flags.swordBought, outfit: n.flags.outfitBought, fire: n.flags.fireLearned, eq: n.equipment };
    }
    return { ok, msg: g.slotMsg, raw, stageMap };
  });
  check('v1.1 save imports + migrates to v6 stage 6, flags/equipment kept + weapon/outfit/slots derived', v1Import.ok && v1Import.raw.version === 6 && v1Import.raw.quest.stage === 6 && v1Import.raw.flags.swordBought === true && v1Import.raw.flags.outfitBought === true && v1Import.raw.flags.fireLearned === true && v1Import.raw.equipment.sword === true && v1Import.raw.equipment.cloak === true && v1Import.raw.equipment.weapon === 'apprentice_sword' && v1Import.raw.equipment.outfit === 'adventurer' && Array.isArray(v1Import.raw.skillSlots) && v1Import.raw.skillSlots.length === 3 && v1Import.raw.items.coin === 45 && Array.isArray(v1Import.raw.explored) && v1Import.raw.explored.length === 24, { msg: v1Import.msg, v: v1Import.raw.version, stage: v1Import.raw.quest.stage, flags: v1Import.raw.flags, eq: v1Import.raw.equipment, slots: v1Import.raw.skillSlots });
  const mapOk = [0, 1, 2, 3, 5, 7, 8].every((old) => {
    const m = v1Import.stageMap[old];
    const want = { 0: 0, 1: 3, 2: 4, 3: 5, 5: 7, 7: 9, 8: 10 }[old];
    return m.stage === want && m.sword === true && m.outfit === true && m.fire === true && m.eq.sword === true && m.eq.cloak === true && m.eq.amulet === true && m.eq.boots === true;
  });
  check('v1 stages 0–8 map onto v2 stages without re-buying', mapOk, v1Import.stageMap);
  const loadV1 = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const ok = g.debugLoadSlot(2);
    return { ok, mode: g.mode, stage: g.quest.stage, eq: { ...g.equipment }, flags: { ...g.flags }, coin: g.items.coin, maxHp: g.player.maxHp, swordDmg: g.swordDamage(), sheet: g.assets.heroCivil && g.heroSheet() === g.assets.heroCivil ? 'civil' : 'hero', slot: g.activeSlot };
  });
  check('loaded v1 save runs in v2 without re-buying gear', loadV1.ok && loadV1.mode === 'play' && loadV1.stage === 6 && loadV1.eq.sword && loadV1.eq.cloak && loadV1.eq.amulet && loadV1.eq.boots && loadV1.flags.swordBought && loadV1.flags.outfitBought && loadV1.flags.fireLearned && loadV1.coin === 45 && loadV1.sheet === 'hero' && loadV1.swordDmg >= 7, loadV1);
  await sleep(300);
  await shot('v1-migrated-load');
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.mode = 'slots';
    g.slotMode = 'manage';
    g.slotSel = 0;
  });
  const goodImport = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const text = g.debugExportText(0);
    const ok = g.importSaveText(text, 1);
    return { ok, msg: g.slotMsg, slots: g.slotsView().slots.map((x) => x.summary) };
  });
  check('valid import succeeds into slot 2', goodImport.ok === true && !!goodImport.slots[1] && goodImport.slots[1].includes('据点 2/4'), goodImport);
  await sleep(220);
  await shot('import-success');
  await press('s', 160);
  await press('d', 250);
  s = await state();
  check('delete confirm dialog opens', s.slotConfirm && s.slotConfirm.kind === 'delete' && s.slotConfirm.slot === 1 && s.slotConfirm.sel === 0, s.slotConfirm);
  await shot('delete-confirm');
  await press('Enter', 240);
  s = await state();
  check('delete cancel keeps slot 2', s.slotConfirm === null && !!s.slots.slots[1].summary, { confirm: s.slotConfirm, slot2: s.slots.slots[1] });
  await press('d', 220);
  await press('d', 180);
  s = await state();
  check('delete confirm selection toggles', s.slotConfirm && s.slotConfirm.sel === 1, s.slotConfirm);
  await press('Enter', 320);
  s = await state();
  check('delete confirmed → slot 2 empty', s.slots.slots[1].summary === null && s.slotMsg.includes('已删除'), { slot2: s.slots.slots[1], msg: s.slotMsg });
  await shot('after-delete');
  await press('w', 160);
  await press('Enter', 700);
  s = await state();
  check('loaded slot 1 from manage panel (stage 9)', s.mode === 'play' && s.quest.stage === 9 && s.flags.firstPageFinalized === true && s.activeSlot === 0, { mode: s.mode, stage: s.quest.stage });
  await step('slot-io');

  // ================= 终章：裂隙闪回 + 8:47 惊醒 → 通关画面 → 后日谈 =================
  await warps(6.2, 162);
  await sleep(300);
  await press('e', 450);
  await sleep(300);
  s = await state();
  const finLines = s.dialogue ? s.dialogue.lines.join('') : '';
  check('finale starts at world edge with 数位板 / 取景框 480×270 / 整页 96×96', s.mode === 'dialogue' && finLines.includes('数位板') && finLines.includes('480×270') && finLines.includes('96×96'), finLines.slice(0, 240));
  check('finale fixes causality: 画想活 / 第 0 笔 = 下一页 / 8:47 / 稿过了', finLines.includes('画想活') && finLines.includes('第 0 笔') && finLines.includes('下一页') && finLines.includes('8:47') && finLines.includes('稿过了'), finLines.slice(-300));
  check('cutscene flash overlay active', s.cutsceneFlash === true, s.cutsceneFlash);
  await press('e', 320);
  await sleep(300);
  await shot('finale-flash');
  await advanceDialogue(48, 150);
  await sleep(400);
  s = await state();
  check('ending screen shown', s.mode === 'ending' && s.flags.endingSeen === true && s.quest.edgeTouched === 1, { mode: s.mode, flags: s.flags, edge: s.quest.edgeTouched });
  await shot('ending');
  await press('Enter', 500);
  s = await state();
  check('continue in painting → epilogue stage 10', s.mode === 'play' && s.quest.stage === 10 && s.flags.epilogue === true, { mode: s.mode, stage: s.quest.stage, epilogue: s.flags.epilogue });
  await shot('epilogue');
  await page.evaluate(() => window.__pixelIsekai.game.debugTalk('tom'));
  await sleep(300);
  s = await state();
  check('epilogue townsfolk line changed', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('台词'), s.dialogue && s.dialogue.lines);
  await advanceDialogue(12, 130);
  await page.evaluate(() => window.__pixelIsekai.game.debugObject('portal'));
  await sleep(350);
  s = await state();
  check('portal shows v1.2 NEXT CANVAS (96×96 grid, not 480×270 world)', s.mode === 'dialogue' && s.dialogue.lines.join('').includes(NEXT_CANVAS_V12) && s.dialogue.lines.join('').includes('96×96 GRID'), s.dialogue && s.dialogue.lines);
  await shot('portal-next');
  await advanceDialogue(12, 130);
  await press('b', 320);
  await press('r', 420);
  s = await state();
  check('scroll back side: 第 0 笔：把它画完。 + v1.2 NEXT CANVAS', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('第 0 笔：把它画完。') && s.dialogue.lines.join('').includes('96×96 GRID'), s.dialogue && s.dialogue.lines);
  await advanceDialogue(14, 130);
  await step('epilogue');

  await sleep(300);
  const post = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { guide: g.buildGuide(), stage: g.quest.stage, tideFn: typeof g.debugTideNow, captured: g.capturedStrongholds().length };
  });
  check('epilogue free play: no forced guide, can trigger tide again', post.guide === null && post.captured === 2 && post.tideFn === 'function', post);

  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await sleep(800);
  s = await state();
  check('title after finale shows 继续游戏', s.mode === 'title' && s.title.items[0].label === '继续游戏', s.title.items);
  await press('Enter', 800);
  s = await state();
  check('epilogue save restored after reload', s.mode === 'play' && s.quest.stage === 10 && s.flags.epilogue === true && s.flags.endingSeen === true && s.captured.length === 2, { mode: s.mode, stage: s.quest.stage, epilogue: s.flags.epilogue, captured: s.captured });
  const finalSave = await page.evaluate(() => JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-0')));
  report.finalSaveSummary = {
    version: finalSave.version,
    prologueSeen: finalSave.prologueSeen,
    prologueMode: finalSave.prologueMode,
    stage: finalSave.quest.stage,
    level: finalSave.player.level,
    hp: finalSave.player.hp,
    maxHp: finalSave.player.maxHp,
    skillPoints: finalSave.skillPoints,
    skills: finalSave.skills,
    equipment: finalSave.equipment,
    ownedWeapons: finalSave.ownedWeapons,
    skillSlots: finalSave.skillSlots,
    flags: finalSave.flags,
    items: finalSave.items,
    captured: Object.entries(finalSave.strongholds)
      .filter(([, v]) => v.captured)
      .map(([k]) => k),
    anchorLevels: Object.fromEntries(Object.entries(finalSave.strongholds).map(([k, v]) => [k, v.anchorLevel])),
    tide: finalSave.tide,
    nextTideAbs: finalSave.nextTideAbs,
    day: finalSave.day,
    hours: Number(finalSave.hours.toFixed(2)),
  };
  check('final save v6 has all required fields incl weapon/outfit/skillSlots', finalSave.version === 6 && finalSave.prologueSeen === true && finalSave.quest.stage === 10 && finalSave.flags.endingSeen === true && finalSave.flags.epilogue === true && finalSave.flags.swordBought === true && finalSave.flags.outfitBought === true && finalSave.flags.fireLearned === true && finalSave.equipment.sword === true && finalSave.equipment.cloak === true && finalSave.equipment.weapon === 'apprentice_sword' && finalSave.equipment.outfit === 'adventurer' && Array.isArray(finalSave.ownedWeapons) && finalSave.ownedWeapons.includes('apprentice_sword') && Array.isArray(finalSave.skillSlots) && finalSave.skillSlots.length === 3 && finalSave.skills.slash === 1 && finalSave.player.level >= 2 && Array.isArray(finalSave.explored) && finalSave.explored.length === 24 && !!finalSave.discoveries && Array.isArray(finalSave.seenRegions) && finalSave.seenRegions.length >= 2, report.finalSaveSummary);
  await shot('epilogue-continued');
  await step('final');
  report.finalState = await state();

  // ================= 移动端触屏（844×390 DPR2） =================
  await checkGrowth(page, check, shot);
  await page.close();
  await context.close();
  const touchCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  touchCtx.on('requestfailed', r => networkErrors.push({ url: r.url(), error: r.failure() }));
  touchCtx.on('response', r => { if (r.status() >= 400) networkErrors.push({ url: r.url(), status: r.status() }); });
  const tpage = await touchCtx.newPage();
  const tErrors = [];
  const tConsole = [];
  tpage.on('pageerror', (e) => tErrors.push(String(e)));
  tpage.on('console', (m) => {
    if (m.type() === 'error') tConsole.push(m.text());
  });
  await tpage.goto(BASE, { waitUntil: 'load', timeout: 30000 });
  await tpage.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await tpage.evaluate(() => window.localStorage.clear());
  await tpage.reload({ waitUntil: 'load' });
  await tpage.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await sleep(700);
  const touchInfo = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      touchMode: g.input.touchMode,
      buttons: Array.from(document.querySelectorAll('.tbtn')).map((b) => b.getAttribute('data-act')),
      joystick: !!document.getElementById('joystick'),
      touchClass: document.body.classList.contains('touch'),
      touchKeys: (() => {
        const m = g.mode;
        g.mode = 'play';
        const out = { s1: g.touchKeys('skill1'), s2: g.touchKeys('skill2'), s3: g.touchKeys('skill3'), attack: g.touchKeys('attack') };
        g.mode = m;
        return out;
      })(),
      layout: (() => {
        const rect = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
        };
        return { attack: rect('.tbtn.a'), s1: rect('.tbtn.s1'), s2: rect('.tbtn.s2'), s3: rect('.tbtn.s3'), interact: rect('.tbtn.e'), potion: rect('.tbtn.h'), bag: rect('.tbtn.bag'), pause: rect('.tbtn.pause'), joy: rect('#joystick'), canvas: rect('#game-canvas') };
      })(),
      titleItems: g.titleView().items.map((i) => i.label),
      canvas: (() => {
        const c = document.getElementById('game-canvas');
        return { bw: c.width, bh: c.height };
      })(),
    };
  });
  await tpage.screenshot({ path: path.join(SHOTS, `v17-${String(++shotNo).padStart(2, '0')}-touch-title.png`) });
  check(
    'touch controls mounted: 8 buttons incl 3 skill slots + attack/interact/potion/bag/pause',
    touchInfo.touchMode === true &&
      touchInfo.joystick === true &&
      touchInfo.buttons.length === 8 &&
      ['attack', 'skill1', 'skill2', 'skill3', 'interact', 'potion', 'bag', 'pause'].every((id) => touchInfo.buttons.includes(id)) &&
      JSON.stringify(touchInfo.touchKeys.s1) === JSON.stringify(['k']) &&
      JSON.stringify(touchInfo.touchKeys.s2) === JSON.stringify(['l']) &&
      JSON.stringify(touchInfo.touchKeys.s3) === JSON.stringify(['u']),
    touchInfo
  );
  const L = touchInfo.layout;
  const overlap = (a, b) => !!a && !!b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  check(
    'touch layout: big attack bottom-right + 3 skills, bag top-left, pause top-right, no button overlap',
    !!L.attack && L.attack.w >= 60 && L.attack.x > 700 && L.attack.y > 280 &&
      !!L.s1 && !!L.s2 && !!L.s3 && [L.s1, L.s2, L.s3].every((b) => b && b.w >= 44) &&
      !!L.bag && L.bag.x < 80 && L.bag.y < 60 &&
      !!L.pause && L.pause.x > 740 && L.pause.y < 60 &&
      !!L.joy && L.joy.x < 80 && L.joy.y > 260 &&
      !overlap(L.attack, L.s1) && !overlap(L.attack, L.s2) && !overlap(L.attack, L.s3) && !overlap(L.potion, L.s2) && !overlap(L.potion, L.s3),
    L
  );
  report.touch = touchInfo;
  const tbox = await tpage.locator('#game-canvas').boundingBox();
  const tclick = async (lx, ly) => {
    await tpage.touchscreen.tap(tbox.x + (lx / 480) * tbox.width, tbox.y + (ly / 270) * tbox.height);
  };
  await tclick(240, 126);
  await sleep(400);
  check('touch slots panel opened', (await tpage.evaluate(() => window.__pixelIsekai.game.mode)) === 'slots', await tpage.evaluate(() => window.__pixelIsekai.game.mode));
  await tpage.screenshot({ path: path.join(SHOTS, `v17-${String(++shotNo).padStart(2, '0')}-touch-slots.png`) });
  await tclick(348, 74);
  await sleep(700);
  check('touch prologue starts', (await tpage.evaluate(() => window.__pixelIsekai.game.mode)) === 'prologue', await tpage.evaluate(() => window.__pixelIsekai.game.mode));
  await sleep(2600);
  await tclick(427, 18);
  await sleep(450);
  const tRecap = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { mode: g.mode, phase: g.prologue?.phase, transSkipped: g.prologue?.transSkipped, visited: g.prologue?.visited };
  });
  check('touch skip → recap card (not abrupt cut)', tRecap.mode === 'prologue' && tRecap.phase === 'recap', tRecap);
  await tpage.screenshot({ path: path.join(SHOTS, `v17-${String(++shotNo).padStart(2, '0')}-touch-prologue-recap.png`) });
  await tclick(240, 160);
  await sleep(2600);
  const tTown = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      mode: g.mode,
      stage: g.quest.stage,
      coin: g.items.coin,
      sword: g.equipment.sword,
      cloak: g.equipment.cloak,
      fire: g.flags.fireLearned,
      sheet: g.assets.heroCivil && g.heroSheet() === g.assets.heroCivil ? 'civil' : 'hero',
      prologueMode: g.prologueMode,
      prologueSeen: g.prologueSeen,
      dataset: document.body.dataset.gameMode,
    };
  });
  check('touch skip lands in Dawnstar: civil outfit, 0 coin, no sword/magic, skipped flag', tTown.mode === 'play' && tTown.stage === 0 && tTown.coin === 0 && tTown.sword === false && tTown.cloak === false && tTown.fire === false && tTown.sheet === 'civil' && tTown.prologueMode === 'skipped' && tTown.prologueSeen === true, tTown);
  await sleep(400);
  await tpage.screenshot({ path: path.join(SHOTS, `v17-${String(++shotNo).padStart(2, '0')}-touch-town.png`) });
  // v1.6 触屏紧凑 HUD + 3 技能键实按：普攻/跳斩
  const tHud = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const h = g.buildHud();
    const th = g.touchHudState();
    g.debugGiveWeapon('apprentice_sword');
    g.player.level = 2;
    g.player.maxMp = 60;
    g.player.mp = 60;
    g.monsters = [];
    g.debugSpawnMonster('goblin', 30, 0, 300);
    return { touch: h.touch, slots: (h.skillSlots ?? []).map((x) => `${x.key}:${x.name}`), th: th.skills.map((x) => x.label) };
  });
  check('touch compact HUD has 3 skill slots + touch state', tHud.touch === true && tHud.slots.length === 3 && tHud.slots[0] === 'K:火球术' && tHud.slots[1] === 'L:像素改写' && tHud.slots[2] === 'U:跳斩' && tHud.th.join(',') === '火球,改写,跳斩', tHud);
  await sleep(450);
  await tpage.locator('.tbtn.s3').tap();
  for (let i = 0; i < 20; i++) {
    if ((await tpage.evaluate(() => window.__pixelIsekai.game.player.skillCd.jump_slash)) > 0) break;
    await sleep(100);
  }
  await sleep(250);
  const tSkill = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { cd: g.player.skillCd.jump_slash, mp: g.player.mp, lock: g.debugLockName(), mode: g.mode, btnText: document.querySelector('.tbtn.s3 .tlabel')?.textContent };
  });
  check('touch skill 3 (跳斩) triggers skill + cooldown + lock', tSkill.cd > 0 && tSkill.mp < 58 && tSkill.lock === '哥布林' && tSkill.btnText === '跳斩', tSkill);
  await tpage.screenshot({ path: path.join(SHOTS, 'v17-touch-play.png') });
  await tpage.evaluate(() => window.__pixelIsekai.game.debugTalk('roland'));
  await sleep(350);
  const tDlg = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { mode: g.mode, dataset: document.body.dataset.gameMode, line: g.dialogue?.lines[0]?.text };
  });
  check('touch dialogue shows and hides touch controls via data-game-mode', tDlg.mode === 'dialogue' && tDlg.dataset === 'dialogue' && !!tDlg.line, tDlg);
  await tpage.screenshot({ path: path.join(SHOTS, `v17-${String(++shotNo).padStart(2, '0')}-touch-dialogue.png`) });
  await checkForgeTouch(tpage, check, name => tpage.screenshot({ path: path.join(SHOTS, `v17-${String(++shotNo).padStart(2, '0')}-touch-${name}.png`) }));
  check('touch context console/page errors empty', tErrors.length === 0 && tConsole.length === 0, { tErrors, tConsole });
  await touchCtx.close();

  check('desktop console, page and network clean', !networkErrors.length && !pageErrors.length && !consoleErrors.length, networkErrors);
  report.failed = null;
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
    2
  )
);
if (report.failed || report.checks.some(c => !c.ok)) process.exitCode = 1;
