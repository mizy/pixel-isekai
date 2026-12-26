#!/usr/bin/env node
// 高清渲染 / 高清头像 / 立绘 / 字体验收截图与数值检查
// 用法：node scripts/ai-art/verify-hd-shots.mjs [baseUrl]
// 依赖：playwright-core 与 @napi-rs/canvas（解析自 CAH 仓库，可用 CAH_REPO_ROOT 覆盖）
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { generateHdStyleSamples } from './verify-hd-style.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAH_ROOT = process.env.CAH_REPO_ROOT || '/Users/mizy/projects/claude-agent-hub';
const require = createRequire(path.join(CAH_ROOT, 'package.json'));
const { chromium } = require('playwright-core');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const BASE = process.argv[2] || 'http://localhost:5184';
const SHOTS = path.join(ROOT, '.shots');
const VERIFY = path.join(ROOT, '.verify');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(VERIFY, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const report = { base: BASE, checks: [], canvas: {}, assets: {}, consoleErrors: [], pageErrors: [], shots: [] };
const check = (name, cond, info) => {
  report.checks.push({ name, ok: !!cond, info: info === undefined ? null : info });
  if (!cond) throw new Error(`check failed: ${name} :: ${JSON.stringify(info)}`);
};
const shot = async (page, name) => {
  const file = `hd-${name}.png`;
  await page.screenshot({ path: path.join(SHOTS, file) });
  report.shots.push(file);
  return file;
};

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});

async function openPage(viewport, dpr, touch = false) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e)));
  await page.goto(BASE, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30000 });
  await sleep(500);
  return { ctx, page };
}

const canvasInfo = (page) => page.evaluate(() => {
  const c = document.getElementById('game-canvas-webgpu');
  const g = window.__pixelIsekai?.game;
  return { bw: c.width, bh: c.height, cssW: c.style.width, cssH: c.style.height, dpr: devicePixelRatio, scale: g?.renderScale ?? null };
});

// ===================== 1) 主视口 1440×810 DPR=1 =====================
let { ctx, page } = await openPage({ width: 1440, height: 810 }, 1, false);
let ci = await canvasInfo(page);
report.canvas.desktop1440 = ci;
check('1440×810 DPR1 backing = 1440×810 (3×)', ci.bw === 1440 && ci.bh === 810, ci);
await shot(page, 'title');
await shot(page, 'text-title');

const assetInfo = await page.evaluate(() => {
  const a = window.__pixelIsekai.assets;
  const dims = (img) => img ? [img.naturalWidth, img.naturalHeight] : null;
  return {
    heroSprite: dims(a.sprites.hero),
    slimeSprite: dims(a.sprites.slime),
    slider: dims(a.sprites.hero),
    portraitsHd: Object.fromEntries(Object.entries(a.portraitsHd).map(([k, v]) => [k, dims(v)])),
    fullbody: dims(a.heroFullbody),
    tileset: dims(a.tileset),
    title: dims(a.env?.title),
    envHdScale: a.env?.hdScale,
    legacyPortraits: dims(a.portraits),
  };
});
report.assets = assetInfo;
check('hero HD sprite sheet 1152×384 (72×96×16×4)', assetInfo.heroSprite[0] === 1152 && assetInfo.heroSprite[1] === 384, assetInfo.heroSprite);
check('procedural slime fallback stays 384×128', assetInfo.slimeSprite[0] === 384 && assetInfo.slimeSprite[1] === 128, assetInfo.slimeSprite);
check('9 HD portraits loaded 512×512', Object.keys(assetInfo.portraitsHd).length >= 9 && Object.values(assetInfo.portraitsHd).every((d) => d[0] === 512 && d[1] === 512), assetInfo.portraitsHd);
check('hero fullbody loaded height 1024', assetInfo.fullbody && assetInfo.fullbody[1] === 1024, assetInfo.fullbody);
check('AI tileset 384×192 (48×48 × 24)', assetInfo.tileset[0] === 384 && assetInfo.tileset[1] === 192, assetInfo.tileset);
check('AI title 1440×810', assetInfo.title[0] === 1440 && assetInfo.title[1] === 810, assetInfo.title);
check('env hdScale = 3', assetInfo.envHdScale === 3, assetInfo.envHdScale);

