// 采样真实角色绘制路径，在隔离页面校验动作不会退化为单张姿势。
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  // These probes intercept CanvasRenderingContext2D.drawImage. The renderer
  // smoke test and shared frame-selection tests cover the WebGPU path.
  const url = new URL(process.argv[2] || 'http://localhost:5183/');
  await page.goto(url.href, {waitUntil:'domcontentloaded'});
  await page.waitForSelector('body[data-ready][data-renderer=webgpu]');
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
      g.casting.cancel(); if (t < .5) g.casting.begin({ t: 1-2*t, windup: 1 });
      p.castT = .52 * (1-t);
    });
    requireCells(4);
    p.castT = 0;
    result.jump = sample((t) => (g.actions.leap({ total: 1, t: 1 - t })));
    requireCells(4);
    g.actions.land();
    return result;
  });
  console.log(counts);
  assert.equal(counts.idle, 1);
  for (const [state, n] of Object.entries(counts)) if (state !== 'idle') assert(n >= 10, state);

  // NPC 朝上走：应采样骨骼烘焙图集背面行的多帧，驻足时用背面立绘（castBack）。
  const npcBack = await page.evaluate(async () => {
    const g = window.__pixelIsekai.game;
    const a = g.assets.actors;
    if (!a || !a.castBack || !a.walkBack) throw Error('背面角色图集缺失');
    const n = g.npcs.find((x) => x.wander);
    const cell = Array.from({ length: 14 }, (_, i) => i + 2).find(i => a.clips.owner(i) === n.id);
    if (cell === undefined) throw Error('缺少居民行走图集 ' + n.id);
    const back = a.clips.find(cell, 'walk').sample('up', 0, 0);
    const p = g.player;
    p.x += 160;
    for (const other of g.npcs) if (other !== n) g.residents.capture.stage(other, 0, 0);
    g.residents.capture.stage(n, 160 * 16 + 8, 164 * 16);
    g.residents.capture.direct(n, n.x, n.y - 120, true);
    g.debugCamera(n.x - 240, n.y - 210);
    const walk = new Set(), idle = new Set();
    // Explicitly sample the shared sprite selection on a detached surface.
    // The live WebGPU scene does not issue Canvas drawImage calls.
    const surface = document.createElement('canvas');
    surface.width = 480;
    surface.height = 270;
    const ctx = surface.getContext('2d');
    const sample = () => g.renderDepthEntities(ctx, n.x - 240, n.y - 210);
    const orig = ctx.drawImage;
    ctx.drawImage = function (...args) {
      if (args[0] === back.sheet && args.length === 9 && args[2] === back.sy) walk.add(args[1] + ',' + args[2]);
      if (args[0] === a.castBack && args.length === 9) idle.add(args[1] + ',' + args[2]);
      return orig.apply(this, args);
    };
    try {
      const aim = () => g.residents.capture.direct(n, n.x, n.y - 120);
      let movingUp = 0;
      for (let i = 0; i < 100 && walk.size < 4; i++) {
        await new Promise((r) => setTimeout(r, 60));
        sample();
        if (n.moving && n.dir === 'up') movingUp++;
        else if (n.dir !== 'up' || (!n.moving && i > 4)) aim();
      }
      // 停止指路，等它走到目标驻足，采样背面立绘。
      g.residents.capture.direct(n, n.x, n.y);
      for (let i = 0; i < 60 && idle.size < 1; i++) {
        await new Promise((r) => setTimeout(r, 60));
        sample();
      }
      return { id: n.id, movingUp, walk: [...walk], idle: [...idle] };
    } finally {
      ctx.drawImage = orig;
    }
  });
  console.log('npcBack', npcBack);
  assert(npcBack.movingUp >= 4 && npcBack.walk.length >= 4, 'NPC 背面行走帧不足');
  assert(npcBack.idle.length >= 1, 'NPC 朝上驻足未用背面立绘');

  // 对话头像：真实绘制路径（主画布 drawImage 参数）必须命中 512 头肩半身像，含此前缺图的老皮（portrait 20）。
  const dialogueHd = await page.evaluate(async () => {
    const g = window.__pixelIsekai.game;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const probe = async (id, hdId) => {
      g.debugPlay();
      g.debugNewGame(0, true);
      g.debugTalk(id);
      const hd = g.assets.portraitsHd[hdId];
      const cast = g.assets.actors?.cast;
      const orig = CanvasRenderingContext2D.prototype.drawImage;
      let avatarSrc = null, castAvatar = false, sawHd = false;
      CanvasRenderingContext2D.prototype.drawImage = function (...args) {
        if (args.length === 9) {
          const [img, , , , , dx, dy, dw, dh] = args;
          // 对话框头像框固定 (16,182) 80×80。
          if (dx === 16 && dy === 182 && dw === 80 && dh === 80) {
            avatarSrc = img;
            if (img === cast) castAvatar = true;
            if (img === hd) sawHd = true;
          }
        }
        return orig.apply(this, args);
      };
      try {
        for (let i = 0; i < 40 && !sawHd; i++) await sleep(30);
        return { id, hdId, portrait: g.dialogue?.lines?.[0]?.portrait, sawHd, castAvatar, avatarMatched: avatarSrc === hd, hdSize: hd ? [hd.naturalWidth, hd.naturalHeight] : null };
      } finally {
        CanvasRenderingContext2D.prototype.drawImage = orig;
      }
    };
    const a = await probe('mira', 'mira');
    const b = await probe('pip', 'pip');
    g.debugPlay();
    const ids = ['hero-civil','hero','mira','roland','geln','luna','rosa','aila','balo','lily','vera','ranger','tom','pip','nico','bain'];
    const portraitCount = ids.filter((id) => (g.assets.portraitsHd[id]?.naturalWidth ?? 0) === 512 && (g.assets.portraitsHd[id]?.naturalHeight ?? 0) === 512).length;
    return { a, b, portraitCount, scene12: !!g.assets.portraitsHd['scene-12'], scene13: !!g.assets.portraitsHd['scene-13'] };
  });
  console.log('dialogueHd', dialogueHd);
  assert.equal(dialogueHd.portraitCount, 16, '16 张 HD 半身像未全部加载');
  assert(dialogueHd.scene12 && dialogueHd.scene13, '场景头像 scene-12/13 丢失');
  assert(dialogueHd.a.portrait === 8 && dialogueHd.a.avatarMatched && dialogueHd.a.sawHd && !dialogueHd.a.castAvatar, '米拉对话未命中 HD 半身像');
  assert(dialogueHd.b.portrait === 20 && dialogueHd.b.avatarMatched && dialogueHd.b.sawHd && !dialogueHd.b.castAvatar, '老皮对话未命中 HD 半身像');

  // 行走条：连成一片的裙装/长袍/披风格不得横向劈开；真实步态条底部左右半幅不得出现 6px 级错位跳变。
  const walkSeams = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const a = g.assets.actors;
    const read = (src) => {
      const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d'); ctx.drawImage(src, 0, 0);
      return { w, h, d: ctx.getImageData(0, 0, w, h).data };
    };
    const classify = (img) => {
      const { w, d } = read(img);
      const out = [];
      for (let i = 2; i < 16; i++) {
        const ox = (i % 4) * 96, oy = ((i / 4) | 0) * 96;
        const solid = (x, y) => d[((oy + y) * w + ox + x) * 4 + 3] > 110;
        let bottom = -1;
        for (let y = 95; y >= 0 && bottom < 0; y--) for (let x = 0; x < 96; x++) if (solid(x, y)) { bottom = y; break; }
        let gapTop = -1;
        for (let y = bottom; y >= 60; y--) {
          let left = false, right = false, mid = false;
          for (let x = 0; x < 96; x++) if (solid(x, y)) { if (x < 46) left = true; else if (x > 50) right = true; else mid = true; }
          if (left && right && !mid) gapTop = y; else break;
        }
        const split = gapTop >= 0 && bottom - gapTop + 1 >= 5 ? gapTop : null;
        let seamSolid = 0;
        if (split !== null) for (let y = split; y <= bottom; y++) for (let x = 46; x <= 50; x++) if (solid(x, y)) seamSolid++;
        out.push({ i, split, seamSolid });
      }
      return out;
    };
    const analyze = (stripImg, cls) => {
      const s = read(stripImg);
      const out = [];
      for (let i = 2; i < 16; i++) {
        const info = cls.find((c) => c.i === i);
        const frames = [];
        for (let k = 0; k < 8; k++) {
          const ox = k * 96, oy = i * 96;
          let lb = -1, rb = -1, hash = 0;
          for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
            const idx = ((oy + y) * s.w + ox + x) * 4;
            hash = (Math.imul(hash, 31) + s.d[idx] + s.d[idx + 1] * 3 + s.d[idx + 2] * 7 + s.d[idx + 3] * 11) >>> 0;
          }
          // 量底部带里左/右半幅各自的最低实心行；分片抬脚会让两边差 6px。
          for (let y = 95; y >= 60 && (lb < 0 || rb < 0); y--) for (let x = 0; x < 96; x++) {
            if (s.d[((oy + y) * s.w + ox + x) * 4 + 3] <= 110) continue;
            if (x < 48) { if (lb < 0) lb = y; } else if (rb < 0) rb = y;
          }
          frames.push({ lb, rb, diff: Math.abs(lb - rb), hash });
        }
        out.push({ i, split: info.split, seamSolid: info.seamSolid, uniq: new Set(frames.map((f) => f.hash)).size, maxDiff: Math.max(...frames.map((f) => f.diff)) });
      }
      return out;
    };
    const frontClass = classify(a.cast), backClass = classify(a.castBack);
    const front = analyze(a.walk, frontClass), back = analyze(a.walkBack, backClass);
    const nonSep = front.filter((c) => c.split === null).map((c) => c.i);
    const seamJump = Math.max(...front.filter((c) => c.split === null).map((c) => c.maxDiff), ...back.filter((c) => c.split === null).map((c) => c.maxDiff));
    const seamSolid = Math.max(0, ...front.filter((c) => c.split !== null).map((c) => c.seamSolid), ...back.filter((c) => c.split !== null).map((c) => c.seamSolid));
    return { nonSep, front, back, seamJump, seamSolid };
  });
  console.log('walkSeams', { nonSep: walkSeams.nonSep, seamJump: walkSeams.seamJump, seamSolid: walkSeams.seamSolid, front: walkSeams.front.map((c) => `${c.i}:${c.split ?? '-'}:u${c.uniq}:d${c.maxDiff}`), back: walkSeams.back.map((c) => `${c.i}:${c.split ?? '-'}:u${c.uniq}:d${c.maxDiff}`) });
  assert.deepEqual(walkSeams.nonSep, [2, 5, 6, 7, 10], '裙装/长袍/披风格分类变化');
  assert(walkSeams.seamJump <= 2, '非分片格出现 6px 级接缝跳变：' + walkSeams.seamJump);
  assert.equal(walkSeams.seamSolid, 0, '可分片格的分割列穿过了实心衣料');
  for (const side of [walkSeams.front, walkSeams.back]) {
    assert(side.every((c) => c.uniq >= 3), '行走条帧重复过多');
    assert(side.filter((c) => c.split !== null).every((c) => c.uniq >= 4), '可分片格步态帧不足');
  }

  // 影子：角色只保留 playFrames 自带的脚下椭圆（1 层），不再叠加 drawShadow 的日照投影。
  const shadow = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugNewGame(0, true);
    const p = g.player;
    const saved = { x: p.x, y: p.y };
    const npcPos = g.npcs.map((n) => [n, n.x, n.y]);
    const monPos = g.monsters.map((m) => [m, m.x, m.y]);
    p.x = 200 * 16 + 8; p.y = 120 * 16 + 8;
    for (const n of g.npcs) g.residents.capture.stage(n, 10, 10);
    const move = (m, x, y) => g.entities.monsterActions(m).finishHit({ dx: x - m.x, dy: y - m.y }, null, {
      moveWithCollision(point, dx, dy) { point.x += dx; point.y += dy; },
    });
    for (const m of g.monsters) move(m, 10, 10);
    const camX = p.x - 200, camY = p.y - 150;
    const canvas = document.createElement('canvas'); canvas.width = 480; canvas.height = 270;
    const ctx = canvas.getContext('2d');
    const footX = p.x - camX, footY = p.y - camY;
    let shadowRects = 0, ellipseFills = 0;
    const origFillRect = CanvasRenderingContext2D.prototype.fillRect;
    const origFill = CanvasRenderingContext2D.prototype.fill;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      if (this === ctx) {
        const st = String(this.fillStyle).replace(/\s+/g, '');
        if ((st.includes('18,21,48') || st.includes('8,12,31')) && Math.abs(x - footX) < 40 && Math.abs(y - footY) < 24) shadowRects++;
      }
      return origFillRect.call(this, x, y, w, h);
    };
    CanvasRenderingContext2D.prototype.fill = function (...args) {
      if (this === ctx) {
        const st = String(this.fillStyle).replace(/\s+/g, '');
        if (st.includes('100b2699') || st.includes('16,11,38')) ellipseFills++;
      }
      return origFill.apply(this, args);
    };
    try {
      g.renderDepthEntities(ctx, camX, camY);
    } finally {
      CanvasRenderingContext2D.prototype.fillRect = origFillRect;
      CanvasRenderingContext2D.prototype.fill = origFill;
      p.x = saved.x; p.y = saved.y;
      for (const [n, x, y] of npcPos) g.residents.capture.stage(n, x, y);
      for (const [m, x, y] of monPos) move(m, x, y);
    }
    return { shadowRects, ellipseFills, foot: [footX, footY] };
  });
  console.log('shadow', shadow);
  assert.equal(shadow.shadowRects, 0, '角色仍叠加了 drawShadow 第二层影子');
  assert.equal(shadow.ellipseFills, 1, '角色脚下椭圆影子数量应为 1');

  // 蓝斗篷换色：只改衣料色域，不改高光/青色光效（dawn-skill 的亮青像素必须原样保留）。
  const royal = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugNewGame(0, true);
    const a = g.assets.actors;
    const read = (src) => {
      const c = document.createElement('canvas'); c.width = 384; c.height = 384;
      const x = c.getContext('2d'); x.drawImage(src, 0, 0);
      return x.getImageData(0, 0, 384, 384).data;
    };
    const diff = (src, dst) => {
      const A = read(src), B = read(dst);
      let changed = 0, nonCloak = 0, brightCandidates = 0, brightChanged = 0;
      for (let i = 0; i < A.length; i += 4) {
        if (A[i + 3] <= 128) continue;
        const r = A[i], gg = A[i + 1], b = A[i + 2];
        const old = gg > r + 10 && b > gg && gg > 40;
        const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
        const v = mx / 255, s = mx ? (mx - mn) / mx : 0;
        let h = mx === gg ? 60 * ((b - r) / (mx - mn)) + 120 : mx === b ? 60 * ((r - gg) / (mx - mn)) + 240 : 60 * ((gg - b) / (mx - mn)) + 360;
        h = (h + 360) % 360;
        const cloak = old && h >= 183 && h <= 216 && s >= 0.33 && v <= 0.6;
        const changedPx = Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 0;
        if (changedPx) { changed++; if (!cloak) nonCloak++; }
        if (old && v > 0.6) { brightCandidates++; if (changedPx) brightChanged++; }
      }
      return { changed, nonCloak, brightCandidates, brightChanged };
    };
    return { hero: diff(a.hero, a.royal), skill: diff(a.skill, a.royalSkill) };
  });
  console.log('royalRecolor', royal);
  assert(royal.hero.changed > 1000 && royal.skill.changed > 1000, '蓝斗篷换色未生效');
  assert.equal(royal.hero.nonCloak, 0, '蓝斗篷换色改到了非衣料像素');
  assert.equal(royal.skill.nonCloak, 0, '技能表换色改到了非衣料像素');
  assert.equal(royal.skill.brightChanged, 0, '青色光效/高光被染蓝');
  assert(royal.skill.brightCandidates > 0, '未找到青色高光像素样本');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
