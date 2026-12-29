import { tapPanel } from './panelPoint.mjs';

export async function playTouch({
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
  nextShot,
}) {
  // ================= 移动端触屏（844×390 DPR2） =================
  await checkGrowth(page, check, shot);
  await page.close();
  await context.close();
  const touchCtx = await browser.newContext({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  touchCtx.on('requestfailed', (r) => networkErrors.push({ url: r.url(), error: r.failure() }));
  touchCtx.on('response', (r) => {
    if (r.status() >= 400) networkErrors.push({ url: r.url(), status: r.status() });
  });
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
        const out = {
          s1: g.touchKeys('skill1'),
          s2: g.touchKeys('skill2'),
          s3: g.touchKeys('skill3'),
          attack: g.touchKeys('attack'),
          jump: g.touchKeys('jump'),
          brush: g.touchKeys('brush'),
          potion: g.touchKeys('potion'),
        };
        g.mode = m;
        return out;
      })(),
      titleItems: g.titleView().items.map((i) => i.label),
      canvas: (() => {
        const c = document.getElementById('game-canvas-webgpu');
        return { bw: c.width, bh: c.height };
      })(),
    };
  });
  await tpage.screenshot({
    path: path.join(SHOTS, `v17-${String(nextShot()).padStart(2, '0')}-touch-title.png`),
  });
  check(
    'touch controls mounted: 8 controls including jump, one contextual primary, dedicated brush and potion',
    touchInfo.touchMode === true &&
      touchInfo.joystick === true &&
      touchInfo.buttons.length === 8 &&
      JSON.stringify(touchInfo.touchKeys.jump)===JSON.stringify(['r']) &&
      JSON.stringify(touchInfo.touchKeys.brush) === JSON.stringify(['f']) &&
      JSON.stringify(touchInfo.touchKeys.potion) === JSON.stringify(['h']) &&
      ['attack', 'jump', 'brush', 'skill1', 'skill2', 'skill3', 'potion', 'pause'].every((id) =>
        touchInfo.buttons.includes(id),
      ) &&
      JSON.stringify(touchInfo.touchKeys.s1) === JSON.stringify(['k']) &&
      JSON.stringify(touchInfo.touchKeys.s2) === JSON.stringify(['l']) &&
      JSON.stringify(touchInfo.touchKeys.s3) === JSON.stringify(['u']),
    touchInfo,
  );
  const checkHidden = async (mode) => {
    const hidden = await tpage.locator('#touch-controls').isHidden();
    check('touch controls leave ' + mode + ' unobstructed', hidden, { hidden });
  };
  const resize = async (width, height) => {
    await tpage.setViewportSize({ width, height });
    await tpage.waitForFunction(([w,h]) => ['#game-canvas-webgpu','#game-hud-overlay'].every(selector => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      return r && r.x === 0 && r.y === 0 && r.width === w && r.height === h;
    }), [width,height]);
  };
  const tclick = async (lx, ly) => {
    const tbox = await tpage.locator('#game-canvas-webgpu').boundingBox();
    await tapPanel(tpage, tbox, lx, ly);
  };
  await resize(568, 320);
  await checkHidden('title');
  await tclick(240, 148);
  await sleep(150);
  check('touch title gap does not activate either row', await tpage.locator('body[data-game-mode="title"]').count() === 1);
  await tclick(240, 169);
  await tpage.waitForSelector('body[data-game-mode="slots"]');
  check('touch second title row opens management', await tpage.evaluate(() => window.__pixelIsekai.game.slotMode === 'manage'));
  await checkHidden('slots');
  await tclick(358, 208);
  await tpage.waitForSelector('body[data-game-mode="title"]');
  await resize(844, 390);
  await tclick(240, 126);
  await sleep(400);
  check(
    'touch slots panel opened',
    (await tpage.evaluate(() => window.__pixelIsekai.game.mode)) === 'slots',
    await tpage.evaluate(() => window.__pixelIsekai.game.mode),
  );
  await tpage.screenshot({
    path: path.join(SHOTS, `v17-${String(nextShot()).padStart(2, '0')}-touch-slots.png`),
  });
  await tclick(348, 74);
  await sleep(700);
  check(
    'touch prologue starts',
    (await tpage.evaluate(() => window.__pixelIsekai.game.mode)) === 'prologue',
    await tpage.evaluate(() => window.__pixelIsekai.game.mode),
  );
  await sleep(2600);
  await resize(568, 320);
  await checkHidden('prologue');
  await tclick(427, 18);
  await sleep(450);
  const tRecap = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      mode: g.mode,
      phase: g.prologue?.phase,
      transSkipped: g.prologue?.transSkipped,
      visited: g.prologue?.visited,
    };
  });
  check(
    'touch skip → recap card (not abrupt cut)',
    tRecap.mode === 'prologue' && tRecap.phase === 'recap',
    tRecap,
  );
  await tpage.screenshot({
    path: path.join(SHOTS, `v17-${String(nextShot()).padStart(2, '0')}-touch-prologue-recap.png`),
  });
  await resize(844, 390);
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
      sheet: g.heroCell() === 0 ? 'civil' : 'hero',
      prologueMode: g.prologueMode,
      prologueSeen: g.prologueSeen,
      dataset: document.body.dataset.gameMode,
    };
  });
  check(
    'touch skip lands in Dawnstar: civil outfit, 0 coin, no sword/magic, skipped flag',
    tTown.mode === 'play' &&
      tTown.stage === 0 &&
      tTown.coin === 0 &&
      tTown.sword === false &&
      tTown.cloak === false &&
      tTown.fire === false &&
      tTown.sheet === 'civil' &&
      tTown.prologueMode === 'skipped' &&
      tTown.prologueSeen === true,
    tTown,
  );
  await sleep(400);
  await tpage.screenshot({
    path: path.join(SHOTS, `v17-${String(nextShot()).padStart(2, '0')}-touch-town.png`),
  });
  const measure = () => tpage.evaluate(() => {
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    return {
      attack: rect('.tbtn.a'),
      jump: rect('.tbtn.jump'),
      s1: rect('.tbtn.s1'),
      brush: rect('.tbtn.brush'),
      s3: rect('.tbtn.s3'),
      potion: rect('.tbtn.h'),
      s2: rect('.tbtn.s2'),
      pause: rect('.tbtn.pause'),
      joy: rect('#joystick'),
      canvas: rect('#game-canvas-webgpu'),
    };
  });
  // Map right-aligns with the viewport. Allow one CSS pixel for projection rounding.
  const besideMap=({pause,canvas})=>{
    const left=canvas.w-102*Math.min(canvas.w/480,canvas.h/270);
    return Math.abs(left-(pause.x+pause.w)-8)<=1;
  };
  const L = await measure();
  touchInfo.layout = L;
  report.touch = touchInfo;
  const overlap = (a, b) =>
    !!a && !!b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  check(
    'touch layout: big attack bottom-right + 3 skills and brush, potion left, menu beside minimap, no button overlap',
    !!L.attack &&
      L.attack.w >= 60 &&
      L.attack.x > 700 &&
      L.attack.y > 280 &&
      !!L.s1 &&
      !!L.brush &&
      !!L.s3 &&
      [L.s1, L.s2, L.brush, L.s3].every((b) => b && b.w >= 44) &&
      L.potion.x < 422 &&
      !!L.pause &&
      L.pause.x > 422 && besideMap(L) &&
      L.pause.y < 60 &&
      !!L.joy &&
      L.joy.x < 80 &&
      L.joy.y > 260 &&
      !overlap(L.attack, L.s1) &&
      !overlap(L.attack, L.brush) &&
      !overlap(L.attack, L.s3) &&
      !overlap(L.potion, L.brush) &&
      !overlap(L.potion, L.s3),
    L,
  );
  const checkBounds = (layout, w, h) => {
    check('full landscape world without stretching ' + w + '×' + h,
      layout.canvas.x === 0 && layout.canvas.y === 0 && layout.canvas.w === w && layout.canvas.h === h,
      layout.canvas);
    const controls = Object.values(layout).filter((rect) => rect !== layout.canvas);
    check('touch targets stay on screen and separated at ' + w + '×' + h,
      controls.every((r, i) => r && r.w >= 44 && r.h >= 44 && r.x >= 0 && r.y >= 0 &&
        r.x + r.w <= w && r.y + r.h <= h && controls.slice(i + 1).every(other => !overlap(r, other))),
      layout);
  };
  checkBounds(L, 844, 390);
  await resize(568, 320);
  const small = await measure();
  checkBounds(small, 568, 320);
  check('menu stays at top after resize',
    small.pause.y < 20 && small.pause.x > 284 && besideMap(small) && small.pause.y + small.pause.h < small.joy.y, small);
  await tpage.locator('.tbtn.pause').tap();
  await tpage.waitForSelector('body[data-game-mode="pause"]');
  await tclick(180,59);
  await tpage.waitForSelector('body[data-game-mode="panel"]');
  await checkHidden('bag');
  await tclick(410, 17);
  await tpage.waitForSelector('body[data-game-mode="play"]');
  await tpage.locator('.tbtn.pause').tap();
  await tpage.waitForSelector('body[data-game-mode="pause"]');
  await checkHidden('pause');
  await tclick(240, 127);
  await tpage.waitForSelector('body[data-game-mode="help"]');
  await tclick(240, 125);
  await tpage.waitForSelector('body[data-game-mode="pause"]');
  await tclick(240, 98);
  await tpage.waitForSelector('body[data-game-mode="play"]');
  await resize(844, 390);
  // The bridge is actionable before buying a sword. Check the same unarmed hero away from it.
  const primary = tpage.locator('.tbtn.a');
  const atBridge = await primary.boundingBox();
  check('touch bridge replaces attack even without a weapon',
    await primary.getAttribute('data-act') === 'interact' && await primary.locator('.cd').textContent() === '' &&
    await tpage.locator('[data-act="attack"]').count() === 0, atBridge);
  await tpage.evaluate(() => window.__pixelIsekai.game.debugWarp(160, 165));
  await tpage.waitForSelector('.tbtn.a[data-act="attack"]', { timeout: 4000 });
  const away = await primary.boundingBox();
  check('primary restores attack at the same position', JSON.stringify(away) === JSON.stringify(atBridge), away);
  await tpage.locator('.tbtn.jump').tap();
  await tpage.waitForSelector('.tbtn.jump.airborne',{timeout:2000});
  check('touch jump without a weapon preserves all three slots',
    await tpage.evaluate(()=>{const g=window.__pixelIsekai.game;return g.touchHudState().jump.airborne&&g.skillSlots.length===3}),null);
  await tpage.waitForSelector('.tbtn.jump.airborne',{state:'hidden',timeout:2500});
  // v1.6 触屏紧凑 HUD + 3 技能键实按：普攻/跳斩
  check('touch new game offers dodge before restoring legacy slots',await tpage.evaluate(()=>{
    const g=window.__pixelIsekai.game;
    if(g.skillSlots[2]!=='dodge'||g.touchHudState().skills[2].label!=='闪避')return false;
    g.progression.restore({...g.progression.read(),skillSlots:['fire','starlight','jump_slash']});
    return true;
  }),null);
  await tpage.waitForFunction(()=>document.querySelector('.tbtn.s3 .cd')?.textContent==='锁');
  const tHud = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const h = g.buildHud();
    const th = g.touchHudState();
    const icons = th.skills.map((s, i) => {
      const button = document.querySelector('.tbtn.s' + (i + 1));
      return s.icon === h.skillSlots[i].icon && String(s.icon) === button.querySelector('.ico').dataset.icon
        && s.locked && button.querySelector('.cd').textContent === '锁';
    });
    const attack = document.querySelector('.tbtn.a .cd').textContent;
    const potion = document.querySelector('.tbtn.h .cd').textContent;
    g.debugGiveWeapon('apprentice_sword');
    g.player.level = 2;
    g.player.maxMp = 60;
    g.player.mp = 0;
    g.items.potion = 12;
    g.monsters = [];
    g.debugSpawnMonster('goblin', 30, 0, 300);
    return {
      touch: h.touch, icons, attack, potion,
      slots: (h.skillSlots ?? []).map((x) => `${x.key}:${x.name}`),
      th: th.skills.map((x) => x.label),
    };
  });
  check(
    'touch compact HUD has 3 skill slots + touch state',
    tHud.touch === true &&
      tHud.slots.length === 3 &&
      tHud.slots[0] === 'K:火球术' &&
      tHud.slots[1] === 'L:星辉护体' &&
      tHud.slots[2] === 'U:跳斩' &&
      tHud.th.join(',') === '火球,护体,跳斩',
    tHud,
  );
  check('locked touch skills match HUD icons, sword locked and potion count visible',
    tHud.icons.every(Boolean) && tHud.attack === '锁' && tHud.potion === '0', tHud);
  await sleep(450);
  const status = await tpage.evaluate(() => {
    const result = ['.s3', '.a', '.h'].map(id => document.querySelector('.tbtn' + id + ' .cd').textContent);
    window.__pixelIsekai.game.player.mp = 60;
    return result;
  });
  check('unlocked skill needs MP, attack ready and potion count updated', status.join(',') === 'MP,,12', status);
  await tpage.locator('.tbtn.s3').tap();
  for (let i = 0; i < 20; i++) {
    if ((await tpage.evaluate(() => window.__pixelIsekai.game.player.skillCd.jump_slash)) > 0) break;
    await sleep(100);
  }
  await sleep(250);
  const tSkill = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      cd: g.player.skillCd.jump_slash,
      mp: g.player.mp,
      lock: g.debugLockName(),
      mode: g.mode,
      badge: document.querySelector('.tbtn.s3.cooling .cd')?.textContent,
      btnText: document.querySelector('.tbtn.s3 .tlabel')?.textContent,
    };
  });
  check(
    'touch skill 3 (跳斩) triggers skill + cooldown + lock',
    tSkill.cd > 0 && tSkill.mp < 58 && tSkill.lock === '哥布林' && tSkill.btnText === '跳斩' && Number(tSkill.badge) > 0,
    tSkill,
  );
  await tpage.screenshot({ path: path.join(SHOTS, 'v17-touch-play.png') });
  await tpage.evaluate(() => window.__pixelIsekai.game.debugTalk('roland'));
  await sleep(350);
  const tDlg = await tpage.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { mode: g.mode, dataset: document.body.dataset.gameMode, line: g.dialogue?.lines[0]?.text };
  });
  check(
    'touch dialogue shows and hides touch controls via data-game-mode',
    tDlg.mode === 'dialogue' && tDlg.dataset === 'dialogue' && !!tDlg.line,
    tDlg,
  );
  await tpage.screenshot({
    path: path.join(SHOTS, `v17-${String(nextShot()).padStart(2, '0')}-touch-dialogue.png`),
  });
  await checkForgeTouch(tpage, check, (name) =>
    tpage.screenshot({
      path: path.join(SHOTS, `v17-${String(nextShot()).padStart(2, '0')}-touch-${name}.png`),
    }),
  );
  check('touch context console/page errors empty', tErrors.length === 0 && tConsole.length === 0, {
    tErrors,
    tConsole,
  });
  await touchCtx.close();

  check(
    'desktop console, page and network clean',
    !networkErrors.length && !pageErrors.length && !consoleErrors.length,
    networkErrors,
  );
  report.failed = null;
}