// 开始新游戏（跳过序章）→ 白天广场、夜晚、战斗/施法
await page.evaluate(() => {
  localStorage.clear();
  const g = window.__pixelIsekai.game;
  g.debugNewGame(0, true);
  g.fadeIn = 0;
  g.debugSetDayHour(1, 10);
  g.debugWarp(160, 163);
});
await sleep(450);
await shot(page, 'town-day');
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.debugSetDayHour(1, 22);
  g.debugWarp(160, 161);
});
await sleep(350);
await shot(page, 'night');

// 战斗 / 施法
const target = await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.debugSetDayHour(1, 11);
  const m = g.monsters.find((x) => !x.dead && x.kind === 'slime');
  if (!m) return null;
  g.debugWarp(m.x / 16 - 1.4, m.y / 16);
  g.player.mp = g.player.maxMp;
  return { tx: m.x / 16, ty: m.y / 16 };
});
await sleep(250);
if (target) {
  await page.keyboard.press('j');
  await sleep(90);
  await shot(page, 'combat');
  await sleep(450);
  await page.keyboard.press('k');
  await sleep(110);
  await shot(page, 'cast');
  await sleep(450);
}

// 米拉 / 露娜 / 艾拉 高清对话头像（全文显示）
const openTalk = async (id, setup = '') => {
  await page.evaluate(([id, setup]) => {
    const g = window.__pixelIsekai.game;
    g.debugPlay();
    if (setup === 'aila') g.debugSetStage(3);
    g.debugTalk(id);
  }, [id, setup]);
  await sleep(220);
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    if (g.dialogue) {
      g.dialogue.index = 0;
      g.dialogue.charT = 999;
    }
  });
  await sleep(120);
};

await openTalk('mira');
await shot(page, 'dialogue-mira');
await shot(page, 'text-dialogue-mira');

await openTalk('luna');
await shot(page, 'dialogue-luna');

await openTalk('aila', 'aila');
await shot(page, 'dialogue-aila');
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  if (g.dialogue) { g.dialogue.index = 1; g.dialogue.charT = 999; }
});
await sleep(120);
await shot(page, 'text-dialogue-aila');

// 行囊四页签（键鼠截图）：背包 / 技能 / 装备 / 角色立绘页
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.debugPlay();
  g.player.level = 5;
  g.player.hp = 88;
  g.player.mp = 24;
  g.player.maxMp = 30;
  g.quest.totalKills = 18;
  g.progression.restore({ ...g.progression.read(), skills: { ...g.skills, slash: 2, fire: 1 }, skillPoints: 3 });
  g.items = { herb: 3, potion: 2, gel: 4, ear: 2, coin: 150, ink: 14, scroll: 1, crown: 1 };
  g.debugPanel(0);
});
await sleep(160);
await shot(page, 'inventory-bag');
await page.evaluate(() => window.__pixelIsekai.game.debugPanel(1));
await sleep(160);
await shot(page, 'inventory-skills');
await page.evaluate(() => window.__pixelIsekai.game.debugPanel(2));
await sleep(160);
await shot(page, 'inventory-equip');
await page.evaluate(() => window.__pixelIsekai.game.debugPanel(3));
await sleep(200);
await shot(page, 'inventory-character');
await shot(page, 'inventory-kbmouse-character');
await shot(page, 'text-inventory-character');

// 暂停 / 操作说明 / 存档槽位 / 墨锚 / 世界边缘终章文本 / 通关画面
await page.evaluate(() => { const g = window.__pixelIsekai.game; g.debugPlay(); g.debugPause(0); });
await sleep(150);
await shot(page, 'text-pause');
await page.evaluate(() => { window.__pixelIsekai.game.mode = 'help'; });
await sleep(150);
await shot(page, 'text-help');
await page.evaluate(() => { const g = window.__pixelIsekai.game; g.debugPlay(); g.debugOpenSlots('manage'); });
await sleep(200);
await shot(page, 'text-slots');
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.debugPlay();
  g.anchorId = 'camp';
  g.items.ink = 14;
  g.mode = 'anchor';
});
await sleep(160);
await shot(page, 'text-anchor');

// 世界边缘（终章长文本 + HD 场景头像）
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.debugPlay();
  g.debugSetStage(7);
  g.debugWarp(5.8, 162);
});
await sleep(220);
await shot(page, 'world-edge');
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  const it = g.interactables.find((o) => o.id === 'edge_rift_w');
  if (it) g.interact(it);
  if (g.dialogue) { g.dialogue.index = 5; g.dialogue.charT = 999; }
});
await sleep(220);
await shot(page, 'dialogue-worldedge');
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  if (g.dialogue) { g.dialogue.index = 1; g.dialogue.charT = 999; }
});
await sleep(150);
await shot(page, 'text-dialogue-worldedge');

