export async function playArrival({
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
}) {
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
  check(
    'title menu (no save): 新游戏 / 存档管理',
    JSON.stringify(s.title.items.map((i) => i.label)) === JSON.stringify(['新游戏', '存档管理']),
    s.title.items,
  );
  check(
    'modern key art loaded 1920x1080 + crops',
    !!s.modern &&
      s.modern.keyart &&
      s.modern.keyart[0] === 1920 &&
      s.modern.keyart[1] === 1080 &&
      s.modern.phone &&
      s.modern.canvas &&
      s.modern.window,
    s.modern,
  );
  check(
    'hero-civil sprite + HD portrait loaded',
    s.heroCivilLoaded && s.heroSheet === 'civil' && s.heroPortrait === 16,
    { heroCivilLoaded: s.heroCivilLoaded, heroSheet: s.heroSheet, portrait: s.heroPortrait },
  );
  const residents=await page.evaluate(()=>{
    const {game,assets}=window.__pixelIsekai;
    const actors=assets.actors;
    const ids=actors.skins.slice(2).map((_,i)=>actors.clips.owner(i+2));
    return {ids,registered:game.npcs.every(n=>ids.includes(n.id)),
      portraits:['hero','hero-civil'].every(id=>assets.portraitsHd[id]?.naturalWidth===512)};
  });
  check('shared parts and 23 distinct NPC identities',residents.registered&&residents.portraits&&
    new Set(residents.ids).size===23,residents);
  await step('title');

  await logicalClick(240, 124);
  await sleep(350);
  s = await state();
  check('slots panel after clicking 新游戏', s.mode === 'slots' && s.slotMode === 'new', {
    mode: s.mode,
    slotMode: s.slotMode,
  });
  await shot('slots-new');
  await press('Enter', 600);
  s = await state();
  check('prologue starts (slot 1)', s.mode === 'prologue' && s.prologue && s.activeSlot === 0, {
    mode: s.mode,
    activeSlot: s.activeSlot,
  });
  check(
    'v8 save created at prologue start (stage 0, no gear, 0 coin, default slots)',
    await page.evaluate(() => {
      const raw = window.localStorage.getItem('pixel-isekai-save-slot-0');
      const d = raw ? JSON.parse(raw) : null;
      return (
        !!d &&
        d.version === 8 &&
        d.prologueSeen === false &&
        d.quest.stage === 0 &&
        d.items.coin === 0 &&
        d.items.potion === 0 &&
        d.equipment.sword === false &&
        d.equipment.cloak === false &&
        d.equipment.weapon === '' &&
        d.equipment.outfit === 'civil' &&
        Array.isArray(d.ownedWeapons) &&
        d.ownedWeapons.length === 0 &&
        JSON.stringify(d.skillSlots) === JSON.stringify(['fire', 'starlight', 'dodge']) &&
        d.flags.swordBought === false &&
        Array.isArray(d.explored) &&
        d.explored.length === 24 &&
        !!d.discoveries
      );
    }),
    null,
  );
  await step('new-game-prologue');

  // 序章：等章节卡结束 → E 与手机对话（手机特写）→ 便签 → 窗 → 画布
  await sleep(2800);
  await press('e', 500);
  s = await state();
  check(
    'phone dialogue opened (civil empathy beats)',
    s.prologue && s.prologue.dlg === true && s.prologue.sel === 0,
    s.prologue,
  );
  const phoneText = s.prologue.dlgLines;
  check(
    'phone lines mention 9 点 / 房租 / 妈妈 / 够用',
    phoneText.includes('9 点') &&
      phoneText.includes('房东') &&
      phoneText.includes('够不够') &&
      phoneText.includes('够用'),
    phoneText,
  );
  await shot('prologue-phone');
  await advancePrologue(16);
  await press('d', 220);
  s = await state();
  check('A/D selects next hotspot (note)', s.prologue.sel === 1, s.prologue);
  await press('e', 420);
  s = await state();
  check(
    'desk note dialogue (promise / bills)',
    s.prologue.dlg === true &&
      s.prologue.dlgLines.includes('答应过自己') &&
      s.prologue.dlgLines.includes('账单'),
    s.prologue.dlgLines,
  );
  await shot('prologue-note');
  await advancePrologue(16);
  await logicalClick(120, 70);
  await sleep(400);
  s = await state();
  check(
    'window dialogue via click',
    s.prologue.dlg === true && s.prologue.dlgLines.includes('像素'),
    s.prologue.dlgLines,
  );
  await shot('prologue-window');
  await advancePrologue(16);
  await logicalClick(406, 110);
  await sleep(900);
  s = await state();
  check(
    'canvas beat 1 (ink drop + blue-cloak figure moved)',
    s.prologue && s.prologue.canvasBeat === 1 && s.prologue.dlg === true,
    s.prologue,
  );
  check(
    'canvas dialogue mentions 不属于你的墨 / 少年时',
    s.prologue.dlgLines.includes('不属于你的墨') && s.prologue.dlgLines.includes('少年时'),
    s.prologue.dlgLines,
  );
  await shot('prologue-canvas');
  await advancePrologue(40);
  s = await state();
  check(
    'prologue transition started after watched',
    s.prologue && s.prologue.phase === 'transition',
    s.prologue,
  );
  await sleep(650);
  await shot('prologue-transition');
  await sleep(3000);
  s = await state();
  check('entered Dawnstar after prologue', s.mode === 'play' && s.prologue === null, {
    mode: s.mode,
    prologue: s.prologue,
  });
  check(
    'landed in modern windbreaker, no sword / no magic / 0 coin / 0 potion',
    s.quest.stage === 0 &&
      s.heroSheet === 'civil' &&
      s.heroPortrait === 16 &&
      s.equipment.sword === false &&
      s.equipment.cloak === false &&
      s.items.coin === 0 &&
      s.items.potion === 0 &&
      s.swordDmg === 0 &&
      s.flags.fireLearned === false,
    {
      stage: s.quest.stage,
      eq: s.equipment,
      items: s.items,
      swordDmg: s.swordDmg,
      sheet: s.heroSheet,
      portrait: s.heroPortrait,
    },
  );
  check(
    'prologue watched flag saved (v2)',
    await page.evaluate(() => {
      const d = JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-0'));
      return d.version === 8 && d.prologueSeen === true && d.prologueMode === 'watched';
    }),
    null,
  );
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
  check(
    'ground static rendered (map chunks not blank)',
    groundRendered.n > groundRendered.total * 0.5,
    groundRendered,
  );
  await sleep(400);
  await shot('dawnstar-civil');
  await step('prologue-watched');

  // ================= 落镇：J/K 拦截 → 罗兰 / 世界边缘 → 米拉登记 =================
  await press('j', 160);
  s = await state();
  check(
    'J blocked before sword purchase (hint)',
    s.player.attackT === 0 && s.floaters.some((f) => f.includes('手里没家伙')),
    { attackT: s.player.attackT, floaters: s.floaters },
  );
  await sleep(450);
  await press('k', 180);
  s = await state();
  check(
    'K blocked before learning fireball (hint)',
    s.projectiles.length === 0 && s.floaters.some((f) => f.includes('不会魔法')),
    { projectiles: s.projectiles, floaters: s.floaters },
  );
  await sleep(300);

  await warps(161, 156.3);
  await sleep(220);
  s = await state();
  check('near Roland prompt', !!s.prompt && s.prompt.includes('罗兰'), s.prompt);
  await press('e', 420);
  await sleep(300);
  s = await state();
  check(
    'Roland tells newcomer to register with Mira',
    s.mode === 'dialogue' &&
      s.dialogue.lines.join('').includes('米拉') &&
      s.dialogue.lines.join('').includes('登记'),
    s.dialogue && s.dialogue.lines,
  );
  await shot('roland-dialogue');
  await advanceDialogue(12, 130);

  await warps(6.2, 162);
  await sleep(160);
  s = await state();
  check(
    'stage 0 newcomer is turned back from world edge by guard',
    s.player.x >= Math.floor(7.2 * 16) && s.mode === 'play',
    { x: s.player.x, y: s.player.y },
  );

  await warps(154, 155.4);
  await sleep(220);
  s = await state();
  check('near Mira prompt', !!s.prompt && s.prompt.includes('米拉'), s.prompt);
  await press('e', 420);
  await sleep(450);
  await shot('mira-dialogue');
  const miraLines = (await state()).dialogue.lines.join('');
  check(
    'Mira intro: 预支 20 金币 / 学徒短剑 12 / 旧冒险装 8 / 不白给饭',
    miraLines.includes('预支 20 金币') &&
      miraLines.includes('12 金币') &&
      miraLines.includes('8 金币') &&
      miraLines.includes('不白给饭'),
    miraLines.slice(0, 220),
  );
  await press('Escape', 220);
  const escGuard = await page.evaluate(() => ({
    mode: window.__pixelIsekai.game.mode,
    stage: window.__pixelIsekai.game.quest.stage,
  }));
  check('dialogue Esc only completes line', escGuard.mode === 'dialogue' && escGuard.stage === 0, escGuard);
  await advanceDialogue(24, 130);
  s = await state();
  check(
    'Mira registration → stage 1 + 20 coin advance + 0 potion',
    s.quest.stage === 1 && s.items.coin === 20 && s.items.potion === 0,
    { stage: s.quest.stage, coin: s.items.coin, potion: s.items.potion },
  );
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
  check(
    'Geln dialogue: 学徒短剑 12 金币 + 教 J',
    gelnLines.includes('学徒短剑') && gelnLines.includes('12 金币') && gelnLines.includes('按 J'),
    gelnLines.slice(0, 180),
  );
  const beforeSword = await state();
  await advanceDialogue(16, 140);
  await sleep(200);
  s = await state();
  check(
    'bought 学徒短剑: -12 coin, sword equipped, swordDmg 6',
    beforeSword.items.coin === 20 &&
      s.equipment.sword === true &&
      s.flags.swordBought === true &&
      s.items.coin === 8 &&
      s.swordDmg === 6,
    { coin: s.items.coin, eq: s.equipment, dmg: s.swordDmg, flag: s.flags.swordBought },
  );
  check(
    'still in modern windbreaker before buying outfit',
    s.heroSheet === 'civil' && s.heroPortrait === 16,
    { sheet: s.heroSheet, portrait: s.heroPortrait, eq: s.equipment },
  );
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
  check(
    'Lily dialogue: 旧冒险装 8 金币 + 冲锋衣太扎眼',
    lilyLines.includes('旧冒险装') && lilyLines.includes('8 金币') && lilyLines.includes('冲锋衣'),
    lilyLines.slice(0, 180),
  );
  await advanceDialogue(16, 140);
  await sleep(300);
  s = await state();
  check(
    'bought outfit: coin 8→0, cloak on, maxHp 60→70, outfit flag',
    s.equipment.cloak === true &&
      s.flags.outfitBought === true &&
      s.items.coin === 0 &&
      s.player.maxHp === 70,
    { eq: s.equipment, coin: s.items.coin, maxHp: s.player.maxHp, flag: s.flags.outfitBought },
  );
  check('sprite + portrait switched to adventurer outfit', s.heroSheet === 'hero' && s.heroPortrait === 0, {
    sheet: s.heroSheet,
    portrait: s.heroPortrait,
  });
  check('stage still 1 before learning fireball', s.quest.stage === 1, s.quest.stage);
  await warps(164, 161.5);
  await sleep(300);
  await shot('after-outfit-adventurer');

  await press('b', 320);
  await press('3', 280);
  s = await state();
  check(
    '装备页分列衣服裤子，旧冒险装生效，换下的冲锋衣保存在包裹',
    !!s.inv &&
      s.inv.items.includes('现代冲锋衣（已换下）') && s.inv.hero.outfit && s.equipment.outfit === 'adventurer' &&
      s.inv.equips.find((e) => e.name.includes('学徒短剑')).equipped &&
      s.inv.equips.map(e=>e.slot).join('/') === '武器/衣服/裤子/饰品/靴子' && s.equipment.cloak,
    s.inv && s.inv.equips,
  );
  await shot('equip-page');
  await press('1', 260);
  s = await state();
  check(
    'bag records 现代冲锋衣（已换下）',
    !!s.inv && s.inv.items.includes('现代冲锋衣（已换下）'),
    s.inv && s.inv.items,
  );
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
  check(
    'Luna: 星辉认不认你 + 试纸亮 + 4MP / 7 伤 + 17 秒刷新',
    lunaLines.includes('星辉认不认你') &&
      lunaLines.includes('纸亮了') &&
      lunaLines.includes('4 点魔力') &&
      lunaLines.includes('17 秒'),
    lunaLines.slice(0, 220),
  );
  await advanceDialogue(24, 140);
  await sleep(320);
  s = await state();
  check(
    'learned fireball → flag + stage 2 (go back to Mira)',
    s.flags.fireLearned === true && s.quest.stage === 2 && s.player.mp === 30,
    { fire: s.flags.fireLearned, stage: s.quest.stage, mp: s.player.mp },
  );
  const mpBeforeK = s.player.mp;
  await press('k', 160);
  s = await state();
  check(
    'K unlocked after learning fireball: cast + MP cost',
    s.player.castT > 0 && (s.player.mp < mpBeforeK - 2 || s.projectiles.some((p) => p.kind === 'fireball')),
    { castT: s.player.castT, mp: s.player.mp, mpBeforeK, projectiles: s.projectiles },
  );
  await sleep(700);
  await step('after-luna');

  // ================= 米拉接清剿委托（1 瓶试用药） =================
  await warps(154, 155.4);
  await sleep(240);
  await press('e', 420);
  await sleep(400);
  const reportLines = (await state()).dialogue.lines.join('');
  check(
    'Mira gives 清剿委托 + 回复药试用品',
    reportLines.includes('清剿委托') && reportLines.includes('试用品'),
    reportLines.slice(0, 180),
  );
  await shot('mira-quest');
  await advanceDialogue(16, 140);
  await sleep(260);
  s = await state();
  check('accepted quest → stage 3, potion trial ×1', s.quest.stage === 3 && s.items.potion === 1, {
    stage: s.quest.stage,
    potion: s.items.potion,
  });
  await step('quest-accepted');

  // ================= 第一次打怪：3 杀 → 阶段 4 + 尾款 =================
  const firstKill = await attackOne(nearestMonster, 'slime', 12);
  await sleep(250);
  s = await state();
  check(
    'first slime killed by sword (J)',
    firstKill === true && s.quest.totalKills === 1 && s.quest.kills === 1,
    { totalKills: s.quest.totalKills, kills: s.quest.kills, iters: firstKill },
  );
  check('ink gained from kill', s.items.ink >= 1, s.items.ink);
  check('firstKill flag', s.flags.firstKill === true, s.flags.firstKill);
  await shot('first-combat');
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const m = g.monsters.find((mm) => mm.dead && mm.role === 'normal');
    if (m) g.entities.advanceMonsterLife(m, Math.max(0, m.respawnT - 1.35), false, true);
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
  check(
    '3 kills → stage 4 + 委托尾款 +20 金币 +10 墨',
    s.quest.stage === 4 && s.quest.kills >= 3 && s.items.ink >= 10 && s.items.coin >= 20,
    { stage: s.quest.stage, kills: s.quest.kills, ink: s.items.ink, coin: s.items.coin },
  );
  await step('after-grind');
  return { s, firstKill };
}
