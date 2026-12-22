// AI 美术实机验收截图脚本（只读游戏状态 + 少量 debugWarp/debugTalk 用于定位，不改玩法逻辑）
// 用法：node scripts/ai-art/verify-shots.mjs [http://localhost:5184]
// 输出：.shots/ai-art-*.png 与 .verify/ai-art/verify-shots.json
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire('/Users/mizy/projects/claude-agent-hub/package.json');
const { chromium } = require('playwright-core');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = path.join(ROOT, '.shots');
const VERIFY = path.join(ROOT, '.verify/ai-art');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(VERIFY, { recursive: true });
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
const aiAssetRequests = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('response', (r) => { if (/\/assets\/ai\//.test(r.url())) aiAssetRequests.push(`${r.status()} ${new URL(r.url()).pathname}`); });

const shots = [];
const snap = async (name) => {
  const file = `.shots/${name}.png`;
  await page.screenshot({ path: path.join(ROOT, file) });
  shots.push(file);
  return file;
};
const clearDialogue = async () => {
  await page.evaluate(() => window.__pixelIsekai.game.debugPlay());
  await sleep(60);
};
const talk = async (id, file, opts = {}) => {
  await page.evaluate(([hp]) => window.__pixelIsekai.game.debugSetPlayerHp(hp, 30), [opts.hp ?? 110]);
  await page.evaluate(([hour]) => { const g = window.__pixelIsekai.game; if (hour !== null) g.debugClock(hour); }, [opts.hour ?? 10]);
  await page.evaluate(() => window.__pixelIsekai.game.debugPlay());
  const pos = await page.evaluate((id) => {
    const g = window.__pixelIsekai.game;
    const n = g.npcs.find((n) => n.id === id);
    return n ? { x: n.x / 16, y: n.y / 16 } : null;
  }, id);
  if (!pos) throw new Error(`npc not found: ${id}`);
  await page.evaluate(([x, y]) => window.__pixelIsekai.game.debugWarp(x - 1.5, y + 0.8), [pos.x, pos.y]);
  await sleep(140);
  if (opts.mapShot) await snap(opts.mapShot);
  await page.evaluate((id) => window.__pixelIsekai.game.debugTalk(id), id);
  await sleep(opts.wait ?? 520);
  await snap(file);
  await clearDialogue();
};

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__pixelIsekai?.game, null, { timeout: 20000 });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__pixelIsekai?.game, null, { timeout: 20000 });
await sleep(900);
await snap('ai-art-title');

// 跳过序章，进入晨星镇，真实走两步让主角播放行走帧
await page.evaluate(() => window.__pixelIsekai.game.debugNewGame(0, true));
await sleep(450);
await page.keyboard.down('d');
await sleep(380);
await page.keyboard.up('d');
await sleep(70);
await snap('ai-art-hero-opening');

// 米拉（夜晚，默认 20:00）
await talk('mira', 'ai-art-dialogue-mira-night', { hour: null });

// 白天：各 AI 角色对话 / 商店 / 地图小人
await page.evaluate(() => window.__pixelIsekai.game.debugClock(10));
await sleep(200);
await snap('ai-art-town-day');
await talk('mira', 'ai-art-dialogue-mira', { hour: 10 });
await talk('luna', 'ai-art-dialogue-luna', { hour: 10 });
await talk('aila', 'ai-art-dialogue-aila', { hour: 10 });
await talk('rosa', 'ai-art-dialogue-rosa', { hour: 10 });
await talk('roland', 'ai-art-dialogue-roland', { hour: 10 });
await talk('geln', 'ai-art-dialogue-geln', { hour: 10 });
// 巴洛 / 莉莉：游戏内交互打开行商面板（不是对话框），同时抓地图小人
await talk('balo', 'ai-art-shop-balo', { hour: 10, mapShot: 'ai-art-map-balo' });
await talk('lily', 'ai-art-shop-lily', { hour: 10, mapShot: 'ai-art-map-lily' });

// 战斗：靠近史莱姆，真实 J 挥剑 / K 火球
await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  g.debugClock(10);
  g.debugPlay();
  g.debugWarp(198.5, 156);
  g.player.hp = g.player.maxHp;
  g.player.mp = g.player.maxMp;
  g.player.attackT = 0;
  g.player.castT = 0;
});
await sleep(320);
await page.keyboard.press('j');
await sleep(85);
await snap('ai-art-battle-attack');
await sleep(620);
await page.evaluate(() => { const g = window.__pixelIsekai.game; g.player.mp = g.player.maxMp; g.player.castT = 0; g.player.hp = g.player.maxHp; });
await page.keyboard.press('k');
await sleep(110);
await snap('ai-art-battle-cast');

const loaded = await page.evaluate(() => {
  const a = window.__pixelIsekai.assets;
  return {
    sprites: Object.fromEntries(Object.entries(a.sprites).map(([k, img]) => [k, { w: img.naturalWidth, h: img.naturalHeight }])),
    portraits: { w: a.portraits.naturalWidth, h: a.portraits.naturalHeight },
  };
});
const report = {
  base: BASE,
  generatedAt: new Date().toISOString(),
  shots,
  aiAssetRequests: [...new Set(aiAssetRequests)].sort(),
  loaded,
  consoleErrors,
  pageErrors,
};
fs.writeFileSync(path.join(VERIFY, 'verify-shots.json'), JSON.stringify(report, null, 2) + '\n');
await browser.close();
if (consoleErrors.length || pageErrors.length) {
  console.error('errors:', consoleErrors, pageErrors);
  process.exitCode = 1;
} else {
  console.log(`ok: ${shots.length} screenshots, ${report.aiAssetRequests.length} AI asset requests, no console/page errors`);
}