await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.debugPlay();
  g.fadeIn = 0;
  g.mode = 'ending';
  g.endingSel = 0;
});
await sleep(220);
await shot(page, 'text-ending');

await ctx.close();

// ===================== 2) 1920×1080 DPR=1（4×） =====================
({ ctx, page } = await openPage({ width: 1920, height: 1080 }, 1, false));
ci = await canvasInfo(page);
report.canvas.desktop1920 = ci;
check('1920×1080 DPR1 backing = 1920×1080 (4×)', ci.bw === 1920 && ci.bh === 1080, ci);
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.debugNewGame(0, true);
  g.fadeIn = 0;
  g.debugSetDayHour(1, 10);
  g.debugWarp(160, 163);
});
await sleep(350);
await shot(page, '1920-town');
await ctx.close();

// ===================== 3) 1440×810 DPR=2（6×，上限 2880×1620） =====================
({ ctx, page } = await openPage({ width: 1440, height: 810 }, 2, false));
ci = await canvasInfo(page);
report.canvas.desktop1440dpr2 = ci;
check('1440×810 DPR2 backing capped at 2880×1620 (6×)', ci.bw === 2880 && ci.bh === 1620, ci);
await ctx.close();

// ===================== 4) 触屏 844×390 DPR=2 =====================
({ ctx, page } = await openPage({ width: 844, height: 390 }, 2, true));
ci = await canvasInfo(page);
report.canvas.touch844 = ci;
check('touch 844×390 DPR2 backing ≈ css×DPR (>1200px wide, ≤2880)', ci.bw > 1200 && ci.bw <= 2880 && Math.abs(ci.bw / ci.bh - 16 / 9) < 0.01, ci);
await shot(page, 'touch-title');
await shot(page, 'text-touch');
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.debugNewGame(0, true);
  g.fadeIn = 0;
  g.debugSetDayHour(1, 10);
  g.debugWarp(160, 163);
});
await sleep(350);
await shot(page, 'touch-play');
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.player.level = 5;
  g.progression.restore({ ...g.progression.read(), skillPoints: 3 });
  g.items = { herb: 3, potion: 2, gel: 4, ear: 2, coin: 150, ink: 14, scroll: 1, crown: 1 };
  g.debugPanel(3);
});
await sleep(220);
await shot(page, 'inventory-character-touch');
await page.evaluate(() => { const g = window.__pixelIsekai.game; g.debugPlay(); g.debugTalk('mira'); if (g.dialogue) g.dialogue.charT = 999; });
await sleep(200);
await shot(page, 'dialogue-mira-touch');

// 触屏热区与弹窗遮挡检查（弹窗模式下隐藏会遮字的摇杆/按键，全部走画布点击热区）
const trect = await page.evaluate(() => {
  const r = document.getElementById('game-canvas-webgpu').getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
});
const tapLogical = async (lx, ly) => page.touchscreen.tap(trect.left + (lx / 480) * trect.width, trect.top + (ly / 270) * trect.height);

check('touch dialogue: overlay controls hidden', await page.evaluate(() => getComputedStyle(document.getElementById('touch-controls')).display) === 'none', null);
await tapLogical(240, 135);
await sleep(160);
const tdlg = await page.evaluate(() => { const g = window.__pixelIsekai.game; return { mode: g.mode, idx: g.dialogue?.index ?? -1 }; });
check('touch dialogue: tap advances line', tdlg.idx === 1 || tdlg.mode === 'play', tdlg);

await page.evaluate(() => { const g = window.__pixelIsekai.game; g.debugPlay(); g.debugPanel(3); });
await sleep(120);
check('touch panel: overlay controls hidden', await page.evaluate(() => getComputedStyle(document.getElementById('touch-controls')).display) === 'none', null);
await tapLogical(411, 17); // 角色页右上角「关闭」
await sleep(160);
check('touch panel: close hot zone works', (await page.evaluate(() => window.__pixelIsekai.game.mode)) === 'play', null);

await page.evaluate(() => { const g = window.__pixelIsekai.game; g.debugPlay(); g.items.scroll = 1; g.debugPanel(0); });
await sleep(120);
await tapLogical(240, 230); // 背包页旧卷轴提示条
await sleep(180);
check('touch bag: tap read-hint opens old scroll dialogue', (await page.evaluate(() => window.__pixelIsekai.game.mode)) === 'dialogue', null);

