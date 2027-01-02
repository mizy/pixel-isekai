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
    result.jump = sample((t) => {
      // leap rejects a second takeoff while the previous sample is airborne.
      g.actions.land();
      g.actions.leap({ total: 1, t: 1 - t, attack: false });
    });
    requireCells(4);
    g.actions.land();
    return result;
  });
  console.log(counts);
  assert.equal(counts.idle, 1);
  for (const [state, n] of Object.entries(counts)) if (state !== 'idle') assert(n >= 10, state);

  // NPC 朝上走：移动与驻足都应使用背面部件。
  const npcBack = await page.evaluate(async () => {
    const g = window.__pixelIsekai.game;
    const a = g.assets.actors;
    if (!a?.skins?.[2]?.back) throw Error('背面分件缺失');
    const n = g.npcs.find((x) => x.wander);
    const recipe=a.assembly.cast[n.id];
    if(!recipe)throw Error('缺少居民搭配 '+n.id);
    const rear=a.assembly.items.up.hair[recipe.slots.hair].head;
    const uv=rear.uv;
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
      if(n.dir==='up' && args.length===9 && args[0]===rear.source && args[1]===uv[0] && args[2]===uv[1]){
        const m=this.getTransform();
        (n.moving?walk:idle).add([m.a,m.b,m.c,m.d,m.f].map(x=>x.toFixed(3)).join(','));
      }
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

  // 对话头像使用正式角色图层。512 头像仍保留为回退资源。
  const dialogueHd = await page.evaluate(async () => {
    const g = window.__pixelIsekai.game;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const probe = async (id) => {
      g.debugPlay();
      g.debugNewGame(0, true);
      g.debugTalk(id);
      const { production, assembly } = g.assets.actors;
      const atlas = id === 'mira' ? production : assembly.bases.male.source;
      const proto = CanvasRenderingContext2D.prototype;
      const { rect, drawImage, restore } = proto;
      let target, depth=0, matched=false;
      const save=proto.save;
      proto.rect = function (x,y,w,h) {
        if(x===16 && y===182 && w===80 && h===80) {target=this;depth=1;}
        return rect.apply(this,arguments);
      };
      proto.save = function () {
        if(this===target) depth++;
        return save.call(this);
      };
      proto.restore = function () {
        if(this===target && --depth===0) target=undefined;
        return restore.call(this);
      };
      proto.drawImage = function (img,...args) {
        if(this===target && img===atlas) matched=true;
        return drawImage.call(this,img,...args);
      };
      try {
        for (let i = 0; i < 40 && !matched; i++) await sleep(30);
        return { id, portrait: g.dialogue?.lines?.[0]?.portrait, matched };
      } finally {
        Object.assign(proto,{rect,save,restore,drawImage});
      }
    };
    const a = await probe('mira');
    const b = await probe('pip');
    g.debugPlay();
    const ids = ['hero-civil','hero','mira','roland','geln','luna','rosa','aila','balo','lily','vera','ranger','tom','pip','nico','bain'];
    const portraitCount = ids.filter((id) => (g.assets.portraitsHd[id]?.naturalWidth ?? 0) === 512 && (g.assets.portraitsHd[id]?.naturalHeight ?? 0) === 512).length;
    return { a, b, portraitCount, scene12: !!g.assets.portraitsHd['scene-12'], scene13: !!g.assets.portraitsHd['scene-13'] };
  });
  console.log('dialogueHd', dialogueHd);
  assert.equal(dialogueHd.portraitCount, 16, '16 张 HD 半身像未全部加载');
  assert(dialogueHd.scene12 && dialogueHd.scene13, '场景头像 scene-12/13 丢失');
  assert(dialogueHd.a.portrait === 8 && dialogueHd.a.matched, '米拉对话未使用正式图层');
  assert(dialogueHd.b.portrait === 20 && dialogueHd.b.matched, '老皮对话未使用正式图层');

  // Sample the actual assembled layers. No baked walking strips or vertical split.
  const walkSeams=await page.evaluate(()=>{
    const {game:g,drawPose}=window.__pixelIsekai;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=192;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    return g.assets.actors.skins.slice(2).flatMap((skin,index)=>['down','up'].map(dir=>{
      const poses=new Set();
      let maxDrift=0;
      for(let i=0;i<8;i++){
        ctx.clearRect(0,0,192,192);
        const joints=drawPose(ctx,index+2,{dir,phase:0,stride:i/8,moving:true,time:i/8});
        const pixels=ctx.getImageData(0,0,192,192).data;
        let hash=17;
        for(let n=3;n<pixels.length;n+=4)if(pixels[n]>32)hash=Math.imul(hash^n^pixels[n-1],16777619);
        poses.add(hash);
        for(const j of [joints.nearHip,joints.farHip,joints.head])if(!Number.isFinite(j.x+j.y))throw Error('Invalid joint');
        maxDrift=Math.max(maxDrift,Math.abs(joints.nearHip.y-joints.farHip.y)/3.22);
      }
      return {cell:index+2,dir,frames:poses.size,maxDrift};
    }));
  });
  assert.equal(walkSeams.length,46);
  for(const r of walkSeams){
    assert(r.frames>=4,'居民动作帧不足 '+r.cell);
    assert(r.maxDrift<=2,'居民左右髋关节错位 '+r.cell);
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
      // District props cast their own shadows. Sample the same camera without the player.
      p.x += 600;
      g.renderDepthEntities(ctx, camX, camY);
      const sceneryRects = shadowRects;
      p.x -= 600;
      shadowRects = 0;
      ellipseFills = 0;
      ctx.clearRect(0,0,480,270);
      g.renderDepthEntities(ctx, camX, camY);
      shadowRects -= sceneryRects;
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
