// AI 环境美术实机验收截图脚本（只读游戏状态 + debugWarp/debugClock/debugCamera 定位，不改玩法逻辑）
// 用法：node scripts/ai-art/verify-env-shots.mjs [http://localhost:5184]
// 输出：.shots/ai-env-*.png、.shots/ai-env-world-overview.png 与 .verify/ai-env/verify-shots.json
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const CAH_ROOT = process.env.CAH_REPO_ROOT || '/Users/mizy/projects/claude-agent-hub';
const require = createRequire(path.join(CAH_ROOT, 'package.json'));
const { chromium } = require('playwright-core');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = path.join(ROOT, '.shots');
const VERIFY = path.join(ROOT, '.verify/ai-env');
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
const aiRequests = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => pageErrors.push(String(e)));
page.on('response', (r) => {
  if (/\/assets\/ai\/env\//.test(r.url())) aiRequests.push(`${r.status()} ${new URL(r.url()).pathname}`);
});

const shots = [];
const snap = async (name) => {
  const file = `.shots/${name}.png`;
  await page.screenshot({ path: path.join(ROOT, file) });
  shots.push(file);
  return file;
};

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__pixelIsekai?.game, null, { timeout: 20000 });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__pixelIsekai?.game, null, { timeout: 20000 });
await sleep(700);
await snap('ai-env-title');

const loaded = await page.evaluate(() => {
  const a = window.__pixelIsekai.assets;
  const env = a.env;
  const fileOf = (s) => (s?.img ? new URL(s.img.src).pathname : null);
  return {
    tileset: { src: new URL(a.tileset.src).pathname, size: [a.tileset.naturalWidth, a.tileset.naturalHeight] },
    envPresent: !!env,
    title: env?.title ? { src: new URL(env.title.src).pathname, size: [env.title.naturalWidth, env.title.naturalHeight] } : null,
    buildings: Object.fromEntries(Object.entries(env?.buildings ?? {}).map(([k, s]) => [k, { file: fileOf(s), size: [s.img.naturalWidth, s.img.naturalHeight], ox: s.ox, oy: s.oy }])),
    houses: (env?.houses ?? []).map((s) => ({ file: fileOf(s), size: [s.img.naturalWidth, s.img.naturalHeight], ox: s.ox, oy: s.oy })),
    stalls: (env?.stalls ?? []).map((s) => ({ file: fileOf(s), size: [s.img.naturalWidth, s.img.naturalHeight] })),
    props: Object.fromEntries(Object.entries(env?.props ?? {}).map(([k, arr]) => [k, arr.map((s) => ({ file: fileOf(s), size: [s.img.naturalWidth, s.img.naturalHeight], ox: s.ox, oy: s.oy }))])),
    lamp: env?.lamp ? { file: fileOf(env.lamp), ox: env.lamp.ox, oy: env.lamp.oy } : null,
    portal: env?.portal ? { file: fileOf(env.portal), ox: env.portal.ox, oy: env.portal.oy } : null,
  };
});