await page.evaluate(() => { const g = window.__pixelIsekai.game; g.debugPlay(); g.mode = 'help'; });
await sleep(100);
check('touch help: overlay controls hidden', await page.evaluate(() => getComputedStyle(document.getElementById('touch-controls')).display) === 'none', null);
await tapLogical(240, 135);
await sleep(140);
check('touch help: tap returns to pause', (await page.evaluate(() => window.__pixelIsekai.game.mode)) === 'pause', null);
check('touch pause: overlay controls visible', await page.evaluate(() => getComputedStyle(document.getElementById('touch-controls')).display) !== 'none', null);

await page.evaluate(() => { const g = window.__pixelIsekai.game; g.debugPlay(); g.items.potion = 0; g.items.coin = 100; g.debugTalk('balo'); });
await sleep(150);
const shopMode = await page.evaluate(() => { const g = window.__pixelIsekai.game; return { mode: g.mode, hidden: getComputedStyle(document.getElementById('touch-controls')).display === 'none', potion: g.items.potion }; });
await tapLogical(240, 100); // 第 1 行：购买回复药水
await sleep(140);
const shopAfter = await page.evaluate(() => { const g = window.__pixelIsekai.game; return { potion: g.items.potion, coin: g.items.coin, msg: g.shopMsg }; });
await tapLogical(16, 16); // 面板外
await sleep(150);
const shopClosed = await page.evaluate(() => window.__pixelIsekai.game.mode);
check('touch shop: overlay hidden + tap row buys potion + tap outside closes', shopMode.mode === 'shop' && shopMode.hidden && shopAfter.potion === 1 && shopAfter.coin === 90 && shopClosed === 'play', { shopMode, shopAfter, shopClosed });
await ctx.close();
await browser.close();

// ===================== 5–6) 生成风格样张与新旧资产对照图 =====================
const styleShots = await generateHdStyleSamples({
  root: ROOT,
  shotsDir: SHOTS,
  fs,
  createCanvas,
  loadImage,
});
report.shots.push(...styleShots);

// ===================== 7) 数值汇总与写报告 =====================
const readJson = (rel, fb) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return fb; } };
const charManifest = readJson('scripts/ai-art/manifest.json', {});
const envManifest = readJson('scripts/ai-art/env-manifest.json', {});
report.summary = {
  canvasBacking: report.canvas,
  spriteSheet: '1152×384 (16×4, 72×96/frame, 3× logical 24×32)',
  portraitHd: '512×512 per character × 9 + scene icons; dialogue drawn at 80×80 logical (240×240 @3×)',
  heroFullbody: '404×1024 transparent PNG, 32 colors; drawn ~70×178 logical in character tab',
  tileset: '384×192 (8×4, 48×48/tile = 16×16 logical ×3)',
  title: '1440×810 (480×270 ×3)',
  envBuildingSizes: Object.fromEntries(Object.entries(envManifest.buildings || {}).map(([k, v]) => [k, v.size])),
  palettes: {
    sprites: Object.fromEntries(Object.entries(charManifest.characters || {}).map(([k, v]) => [k, v.finalFiles?.paletteSize ?? null])),
    portraitHd: Object.fromEntries(Object.entries(charManifest.characters || {}).map(([k, v]) => [k, v.finalFiles?.portraitHdPaletteSize ?? null])),
    heroFullbody: charManifest.heroFullbody?.paletteSize ?? null,
    tileset: envManifest.tileset?.palette?.length ?? null,
  },
  oldVsNew: {
    spriteFrame: '24×32 → 72×96 (3×)',
    spriteSheet: '384×128 → 1152×384',
    tile: '16×16 → 48×48',
    tileset: '128×64 → 384×192',
    dialogueAvatar: '40×40 table cell → 512×512 HD PNG displayed 80×80 logical',
    canvas: '480×270 fixed → 1440×810 (3×) / 2880×1620 (6× cap) native physical pixels',
  },
};
report.consoleErrors = report.consoleErrors;
report.pageErrors = report.pageErrors;
fs.writeFileSync(path.join(VERIFY, 'hd-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  checks: report.checks.length,
  failedChecks: report.checks.filter((c) => !c.ok),
  recordings: report.shots.length,
  canvas: report.canvas,
  consoleErrors: report.consoleErrors,
  pageErrors: report.pageErrors,
}, null, 2));
if (report.checks.some((c) => !c.ok)) process.exitCode = 1;
