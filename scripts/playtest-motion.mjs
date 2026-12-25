// 采样真实角色绘制路径，在隔离页面校验动作不会退化为单张姿势。
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(process.argv[2] || 'http://localhost:5183/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('body[data-ready]');
  const counts = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugNewGame(0, true);
    g.debugGiveWeapon('apprentice_sword');
    const p = g.player;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 200;
    const c = canvas.getContext('2d');
    c.scale(3, 3);
    const sample = (pose) => {
      const frames = new Set();
      for (let i = 0; i < 24; i++) {
        pose(i / 24);
        c.clearRect(0, 0, 200, 200);
        g.drawHeroSprite(c, p.x - 33, p.y - 45);
        frames.add(canvas.toDataURL());
      }
      return frames.size;
    };
    const result = {};
    const sheets = g.assets.actors;
    if (!sheets || !g.assets.decor) throw Error('角色或城镇图集缺失');
    // 检查实际采样的帧，避免靠平移同一张图通过测试。
    const frames = new Set();
    const draw = c.drawImage.bind(c);
    c.drawImage = (image, x, y, ...args) => {
      frames.add(x + ',' + y);
      draw(image, x, y, ...args);
    };
    function requireCells(count) {
      if (frames.size < count) throw Error('精灵帧不足 ' + [...frames].join('/'));
      frames.clear();
    }
    for (const dir of ['left', 'right', 'up', 'down']) {
      p.dir = dir;
      p.moving = true;
      result[dir] = sample((t) => (p.animT = t));
      requireCells(4);
    }
    p.moving = false;
    result.idle = sample(() => {});
    frames.clear();
    for (let stage = 0; stage < 3; stage++) {
      p.comboNext = stage;
      g.startSwing();
      result['combo' + stage] = sample((t) => {
        p.attackElapsed = p.attackDur * t;
        p.attackT = p.attackDur - p.attackElapsed;
      });
      requireCells(4);
    }
    p.attackT = 0;
    result.cast = sample((t) => {
      g.pendingSkill = t < .5 ? { t: 1-2*t, windup: 1 } : null;
      p.castT = .52 * (1-t);
    });
    requireCells(4);
    p.castT = 0;
    result.jump = sample((t) => (g.jump = { total: 1, t: 1 - t }));
    requireCells(4);
    g.jump = null;
    return result;
  });
  console.log(counts);
  assert.equal(counts.idle, 1);
  for (const [state, n] of Object.entries(counts)) if (state !== 'idle') assert(n >= 10, state);

  // NPC 朝上走：应采样背面步态条（walkBack）的多帧，驻足时用背面立绘（castBack）。
  const npcBack = await page.evaluate(async () => {
    const g = window.__pixelIsekai.game;
    const a = g.assets.actors;
    if (!a || !a.castBack || !a.walkBack) throw Error('背面角色图集缺失');
    const n = g.npcs.find((x) => x.wander);
    const p = g.player;
    p.x += 160;
    for (const other of g.npcs) if (other !== n) { other.x = 0; other.y = 0; }
    n.x = 160 * 16 + 8; n.y = 164 * 16;
    n.animT = 0; n.waitT = 0; n.wander = true;
    g.debugCamera(n.x - 240, n.y - 210);
    const walk = new Set(), idle = new Set();
    const orig = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args) {
      if (args[0] === a.walkBack && args.length === 9) walk.add(args[1] + ',' + args[2]);
      if (args[0] === a.castBack && args.length === 9) idle.add(args[1] + ',' + args[2]);
      return orig.apply(this, args);
    };
    try {
      const aim = () => { n.waitT = 0; n.targetX = n.x; n.targetY = n.y - 120; };
      let movingUp = 0;
      for (let i = 0; i < 100 && walk.size < 4; i++) {
        await new Promise((r) => setTimeout(r, 60));
        if (n.moving && n.dir === 'up') movingUp++;
        else if (n.dir !== 'up' || (!n.moving && i > 4)) aim();
      }
      // 停止指路，等它走到目标驻足，采样背面立绘。
      n.targetX = n.x; n.targetY = n.y;
      for (let i = 0; i < 60 && idle.size < 1; i++) await new Promise((r) => setTimeout(r, 60));
      return { id: n.id, movingUp, walk: [...walk], idle: [...idle] };
    } finally {
      CanvasRenderingContext2D.prototype.drawImage = orig;
    }
  });
  console.log('npcBack', npcBack);
  assert(npcBack.movingUp >= 4 && npcBack.walk.length >= 4, 'NPC 背面行走帧不足');
  assert(npcBack.idle.length >= 1, 'NPC 朝上驻足未用背面立绘');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