// 世界全图拼装预览（直接取运行中预渲染的 1536×1536 staticCanvas）
const overviewUrl = await page.evaluate(() => window.__pixelIsekai.game.world.staticCanvas.toDataURL('image/png'));
const overviewBuf = Buffer.from(overviewUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
fs.writeFileSync(path.join(SHOTS, 'ai-env-world-overview.png'), overviewBuf);
shots.push('.shots/ai-env-world-overview.png');
{
  const img = await loadImage(path.join(SHOTS, 'ai-env-world-overview.png'));
  const half = createCanvas(768, 768);
  const hx = half.getContext('2d');
  hx.imageSmoothingEnabled = true;
  hx.drawImage(img, 0, 0, 768, 768);
  fs.writeFileSync(path.join(SHOTS, 'ai-env-world-overview-768.png'), half.toBuffer('image/png'));
}

// 跳过序章进入晨星镇
await page.evaluate(() => window.__pixelIsekai.game.debugNewGame(0, true));
await sleep(500);

const setScene = async (opts) => {
  await page.evaluate((o) => {
    const g = window.__pixelIsekai.game;
    g.debugPlay();
    g.debugClock(o.hour);
    g.player.hp = g.player.maxHp;
    g.player.mp = g.player.maxMp;
    g.player.attackT = 0;
    g.player.castT = 0;
    g.debugCameraClear();
    g.debugWarp(o.warp[0], o.warp[1]);
    if (o.cam) g.debugCamera(o.cam[0], o.cam[1]);
  }, opts);
  await sleep(560);
};

// 广场白天 / 夜晚（真实玩家出生点附近）
await setScene({ hour: 11, warp: [38, 44.7] });
await snap('ai-env-town-day');
await setScene({ hour: 20.2, warp: [38, 44.7] });
await snap('ai-env-town-night');

// 地标：公会 / 铁匠铺 / 酒馆 / 魔法塔 / 遗迹 / 传送门 / 地牢 / 世界边缘 / 池塘木桥 / 药草园
await setScene({ hour: 11, warp: [24, 37.2], cam: [144, 356] });
await snap('ai-env-guild');
await setScene({ hour: 11, warp: [51.4, 35.6], cam: [600, 356] });
await snap('ai-env-smithy');
await setScene({ hour: 20.2, warp: [52, 61.2], cam: [600, 750] });
await snap('ai-env-tavern-night');
await setScene({ hour: 20.2, warp: [26.8, 58.3], cam: [192, 688] });
await snap('ai-env-tower-night');
await setScene({ hour: 20.2, warp: [14, 16.5], cam: [0, 84] });
await snap('ai-env-ruins');
await setScene({ hour: 20.2, warp: [63, 32.2], cam: [776, 330] });
await snap('ai-env-portal');
await setScene({ hour: 20.2, warp: [84, 40.6], cam: [1112, 436] });
await snap('ai-env-dungeon');
await setScene({ hour: 20.2, warp: [6.5, 44.5], cam: [0, 585] });
await snap('ai-env-edge');
await setScene({ hour: 11, warp: [38, 79.5], cam: [430, 1180] });
await snap('ai-env-pond-bridge');
await setScene({ hour: 11, warp: [19, 70.5], cam: [48, 978] });
await snap('ai-env-herb-garden');

// 碰撞 / 交互点保鲜抽查（只读取）
const worldCheck = await page.evaluate(() => {
  const g = window.__pixelIsekai.game;
  const w = g.world;
  g.debugCameraClear();
  const at = (tx, ty) => w.circleBlocked(tx * 16 + 8, ty * 16 + 8, 6);
  return {
    buildings: w.buildings.length,
    houses: w.buildings.filter((b) => b.kind === 'house').length,
    stalls: w.stalls.length,
    props: w.props.length,
    interactables: w.objectInteractables.length,
    groundLength: w.ground.length,
    spawnWalkable: !w.circleBlocked(w.playerSpawn.x, w.playerSpawn.y, 6),
    guildFrontWalkable: !at(24, 37.4),
    tavernFrontWalkable: !at(52, 61.2),
    pondBlocked: at(60, 71),
    riverBlocked: at(45, 81),
    bridgeWalkable: !at(38, 80),
    guildFootprintBlocked: at(24, 30),
    towerFootprintBlocked: at(27, 54),
    dungeonFootprintBlocked: at(84, 36),
  };
});

const report = {
  base: BASE,
  generatedAt: new Date().toISOString(),
  shots,
  aiAssetRequests: [...new Set(aiRequests)].sort(),
  loaded,
  worldCheck,
  consoleErrors,
  pageErrors,
};
fs.writeFileSync(path.join(VERIFY, 'verify-shots.json'), JSON.stringify(report, null, 2) + '\n');
await browser.close();

const reqFail = report.aiAssetRequests.filter((r) => !/^(200|304) /.test(r));
const missingBuildings = ['guild', 'smithy', 'tavern', 'tower', 'dungeon'].filter((k) => !loaded.buildings[k]);
const issues = [];
if (!loaded.envPresent) issues.push('env manifest not loaded');
if (loaded.tileset.size[0] !== 128 || loaded.tileset.size[1] !== 64) issues.push('unexpected tileset size');
if (loaded.title?.size[0] !== 480 || loaded.title?.size[1] !== 270) issues.push('title missing/not 480x270');
if (missingBuildings.length) issues.push(`missing AI buildings: ${missingBuildings.join(',')}`);
if (reqFail.length) issues.push(`AI env requests failed: ${reqFail.join(', ')}`);
if (!worldCheck.spawnWalkable || !worldCheck.bridgeWalkable || !worldCheck.guildFootprintBlocked || !worldCheck.towerFootprintBlocked || !worldCheck.dungeonFootprintBlocked || worldCheck.buildings !== 11 || worldCheck.houses !== 6 || worldCheck.stalls !== 4 || worldCheck.groundLength !== 9216) issues.push('world collision/layout check regression');
if (consoleErrors.length || pageErrors.length) issues.push(`console/page errors: ${consoleErrors.length}/${pageErrors.length}`);
if (issues.length) {
  console.error('FAIL:', issues.join('; '));
  process.exitCode = 1;
} else {
  console.log(`ok: ${shots.length} shots, ${report.aiAssetRequests.length} AI env requests (all 200/304), overview 1536x1536, collision checks ok, no console/page errors`);
}
