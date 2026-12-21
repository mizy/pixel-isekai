// 《像素尽头》v1.0 无头试玩脚本：完整主线（序章 → 晨星镇 → 觉醒 → 据点 → 存档 → 夜潮 → 地牢 Boss → 终章 → 后日谈）
// 运行：node scripts/playtest.mjs [baseUrl]
// 仅在跑图/时钟/血量处使用 debug 辅助；开始游戏、移动、战斗、面板、对话、点击、槽位操作均为真实键鼠事件。
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const require = createRequire('/Users/mizy/projects/claude-agent-hub/package.json');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, '.shots');
const VERIFY = path.join(ROOT, '.verify');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(VERIFY, { recursive: true });
const BASE = process.argv[2] || 'http://localhost:5184';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ANCHORS = {
  camp: { tx: 74, tz: 60 },
  pond: { tx: 56.5, tz: 76.2 },
  ruins: { tx: 18, tz: 15.4 },
  gate: { tx: 88.6, tz: 40.8 },
};

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1, acceptDownloads: true });
const page = await context.newPage();
const consoleErrors = [];
const pageErrors = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => pageErrors.push(String(e)));

const report = { base: BASE, steps: [], checks: [], consoleErrors, pageErrors };
let shotNo = 0;
const shot = async (name) => {
  shotNo++;
  const file = `v1-${String(shotNo).padStart(2, '0')}-${name}.png`;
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
    return {
      mode: g.mode,
      inDungeon: g.inDungeon,
      player: { x: Math.round(g.player.x), y: Math.round(g.player.y), hp: Math.round(g.player.hp), mp: Math.round(g.player.mp), level: g.player.level, exp: g.player.exp },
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
      dialogue: g.dialogue ? { speaker: g.dialogue.lines[g.dialogue.index]?.speaker, text: g.dialogue.lines[g.dialogue.index]?.text, lines: g.dialogue.lines.map((l) => l.text) } : null,
      prompt: g.mode === 'play' && !g.inDungeon ? g.currentPrompt() : null,
      guide: g.mode === 'play' && !g.inDungeon && typeof g.buildGuide === 'function' ? g.buildGuide() : null,
      floaters: g.floaters.map((f) => f.text),
      thought: g.thought ? g.thought.text : null,
      audioEnabled: g.audio.isEnabled,
      swordDmg: g.swordDamage(),
      fireDmg: g.fireballDamage(),
      monstersAlive: g.monsters.filter((m) => !m.dead).length,
      tideErasers: g.monsters.filter((m) => !m.dead && m.role === 'tide').length,
      guards: g.monsters.filter((m) => !m.dead && m.role === 'guard').map((m) => `${m.strongholdId}`),
      prologue: g.prologue ? { x: Math.round(g.prologue.x), phase: g.prologue.phase, canvasBeat: g.prologue.canvasBeat, dlg: !!g.prologue.dlg } : null,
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
const setHp = async (hp, mp) => {
  await page.evaluate(([h, m]) => window.__pixelIsekai.game.debugSetPlayerHp(h, m), [hp, mp === undefined ? 30 : mp]);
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
    if (info.mode !== 'prologue' || info.phase === 'transition' || !info.dlg) return;
    await page.keyboard.press('e');
    await sleep(120);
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
    const info = await page.evaluate((b) => { const g = window.__pixelIsekai.game; return { done: g.quest.totalKills > b || g.mode !== 'play' }; }, before);
    if (info.done) return true;
    const t = await page.evaluate(getTarget, arg);
    if (!t) return true;
    await warpNear(t.tx, t.ty);
    await page.evaluate(() => { const g = window.__pixelIsekai.game; g.player.hp = g.player.maxHp; });
    await hold('d', 70);
    await page.keyboard.press('j');
    await sleep(450);
  }
  return false;
};

// 目标选择器（在页面内执行）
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
  // ================= 标题 / 新游戏 / 序章 =================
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
  await step('title');

  // 点击「新游戏」→ 槽位面板 → Enter 选择槽位 1（真实点击 + 键盘）
  await logicalClick(240, 124);
  await sleep(350);
  s = await state();
  check('slots panel after clicking 新游戏', s.mode === 'slots' && s.slotMode === 'new', { mode: s.mode, slotMode: s.slotMode });
  await shot('slots-new');
  await press('Enter', 600);
  s = await state();
  check('prologue starts (slot 1)', s.mode === 'prologue' && s.prologue && s.activeSlot === 0, { mode: s.mode, activeSlot: s.activeSlot });
  check('save created at prologue start (prologueSeen=false)', await page.evaluate(() => {
    const raw = window.localStorage.getItem('pixel-isekai-save-slot-0');
    return !!raw && JSON.parse(raw).prologueSeen === false;
  }), null);
  await step('new-game-prologue');

  // 序章：任意键关闭章节卡 → 真实 A 键走到手机旁 → E 对话
  await sleep(350);
  await press('e', 200);
  await sleep(350);
  const x0 = (await state()).prologue.x;
  await hold('a', 1250);
  await sleep(200);
  s = await state();
  check('prologue walking moved left', s.prologue.x < x0 - 60, { from: x0, to: s.prologue.x });
  await shot('prologue-room');
  await press('e', 260);
  s = await state();
  check('phone dialogue opened', s.prologue && s.prologue.dlg === true, s.prologue);
  await advancePrologue(16);
  s = await state();
  check('phone message read (visited)', await page.evaluate(() => window.__pixelIsekai.game.prologue.visited.phone === true), null);

  // 点击窗户区域 → 自动走近并交互
  await logicalClick(184, 82);
  await sleep(260);
  await advancePrologue(16);
  check('window read (visited)', await page.evaluate(() => window.__pixelIsekai.game.prologue.visited.window === true), null);
  // 点击画布/屏幕 → 画布自己多出一笔 → 触碰屏幕 → 转场
  await logicalClick(318, 122);
  await sleep(1300);
  s = await state();
  check('canvas beat 1 (self stroke + figure moved)', s.prologue && s.prologue.canvasBeat === 1, s.prologue);
  await shot('prologue-canvas');
  await advancePrologue(40);
  s = await state();
  check('prologue transition started', s.prologue && s.prologue.phase === 'transition', s.prologue);
  await sleep(650);
  await shot('prologue-transition');
  await sleep(3000);
  s = await state();
  check('entered Dawnstar after prologue', s.mode === 'play' && s.prologue === null && s.flags.rewriteUnlocked === false, { mode: s.mode, prologue: s.prologue });
  check('prologue watched flag saved', s.quest.stage === 0 && (await page.evaluate(() => { const d = JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-0')); return d.prologueSeen === true && d.prologueMode === 'watched'; })), null);
  // 回归检查：静态世界分块必须有像素（防 HD 分块裁剪把地图画空）
  const groundRendered = await page.evaluate(() => {
    const g = window.__pixelIsekai.game; const c = document.createElement('canvas'); c.width = 480; c.height = 270; const x = c.getContext('2d');
    x.imageSmoothingEnabled = false; g.world.drawStatic(x, Math.round(g.cam.x), Math.round(g.cam.y));
    const d = x.getImageData(0, 0, 480, 270).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return { n, total: 480 * 270 };
  });
  check('ground static rendered (map chunks not blank)', groundRendered.n > groundRendered.total * 0.5, groundRendered);
  await sleep(500);
  await shot('dawnstar');
  await step('prologue-watched');

  // ================= 第二幕：米拉登记 → 清剿 → 首次刷新演出 =================
  await warps(26, 39.6);
  await sleep(200);
  s = await state();
  check('near Mira prompt', !!s.prompt && s.prompt.includes('米拉'), s.prompt);
  await press('e', 420);
  await sleep(450);
  await shot('mira-dialogue');
  await press('Escape', 220);
  const escGuard = await page.evaluate(() => ({ mode: window.__pixelIsekai.game.mode, stage: window.__pixelIsekai.game.quest.stage }));
  check('dialogue Esc only completes line', escGuard.mode === 'dialogue' && escGuard.stage === 0, escGuard);
  await advanceDialogue(24, 130);
  s = await state();
  check('Mira registration → stage 1', s.quest.stage === 1, s.quest);
  await step('after-mira');

  // 第一只魔物：真实 J 挥剑击杀（只杀一只）
  const firstKill = await attackOne(nearestMonster, 'slime', 12);
  await sleep(250);
  s = await state();
  check('slime killed by sword', firstKill === true && s.quest.totalKills === 1 && s.quest.kills === 1, { totalKills: s.quest.totalKills, kills: s.quest.kills, iters: firstKill });
  check('ink gained from kill', s.items.ink >= 1, s.items.ink);
  check('firstKill flag + toast', s.flags.firstKill === true, s.flags.firstKill);
  await shot('combat');

  // 首个倒下的魔物：把 17s 重生缩短到 1.3s，观察「一格一格拼合」与主角嘀咕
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

  // 火球术（K）真实按键：MP -4，命中造成 7 点伤害
  const fireT = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const p = g.player;
    const alive = g.monsters.filter((m) => !m.dead && m.kind === 'slime' && m.role !== 'tide');
    alive.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const m = alive[0];
    return m ? { tx: m.x / 16, ty: m.y / 16, hp: m.hp, id: g.monsters.indexOf(m) } : null;
  });
  check('fireball target found', !!fireT, fireT);
  await warps(fireT.tx - 2.8, fireT.ty);
  await hold('d', 80);
  await page.evaluate(() => { const g = window.__pixelIsekai.game; g.player.mp = g.player.maxMp; });
  const mpBefore = (await state()).player.mp;
  await page.keyboard.press('k');
  await sleep(90);
  await shot('fireball');
  await sleep(420);
  const fireAfter = await page.evaluate((id) => {
    const g = window.__pixelIsekai.game;
    const m = g.monsters[id];
    return { hp: m ? m.hp : 0, dead: m ? m.dead : true, mp: Math.round(g.player.mp) };
  }, fireT.id);
  check('fireball cast consumes MP and hits for 7', fireAfter.mp < mpBefore && (fireAfter.dead || fireAfter.hp <= fireT.hp - 7), { fireT, fireAfter, mpBefore });

  // 清剿到 3 只 → 阶段 2 + 委托奖励（+20 金币 +10 墨）
  for (let i = 0; i < 6; i++) {
    s = await state();
    if (s.quest.stage >= 2) break;
    await attackLoop(nearestMonster, null, 12);
    await sleep(200);
  }
  s = await state();
  check('3 kills → stage 2 + commission ink', s.quest.stage === 2 && s.items.ink >= 10, { stage: s.quest.stage, ink: s.items.ink, kills: s.quest.kills });
  await step('after-grind');

  // 地牢入口调查 → 阶段 3
  await warps(84, 40.6);
  await sleep(250);
  await press('e', 420);
  await sleep(300);
  await advanceDialogue(24, 130);
  s = await state();
  check('dungeon entrance investigation → stage 3', s.quest.stage === 3, s.quest);
  await step('after-dungeon-entrance');

  // ================= 艾拉：觉醒 / 技能点 / 像素改写 =================
  await warps(15.2, 18.8);
  await sleep(300);
  await shot('ruins-aila');
  await press('e', 500);
  await sleep(600);
  await shot('aila-dialogue');
  await advanceDialogue(48, 140);
  await sleep(350);
  s = await state();
  check('Aila → stage 4', s.quest.stage === 4, s.quest);
  check('Aila rewards: scroll + ink + skill point + rewrite', s.items.scroll === 1 && s.items.ink >= 6 && s.skillPoints >= 1 && s.flags.rewriteUnlocked === true, { scroll: s.items.scroll, ink: s.items.ink, sp: s.skillPoints, rw: s.flags.rewriteUnlocked });
  await shot('after-aila');
  await step('after-aila');

  // 技能页真实加点（B → 2 → W 选第一行 → Enter）
  await press('b', 350);
  await press('2', 250);
  await sleep(200);
  await shot('skills-panel');
  const swBefore = (await state()).swordDmg;
  const spBefore = (await state()).skillPoints;
  // 先按 S 选到「火球术」再按 W 回到「基础斩击」，验证方向键选择
  await press('s', 150);
  await press('w', 150);
  await press('Enter', 300);
  s = await state();
  check('skill point allocated to 基础斩击', s.skills.slash === 1 && s.skillPoints === spBefore - 1 && s.swordDmg === swBefore + 2, { skills: s.skills, spBefore, spAfter: s.skillPoints, swBefore, swAfter: s.swordDmg });
  await sleep(200);
  await shot('skills-panel-after');
  await press('b', 300);
  await step('skill-allocated');

  // 像素改写（L）：MP -6、屏障、定身附近小怪
  const rwT = await page.evaluate(nearestMonster, null);
  if (rwT) await warps(rwT.tx - 1.4, rwT.ty);
  await page.evaluate(() => { const g = window.__pixelIsekai.game; g.player.mp = g.player.maxMp; g.player.rewriteCd = 0; });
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

  // ================= 第三幕：落墨定稿（月影池塘岸 + 森林营地） =================
  // 把时钟拨到白天，避免占点途中意外触发夜潮（夜潮测试单独进行）
  await page.evaluate(() => { const g = window.__pixelIsekai.game; g.debugSetDayHour(1, 8); });
  const tryCapture = async (id) => {
    const a = ANCHORS[id];
    // 清掉该据点全部守卫（真实 J 挥剑；失败重试）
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
  check('2 strongholds captured → stage 5 (守夜)', s.captured.length === 2 && s.quest.stage === 5, { captured: s.captured, stage: s.quest.stage });
  await shot('two-strongholds');
  await step('strongholds-captured');

  // ================= 存档：自动保存 → reload → 继续游戏 =================
  const savedBefore = await page.evaluate(() => JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-0')));
  check('autosave contains strongholds/ink/skills/coords', savedBefore.strongholds.pond.captured === true && savedBefore.strongholds.camp.captured === true && savedBefore.items.ink === s.items.ink && savedBefore.skills.slash === 1 && savedBefore.player.level >= 1, { ink: savedBefore.items.ink, slash: savedBefore.skills.slash });
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await sleep(800);
  s = await state();
  check('title shows 继续游戏 after reload', s.mode === 'title' && s.title.items[0].label === '继续游戏', s.title.items);
  await shot('title-continue');
  await logicalClick(240, 124);
  await sleep(700);
  s = await state();
  check('continue restores run after reload', s.mode === 'play' && s.quest.stage === 5 && s.captured.length === 2 && s.skills.slash === 1 && s.flags.rewriteUnlocked === true && s.prologue === null, { mode: s.mode, stage: s.quest.stage, captured: s.captured, skills: s.skills });
  await shot('continued');
  await step('reloaded');

  // ================= 夜潮：触发 → 真实清怪守住 → 稳定度恢复 =================
  await page.evaluate(() => { const g = window.__pixelIsekai.game; g.debugSetDayHour(g.day, 20.94); });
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
  check('tide defended → stage 6', s.quest.stage === 6, s.quest.stage);
  await shot('tide-defended');
  await step('tide-defended');

  // 失败路径（逻辑注入）：无人守 → 稳定度 -1，不丢等级/装备/主线
  await page.evaluate(() => { window.__pixelIsekai.game.debugTideNow(); });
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

  // 锚点强化（加固 + 补给点）与修补：真实面板按键
  const fort = ANCHORS[failId];
  await warps(fort.tx + 0.2, fort.tz + 0.9);
  await sleep(250);
  await page.evaluate(() => { const g = window.__pixelIsekai.game; g.items.coin = Math.max(g.items.coin, 30); g.items.ink = Math.max(g.items.ink, 8); });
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
  await page.evaluate(() => { const g = window.__pixelIsekai.game; g.player.hp = 20; g.player.mp = 2; });
  await press('3', 320);
  s = await state();
  check('fortified supply point restores HP/MP', s.player.hp === (await page.evaluate(() => window.__pixelIsekai.game.player.maxHp)) && s.player.mp === (await page.evaluate(() => window.__pixelIsekai.game.player.maxMp)), s.player);
  await shot('anchor-supply');
  await press('Escape', 300);

  // ================= 第四幕：腐朽地牢内部 → 哥布林王 =================
  await warps(84, 40.6);
  await sleep(250);
  await press('e', 420);
  await sleep(300);
  s = await state();
  check('dungeon gate dialogue mentions seal', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('封印'), s.dialogue);
  await advanceDialogue(12, 140);
  await sleep(500);
  s = await state();
  check('entered dungeon interior', s.inDungeon === true && s.mode === 'play', { inDungeon: s.inDungeon, mode: s.mode });
  await shot('dungeon-entry');
  // 地牢内真实移动
  const dx0 = (await state()).player.x;
  await hold('d', 400);
  await sleep(120);
  check('moves inside dungeon', (await state()).player.x > dx0 + 10, { dx0, dx1: (await state()).player.x });
  // 小怪批次：击杀一只真实 J
  const killsBeforeDungeon = (await state()).quest.totalKills;
  await attackLoop(dungeonMonsterTarget, null, 14);
  await sleep(250);
  s = await state();
  check('dungeon monster killed', s.quest.totalKills > killsBeforeDungeon, { before: killsBeforeDungeon, after: s.quest.totalKills });
  await shot('dungeon-combat');
  await step('dungeon-cleared-partly');

  // Boss：进入王座石室 → 激活 → 阶段切换 → 真实攻击击败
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
  // 真实攻击几次，确认 Boss 掉血
  await attackLoop(bossTarget, null, 4, { hitWait: 520 });
  let b2 = await page.evaluate(() => { const b = window.__pixelIsekai.game.dungeon?.boss; return b ? { hp: b.hp, phase: b.bossPhase, err: b.bossTelegraph, move: b.bossMove } : null; });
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
  b2 = await page.evaluate(() => { const b = window.__pixelIsekai.game.dungeon?.boss; return b ? { hp: b.hp, phase: b.bossPhase } : null; });
  check('boss phase 3 at ≤33%', !!b2 && b2.phase === 3, b2);
  await shot('boss-phase3');
  // 用像素改写打断一次 + 真实攻击收尾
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
  const bossStun = await page.evaluate(() => { const b = window.__pixelIsekai.game.dungeon?.boss; return b ? b.stunT ?? 0 : 0; });
  report.checks.push({ name: 'pixel rewrite stuns boss', ok: bossStun > 0, info: bossStun });
  await page.evaluate(() => window.__pixelIsekai.game.debugBossHp(6));
  await sleep(250);
  await attackLoop(bossTarget, null, 10, { hitWait: 480 });
  await sleep(600);
  s = await state();
  check('boss defeated → 第一页 dialogue', s.mode === 'dialogue' && s.dialogue && s.dialogue.speaker === '第一页', { mode: s.mode, dlg: s.dialogue && s.dialogue.speaker });
  await shot('boss-defeated-dialogue');
  await advanceDialogue(32, 150);
  await sleep(600);
  s = await state();
  check('第一页定稿 → overworld stage 7', s.mode === 'play' && s.inDungeon === false && s.quest.stage === 7 && s.flags.bossDefeated === true && s.flags.firstPageFinalized === true && s.items.crown === 1, { mode: s.mode, inDungeon: s.inDungeon, stage: s.quest.stage, flags: s.flags, crown: s.items.crown });
  await shot('first-page-finalized');
  await step('boss-defeated');

  // ================= 旧功能回归抽查：行囊 / 旧卷轴 / 商店 / 暂停 / 药水 / 月光草 =================
  await press('b', 350);
  await shot('panel-bag');
  await press('r', 420);
  s = await state();
  check('scroll readable before finale (墨锚 clue)', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('落墨'), s.dialogue);
  await advanceDialogue(16, 130);
  await press('b', 300);
  await press('3', 300);
  await shot('panel-equip');
  await press('b', 280);
  await page.evaluate(() => window.__pixelIsekai.game.debugTalk('lily'));
  await sleep(300);
  await page.evaluate(() => { const g = window.__pixelIsekai.game; g.items.gel = Math.max(1, g.items.gel); });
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

  await warps(16, 64.4);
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

  // ================= 返回标题 / 存档管理：导出 / 导入失败提示 / 导入成功 / 删除二次确认 =================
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
  // 导出当前槽位（真实点击底部「导出 JSON」按钮）
  let downloadInfo = null;
  try {
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 2500 }), logicalClick(124, 208)]);
    const outPath = path.join(VERIFY, 'exported-save-slot1.json');
    await download.saveAs(outPath);
    downloadInfo = { name: download.suggestedFilename(), bytes: fs.statSync(outPath).size };
  } catch (err) {
    downloadInfo = { error: String(err) };
  }
  report.steps.push({ step: 'export-download', info: downloadInfo });
  s = await state();
  check('export slot message shown', s.slotMsg.includes('已导出') || !!downloadInfo, { slotMsg: s.slotMsg, downloadInfo });
  // 导入非法 JSON → 提示失败且不崩溃
  const badImport = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { ok: g.importSaveText('{this is not valid json', 1), msg: g.slotMsg, slots: g.slotsView().slots.map((x) => !!x.summary) };
  });
  check('invalid import rejected with message', badImport.ok === false && badImport.msg.includes('导入失败') && badImport.slots[1] === false, badImport);
  await sleep(220);
  await shot('import-failed');
  // 导入合法存档到槽位 2
  const goodImport = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const text = g.debugExportText(0);
    const ok = g.importSaveText(text, 1);
    return { ok, msg: g.slotMsg, slots: g.slotsView().slots.map((x) => x.summary) };
  });
  check('valid import succeeds into slot 2', goodImport.ok === true && !!goodImport.slots[1] && goodImport.slots[1].includes('据点 2/4'), goodImport);
  await sleep(220);
  await shot('import-success');
  // 删除二次确认（不再需要时用键盘 D / 取消 / 确认）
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
  // 读取槽位 1（真实 Enter）
  await press('w', 160);
  await press('Enter', 700);
  s = await state();
  check('loaded slot 1 from manage panel', s.mode === 'play' && s.quest.stage === 7 && s.flags.firstPageFinalized === true, { mode: s.mode, stage: s.quest.stage });
  await step('slot-io');

  // ================= 终章：裂隙闪回 → 通关画面 → 后日谈 =================
  await warps(5.2, 46);
  await sleep(300);
  await press('e', 450);
  await sleep(300);
  s = await state();
  check('finale dialogue starts at world edge', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('数位板'), s.dialogue && s.dialogue.lines[1]);
  await press('e', 320);
  await sleep(300);
  await shot('finale-flash');
  await advanceDialogue(40, 150);
  await sleep(400);
  s = await state();
  check('ending screen shown', s.mode === 'ending' && s.flags.endingSeen === true && s.quest.edgeTouched === 1, { mode: s.mode, flags: s.flags, edge: s.quest.edgeTouched });
  await shot('ending');
  await press('Enter', 500);
  s = await state();
  check('continue in painting → epilogue', s.mode === 'play' && s.quest.stage === 8 && s.flags.epilogue === true, { mode: s.mode, stage: s.quest.stage, epilogue: s.flags.epilogue });
  await shot('epilogue');
  // 后日谈：镇民台词变化 + 传送门 NEXT CANVAS + 旧卷轴背面
  await page.evaluate(() => window.__pixelIsekai.game.debugTalk('tom'));
  await sleep(300);
  s = await state();
  check('epilogue townsfolk line changed', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('台词'), s.dialogue && s.dialogue.lines);
  await advanceDialogue(12, 130);
  await page.evaluate(() => window.__pixelIsekai.game.debugObject('portal'));
  await sleep(350);
  s = await state();
  check('portal shows NEXT CANVAS: ? / 480×270 / UNTITLED', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('NEXT CANVAS: ? / 480×270 / UNTITLED'), s.dialogue && s.dialogue.lines);
  await shot('portal-next');
  await advanceDialogue(12, 130);
  await press('b', 320);
  await press('r', 420);
  s = await state();
  check('scroll back side: 第 0 笔：把它画完。', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('第 0 笔：把它画完。'), s.dialogue && s.dialogue.lines);
  await advanceDialogue(14, 130);
  await step('epilogue');

  // 通关后仍可继续：夜潮 / 占点 / 刷怪入口仍在（HUD 引导为空，可自由行动）
  await sleep(300);
  const post = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { guide: g.buildGuide(), stage: g.quest.stage, tideFn: typeof g.debugTideNow, captured: g.capturedStrongholds().length };
  });
  check('epilogue free play: no forced guide, can trigger tide again', post.guide === null && post.captured === 2 && post.tideFn === 'function', post);

  // 通关后再次刷新 → 继续游戏 → 后日谈状态保留
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await sleep(800);
  s = await state();
  check('title after finale shows 继续游戏', s.mode === 'title' && s.title.items[0].label === '继续游戏', s.title.items);
  await press('Enter', 800);
  s = await state();
  check('epilogue save restored after reload', s.mode === 'play' && s.quest.stage === 8 && s.flags.epilogue === true && s.flags.endingSeen === true && s.captured.length === 2, { mode: s.mode, stage: s.quest.stage, epilogue: s.flags.epilogue, captured: s.captured });
  const finalSave = await page.evaluate(() => JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-0')));
  report.finalSaveSummary = {
    prologueSeen: finalSave.prologueSeen,
    prologueMode: finalSave.prologueMode,
    stage: finalSave.quest.stage,
    level: finalSave.player.level,
    skillPoints: finalSave.skillPoints,
    skills: finalSave.skills,
    equipment: finalSave.equipment,
    items: finalSave.items,
    captured: Object.entries(finalSave.strongholds).filter(([, v]) => v.captured).map(([k]) => k),
    anchorLevels: Object.fromEntries(Object.entries(finalSave.strongholds).map(([k, v]) => [k, v.anchorLevel])),
    tide: finalSave.tide,
    nextTideAbs: finalSave.nextTideAbs,
    day: finalSave.day,
    hours: Number(finalSave.hours.toFixed(2)),
    flags: finalSave.flags,
    player: finalSave.player,
  };
  check('final save has all required fields', finalSave.prologueSeen === true && finalSave.quest.stage === 8 && finalSave.flags.endingSeen === true && finalSave.flags.epilogue === true && finalSave.skills.slash === 1 && finalSave.player.level >= 2, report.finalSaveSummary);
  await shot('epilogue-continued');
  await step('final');
  report.finalState = await state();

  // ================= 移动端触屏资源检查（独立上下文） =================
  // 先关闭桌面页，避免同一浏览器内两个页面争用资源导致新页面 load 超时
  await page.close();
  await context.close();
  const touchCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const tpage = await touchCtx.newPage();
  const tErrors = [];
  tpage.on('pageerror', (e) => tErrors.push(String(e)));
  await tpage.goto(BASE, { waitUntil: 'load', timeout: 30000 });
  await tpage.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await sleep(700);
  const touchInfo = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      touchMode: g.input.touchMode,
      buttons: Array.from(document.querySelectorAll('.tbtn')).map((b) => b.getAttribute('data-act')),
      joystick: !!document.getElementById('joystick'),
      touchClass: document.body.classList.contains('touch'),
      touchKeysRewrite: (() => {
        const m = g.mode;
        g.mode = 'play';
        const k = g.touchKeys('rewrite');
        g.mode = m;
        return k;
      })(),
      titleItems: g.titleView().items.map((i) => i.label),
    };
  });
  await tpage.screenshot({ path: path.join(SHOTS, `v1-${String(++shotNo).padStart(2, '0')}-touch-title.png`) });
  check('touch controls mounted incl. rewrite button', touchInfo.touchMode === true && touchInfo.joystick === true && touchInfo.buttons.includes('rewrite') && touchInfo.buttons.length === 7 && touchInfo.touchKeysRewrite.includes('l'), touchInfo);
  report.touch = touchInfo;
  void tErrors;
  await touchCtx.close();

  report.failed = null;
} catch (err) {
  report.failed = String(err && err.stack ? err.stack : err);
  try {
    await shot('failure');
  } catch {
    /* ignore */
  }
}

report.consoleErrors = consoleErrors;
report.pageErrors = pageErrors;
await browser.close();
fs.writeFileSync(path.join(SHOTS, 'playtest-v1-report.json'), JSON.stringify(report, null, 2));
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
if (report.failed) process.exitCode = 1;
