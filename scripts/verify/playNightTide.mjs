export async function playNightTide({
  sleep,
  ANCHORS,
  page,
  report,
  shot,
  check,
  step,
  state,
  warps,
  press,
  advanceDialogue,
  attackLoop,
  eraserTarget,
  dungeonMonsterTarget,
  bossTarget,
  s,
}) {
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
  check(
    'tide defended by clearing erasers',
    s.tide.active === false && s.flags.tidesDefended === defendedBefore + 1,
    { tide: s.tide, defended: s.flags.tidesDefended },
  );
  check(
    'stability restored to max after defend',
    s.strongholds[tideId].stability === 3,
    s.strongholds[tideId],
  );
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
  check(
    'unattended tide: stability -1, no level loss',
    s.flags.tidesFailed >= 1 &&
      s.strongholds[failId].stability === 2 &&
      s.player.level === lvBeforeFail &&
      s.strongholds[failId].captured === true,
    { failed: s.flags.tidesFailed, st: s.strongholds[failId], lv: s.player.level },
  );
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
  check(
    'repair stability +1 (10 coin)',
    s.strongholds[failId].stability === 3 && s.items.coin === coinBeforeFort - 10,
    { st: s.strongholds[failId].stability, coin: s.items.coin },
  );
  await press('1', 360);
  s = await state();
  check(
    'fortify anchor → level 2, stability 5',
    s.strongholds[failId].anchorLevel === 2 &&
      s.strongholds[failId].stability === 5 &&
      s.strongholds[failId].captured === true,
    s.strongholds[failId],
  );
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
  check(
    'fortified supply point restores HP/MP',
    s.player.hp === maxInfo.maxHp && s.player.mp === maxInfo.maxMp,
    s.player,
  );
  await shot('anchor-supply');
  // v1.4：墨锚传送（面板第 4 行）→ 回晨星镇广场
  await press('4', 320);
  const tele = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { mode: g.mode, teleporting: g.anchorTeleport, rows: g.anchorView().rows.map((r) => r.label) };
  });
  check(
    'anchor panel teleport submenu lists town + captured anchors',
    tele.mode === 'anchor' &&
      tele.teleporting === true &&
      tele.rows[0] === '晨星镇广场' &&
      tele.rows.length >= 2,
    tele,
  );
  await shot('anchor-teleport');
  await press('1', 420);
  const tp = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      mode: g.mode,
      x: Math.round(g.player.x),
      y: Math.round(g.player.y),
      sx: Math.round(g.world.playerSpawn.x),
      sy: Math.round(g.world.playerSpawn.y),
      teleporting: g.anchorTeleport,
    };
  });
  check(
    'teleport to Dawnstar plaza closes panel',
    tp.mode === 'play' && tp.teleporting === false && Math.hypot(tp.x - tp.sx, tp.y - tp.sy) < 30,
    tp,
  );

  // ================= 地牢：内部 → 哥布林王 =================
  await warps(318, 158.6);
  await sleep(250);
  await press('e', 420);
  await sleep(300);
  s = await state();
  check(
    'dungeon gate dialogue mentions 封印',
    s.mode === 'dialogue' && s.dialogue.lines.join('').includes('封印'),
    s.dialogue,
  );
  await advanceDialogue(12, 140);
  await sleep(500);
  s = await state();
  check('entered dungeon interior', s.inDungeon === true && s.mode === 'play', {
    inDungeon: s.inDungeon,
    mode: s.mode,
  });
  await shot('dungeon-entry');
  const dx0 = (await state()).player.x;
  // CI software rendering can advance only a few simulation frames in 400 ms.
  await page.keyboard.down('d');
  try {
    await page.waitForFunction(
      start => Math.round(window.__pixelIsekai.game.player.x) > start + 10,
      dx0,
      { timeout: 5000 },
    );
  } finally {
    await page.keyboard.up('d');
  }
  const dx1 = (await state()).player.x;
  check('moves inside dungeon', dx1 > dx0 + 10, { dx0, dx1 });
  const killsBeforeDungeon = (await state()).quest.totalKills;
  await attackLoop(dungeonMonsterTarget, null, 14);
  await sleep(250);
  s = await state();
  check('dungeon monster killed', s.quest.totalKills > killsBeforeDungeon, {
    before: killsBeforeDungeon,
    after: s.quest.totalKills,
  });
  await shot('dungeon-combat');
  await step('dungeon-cleared-partly');

  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const d = g.dungeon.data;
    const b = g.dungeon.boss;
    g.player.x = b.x - 46;
    g.player.y = b.y;
    g.camera.move(Math.max(0, Math.min(Math.max(0, d.width - 480), g.player.x - 240)), Math.max(0, Math.min(Math.max(0, d.height - 270), g.player.y - 120)));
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
    return b
      ? {
          hp: b.hp,
          phase: b.bossPhase,
          adds: g.dungeon.monsters.filter((m) => !m.dead && m.role === 'summon').length,
        }
      : null;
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
  await press('f', 150);
  const bossStun = await page.evaluate(() => {
    const b = window.__pixelIsekai.game.dungeon?.boss;
    return b ? (b.stunT ?? 0) : 0;
  });
  report.checks.push({ name: 'pixel rewrite stuns boss', ok: bossStun > 0, info: bossStun });
  await page.evaluate(() => window.__pixelIsekai.game.debugBossHp(6));
  await sleep(250);
  await attackLoop(bossTarget, null, 10, { hitWait: 480 });
  await sleep(600);
  s = await state();
  check(
    'boss defeated → 镇子定稿 dialogue (第一页)',
    s.mode === 'dialogue' && s.dialogue && s.dialogue.speaker === '第一页',
    { mode: s.mode, dlg: s.dialogue && s.dialogue.speaker },
  );
  const finalizedLines = (await state()).dialogue.lines.join('');
  check(
    'boss ending clarifies 镇子定稿 vs 第 0 笔收笔',
    finalizedLines.includes('镇子定稿') &&
      finalizedLines.includes('停掉重置') &&
      finalizedLines.includes('第 0 笔'),
    finalizedLines.slice(0, 240),
  );
  await shot('boss-defeated-dialogue');
  await advanceDialogue(32, 150);
  await sleep(600);
  s = await state();
  check(
    '镇子定稿 → overworld stage 9 + crown',
    s.mode === 'play' &&
      s.inDungeon === false &&
      s.quest.stage === 9 &&
      s.flags.bossDefeated === true &&
      s.flags.firstPageFinalized === true &&
      s.items.crown === 1,
    { mode: s.mode, inDungeon: s.inDungeon, stage: s.quest.stage, flags: s.flags, crown: s.items.crown },
  );
  await shot('first-page-finalized');
  await step('boss-defeated');

  // ================= 旧功能回归抽查 =================
  await press('b', 350);
  await shot('panel-bag');
  await press('r', 420);
  s = await state();
  check(
    'scroll readable before finale (墨锚 clue)',
    s.mode === 'dialogue' && s.dialogue.lines.join('').includes('落墨'),
    s.dialogue,
  );
  await advanceDialogue(16, 130);
  await press('b', 300);
  await press('4', 300);
  s = await state();
  check(
    'role page shows adventurer outfit + fullbody',
    !!s.inv && s.inv.hero && s.inv.hero.outfit === true,
    s.inv && s.inv.hero,
  );
  await shot('panel-role');
  await press('3', 300);
  await shot('panel-equip');
  // v1.6：装备页购买/切换武器 + 背包换穿（地图小人/头像/立绘一致）
  const eqBefore = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      coin: g.items.coin,
      owned: [...g.ownedWeapons],
      weapon: g.equipment.weapon,
      outfit: g.equipment.outfit,
      sword: g.equipment.sword,
    };
  });
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.items.coin = Math.max(g.items.coin, 100);
    g.skillSel = 0;
  });
  // Elite finds precede shop weapons. Navigate the visible choices again after each equip.
  async function selectOffer(id) {
    const count = await page.evaluate(() => window.__pixelIsekai.game.buildInventory().choices.length);
    for (let i = 0; i < count; i++) {
      const selected = await page.evaluate(() => {
        const inv = window.__pixelIsekai.game.buildInventory();
        const card = inv.choices[inv.choice];
        return { id: card.id, owned: card.owned, purchase: inv.weaponBudget.purchase };
      });
      if (selected.owned && selected.purchase !== null) throw Error('Owned weapon quoted for purchase');
      if (selected.id === id) {
        if (selected.owned) throw Error('Expected unowned offer: ' + id);
        return;
      }
      await press('d', 160);
    }
    throw Error('Unreachable weapon offer: ' + id);
  }
  await selectOffer('iron_sword');
  const quoteBeforePurchase = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const coin = g.items.coin;
    const weapon = g.equipment.weapon;
    const inv = g.buildInventory();
    const next = g.nextWeapon();
    return { budget: inv.weaponBudget, damage: g.swordDamage(next),
      cost: next.price, unchanged: g.items.coin === coin && g.equipment.weapon === weapon, coin };
  });
  check('weapon budget preview is read-only and matches quoted remaining coins',
    quoteBeforePurchase.unchanged && quoteBeforePurchase.budget.coin === quoteBeforePurchase.coin
      && quoteBeforePurchase.budget.purchase?.error === ''
      && quoteBeforePurchase.budget.purchase.remainingCoins === quoteBeforePurchase.coin - quoteBeforePurchase.cost,
    quoteBeforePurchase);
  await press('Enter', 300);
  s = await state();
  check('actual weapon transaction matches previewed wallet and base damage',
    s.items.coin === quoteBeforePurchase.budget.purchase.remainingCoins
      && s.swordDmg === quoteBeforePurchase.damage, { coin: s.items.coin, damage: s.swordDmg });
  check(
    'v1.6 equipment page buys/equips 铁剑 (weapon stats apply)',
    s.equipment.weapon === 'iron_sword' && s.ownedWeapons.includes('iron_sword') && s.swordDmg > 6,
    { eq: s.equipment, owned: s.ownedWeapons, dmg: s.swordDmg },
  );
  await selectOffer('gale_dualblade');
  await press('Enter', 300);
  s = await state();
  check(
    'v1.6 equipment page buys/equips 疾风双刃',
    s.equipment.weapon === 'gale_dualblade' && s.ownedWeapons.includes('gale_dualblade'),
    { eq: s.equipment, owned: s.ownedWeapons },
  );
  await shot('v17-equip-weapons');
  await press('1', 220);
  // Locate the stored garment through the same bag navigation used by players.
  async function selectClothes() {
    for (let i=0;i<80;i++) {
      const cell=await page.evaluate(()=>{
        const v=window.__pixelIsekai.game.buildInventory();
        return {action:v.grid[v.cursor]?.action,count:v.grid.length,filter:v.filter};
      });
      if(cell.action==='outfit')return;
      if(cell.filter!==0){await press('s',130);continue;}
      if(i>=cell.count+5)break;
      await press('d',120);
    }
    throw Error('换下的衣服无法从包裹选中');
  }
  await selectClothes();
  await press('Enter', 300);
  s = await state();
  check(
    'v1.6 outfit switch to civil syncs sprite + portrait',
    s.equipment.outfit === 'civil' && s.heroSheet === 'civil' && s.heroPortrait === 16,
    { outfit: s.equipment.outfit, sheet: s.heroSheet, portrait: s.heroPortrait },
  );
  await shot('v17-outfit-civil');
  await selectClothes();
  await press('Enter', 300);
  s = await state();
  check(
    'v1.6 outfit switch back to adventurer syncs sprite + portrait',
    s.equipment.outfit === 'adventurer' && s.heroSheet === 'hero' && s.heroPortrait === 0,
    { outfit: s.equipment.outfit, sheet: s.heroSheet, portrait: s.heroPortrait },
  );
  await page.evaluate((b) => {
    const g = window.__pixelIsekai.game;
    g.items.coin = b.coin;
    g.gear.restore({
      ...g.gear.read(), ownedWeapons: b.owned,
      equipment: { ...g.equipment, weapon: b.weapon, outfit: b.outfit, sword: b.sword },
    });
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
  check(
    'shop buy potion (-10 coin)',
    shopAfterBuy.potion === shopBefore.potion + 1 && shopAfterBuy.coin === shopBefore.coin - 10,
    { before: shopBefore, after: shopAfterBuy },
  );
  await press('2', 220);
  const shopAfterSell = (await state()).items;
  check(
    'shop sell gel (+4 coin)',
    shopAfterSell.gel === shopBefore.gel - 1 && shopAfterSell.coin === shopBefore.coin - 6,
    { before: shopBefore, after: shopAfterSell },
  );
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
  check('return-to-title confirm opens (default cancel)', s.mode === 'pause' && s.pauseConfirm === 0, {
    mode: s.mode,
    confirm: s.pauseConfirm,
  });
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
  check('potion heals +40', s.player.hp === 90 && s.items.potion === potBefore - 1, {
    hp: s.player.hp,
    potion: s.items.potion,
  });
  await step('old-features');
}
