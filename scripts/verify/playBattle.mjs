export async function playBattle({
  sleep,
  ANCHORS,
  page,
  shot,
  check,
  step,
  state,
  warps,
  press,
  logicalClick,
  advanceDialogue,
  attackLoop,
  nearestMonster,
  guardOf,
  s,
}) {
  // ================= v1.6：自动锁定 / 3 段连击 / 跳斩 / 火球自动瞄准 =================
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    window.__v16Place = (m, x, y = m.y) => {
      const placed = g.entities.monsterActions(m).finishHit({ dx: x - m.x, dy: y - m.y }, null, {
        moveWithCollision(point, dx, dy) { point.x += dx; point.y += dy; },
      });
      if (!placed || m.x !== x || m.y !== y) throw Error('Cannot place target');
    };
    window.__v16SavedMonsters = g.monsters;
    window.__v16SavedPos = { x: g.player.x, y: g.player.y };
    g.monsters = [];
    g.debugWarp(200, 200);
    g.player.dir = 'right';
    g.player.level = Math.max(2, g.player.level);
    g.player.maxMp = Math.max(60, g.player.maxMp);
    g.player.mp = g.player.maxMp;
    g.actions.resetHits();
    g.debugSpawnMonster('goblin', 30, 0, 500);
    g.monsters.push(g.createMonster('goblin', g.player.x + 58, g.player.y + 14, 'normal', {
      hp: 500, name: '哥布林·乙',
    }));
  });
  await sleep(320);
  s = await state();
  check('v1.6 auto-lock picks nearest enemy', s.lockName === '哥布林', s.lockName);
  await sleep(500);
  const lock2 = (await state()).lockName;
  check('v1.6 auto-lock stable (no jitter)', lock2 === '哥布林', lock2);
  await shot('v17-lock');
  const dummyHp0 = await page.evaluate(() => window.__pixelIsekai.game.monsters[0].hp);
  for (let i = 0; i < 3; i++) await press('j', 200);
  for (let i = 0; i < 18; i++) {
    if ((await state()).comboHits >= 3) break;
    await sleep(100);
  }
  const comboInfo = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const m = g.monsters[0];
    return {
      hp: m.hp,
      hits: g.comboHits,
      stage: g.player.attackStage,
      next: g.player.comboNext,
      floaters: g.floaters.map((f) => f.text),
      actions: g.player.attackDur > g.player.attackHitAt,
      critFloater: g.floaters.some((f) => !!f.crit),
    };
  });
  check(
    'v1.6 3-hit combo: 3 hits with stages, damage, action frames',
    comboInfo.hits >= 3 && comboInfo.hp < dummyHp0 - 20 && comboInfo.actions === true,
    { dummyHp0, ...comboInfo },
  );
  await shot('v17-combo-3hit');
  // Jump is independent since 571e083. Exercise the legacy attack via the normal slot command.
  check('U starts with dodge and can equip jump slash after unlocking',await page.evaluate(()=>{
    const g=window.__pixelIsekai.game;
    return g.skillSlots[2]==='dodge'&&g.assignSkillSlot(g.buildInventory().skills.findIndex(s=>s.id==='jump_slash'),2)&&g.skillSlots[2]==='jump_slash';
  }),null);
  const jumpBefore = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.mp = g.player.maxMp;
    window.__v16Place(g.monsters[1], g.player.x + 420);
    g.actions.lock(null);
    return { mp: g.player.mp, hp: g.monsters[0].hp };
  });
  await press('u', 260);
  for (let i = 0; i < 20; i++) {
    if (!(await page.evaluate(() => !!window.__pixelIsekai.game.jump))) break;
    await sleep(80);
  }
  await sleep(250);
  const jumpInfo = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { mp: g.player.mp, cd: g.player.skillCd.jump_slash, hp: g.monsters[0].hp, jump: !!g.jump };
  });
  check(
    'v1.6 jump slash (U): 5 MP + cooldown + landing damage',
    jumpInfo.cd > 0 && jumpInfo.mp <= jumpBefore.mp - 3 && jumpInfo.hp < jumpBefore.hp && jumpInfo.jump === false,
    { jumpBefore, ...jumpInfo },
  );
  await shot('v17-jump-slash');
  const fireBefore = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.mp = g.player.maxMp;
    window.__v16Place(g.monsters[0], g.player.x + 88, g.player.y);
    window.__v16Place(g.monsters[1], g.player.x + 420);
    g.actions.lock(null);
    return { hp: g.monsters[0].hp, mp: g.player.mp };
  });
  for (let i = 0; i < 20; i++) {
    const ready = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      return !g.jump && !g.pendingSkill && !g.dash && g.player.recoverT <= 0;
    });
    if (ready) break;
    await sleep(80);
  }
  await press('k', 250);
  for (let i = 0; i < 18; i++) {
    if ((await page.evaluate(() => window.__pixelIsekai.game.monsters[0].hp)) < fireBefore.hp) break;
    await sleep(100);
  }
  const fireInfo = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { hp: g.monsters[0].hp, cd: g.player.skillCd.fire, mp: g.player.mp };
  });
  check('v1.6 fireball (K) auto-aims locked target', fireInfo.cd > 0 && fireInfo.hp < fireBefore.hp && fireInfo.mp < fireBefore.mp - 1, {
    fireBefore,
    ...fireInfo,
  });
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    delete window.__v16Place;
    g.monsters = window.__v16SavedMonsters;
    g.player.x = window.__v16SavedPos.x;
    g.player.y = window.__v16SavedPos.y;
    g.player.mp = g.player.maxMp;
    g.flight.clear();
    g.actions.lock(null);
  });
  await sleep(150);
  await step('v17-combat');

  // ================= v1.5：掉落以素材为主，少数怪才直接掉金币 =================
  const dropRates = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      slime: g.debugDropRates('slime', 'normal', false),
      goblin: g.debugDropRates('goblin', 'normal', false),
      guard: g.debugDropRates('goblin', 'guard', false),
      elite: g.debugDropRates('goblin', 'normal', true),
      eraser: g.debugDropRates('eraser', 'tide', false),
    };
  });
  check(
    'drops: normal monsters mostly drop materials, rarely coins',
    dropRates.slime.avgMaterials > 0.9 &&
      dropRates.slime.coinRate < 0.2 &&
      dropRates.goblin.avgMaterials > 0.9 &&
      dropRates.goblin.coinRate < 0.25,
    dropRates,
  );
  check(
    'drops: guards/elites add materials & coin chance; erasers drop no coins',
    dropRates.guard.avgMaterials > dropRates.goblin.avgMaterials &&
      dropRates.elite.coinRate > dropRates.goblin.coinRate &&
      dropRates.elite.avgMaterials >= 2 &&
      dropRates.eraser.avgMaterials === 0 &&
      dropRates.eraser.coinRate === 0,
    dropRates,
  );
  await step('drop-rates');

  await warps(318, 158.6);
  await sleep(250);
  await press('e', 420);
  await sleep(300);
  const doorLines = (await state()).dialogue.lines.join('');
  check(
    'dungeon entrance whisper mentions 觉醒者/墨锚/守夜',
    doorLines.includes('觉醒者') && doorLines.includes('两枚') && doorLines.includes('守夜'),
    doorLines.slice(0, 180),
  );
  await advanceDialogue(24, 130);
  s = await state();
  check('dungeon entrance investigation → stage 5', s.quest.stage === 5, s.quest);
  await step('after-dungeon-entrance');

  // ================= 艾拉：落墨 / 守夜 / 墨王 / 旧卷轴来历 / 96×96 画布 =================
  await warps(74.2, 73);
  await sleep(300);
  await shot('ruins-aila');
  await press('e', 500);
  await sleep(600);
  await shot('aila-dialogue');
  const ailaLines = (await state()).dialogue.lines.join('');
  check(
    'Aila fixes cosmology: 480×270 取景框 / 96×96 格 / 1536×1536',
    ailaLines.includes('480×270') && ailaLines.includes('96×96') && ailaLines.includes('1536×1536'),
    ailaLines.slice(0, 240),
  );
  check(
    'Aila explains 守夜 + 墨王 + 卷轴封条来历 + 掉进画里的墨',
    ailaLines.includes('守过一夜') && ailaLines.includes('墨王') && ailaLines.includes('封条') && ailaLines.includes('掉进来的墨'),
    ailaLines.slice(0, 360),
  );
  await advanceDialogue(48, 140);
  await sleep(350);
  s = await state();
  check(
    'Aila → stage 6 + rewards (scroll/ink/skill point/rewrite)',
    s.quest.stage === 6 && s.items.scroll === 1 && s.items.ink >= 6 && s.skillPoints >= 1 && s.flags.rewriteUnlocked === true,
    { stage: s.quest.stage, scroll: s.items.scroll, ink: s.items.ink, sp: s.skillPoints, rw: s.flags.rewriteUnlocked },
  );
  await shot('after-aila');
  await step('after-aila');

  await press('b', 350);
  await press('2', 250);
  await sleep(200);
  await shot('skills-panel');
  const swBefore = (await state()).swordDmg;
  const spBefore = (await state()).skillPoints;
  await press('s', 150);
  await press('w', 150);
  await press('Enter', 300);
  await press('Enter', 260);
  s = await state();
  check('skill point allocated to 基础斩击', s.skills.slash === 1 && s.skillPoints === spBefore - 1 && s.swordDmg === swBefore + 2, {
    skills: s.skills,
    spBefore,
    spAfter: s.skillPoints,
    swBefore,
    swAfter: s.swordDmg,
  });
  await sleep(200);
  await shot('skills-panel-after');
  // v1.6：技能页切换 3 个技能槽 + 技能升级数值生效
  await page.evaluate(() => window.__pixelIsekai.game.debugGrantPoints(2));
  const starlightRow=await page.evaluate(()=>window.__pixelIsekai.game.buildInventory().skills.findIndex(s=>s.id==='starlight'));
  for (let i = 0; i < starlightRow; i++) await press('s', 140);
  await press('3', 260);
  s = await state();
  check('v1.6 skill page assigns selected skill to slot 3 (U)', s.skillSlots[2] === 'starlight' && s.skillSlots.length === 3, s.skillSlots);
  await shot('skills-panel-slot3');
  await press('w', 140);
  await press('3', 260);
  s = await state();
  check('v1.6 skill slot restored to 跳斩 (U)', s.skillSlots[2] === 'jump_slash', s.skillSlots);
  const fireRankBefore = await page.evaluate(() => ({
    rank: window.__pixelIsekai.game.skills.fire,
    dmg: window.__pixelIsekai.game.fireballDamage(),
  }));
  await press('w', 140);
  await press('Enter', 300);
  await press('Enter', 260);
  const fireRankAfter = await page.evaluate(() => ({
    rank: window.__pixelIsekai.game.skills.fire,
    dmg: window.__pixelIsekai.game.fireballDamage(),
  }));
  check(
    'v1.6 skill upgrade raises fireball rank + damage',
    fireRankAfter.rank === fireRankBefore.rank + 1 && fireRankAfter.dmg === fireRankBefore.dmg + 2,
    { fireBefore: fireRankBefore, fireAfter: fireRankAfter },
  );
  await press('b', 300);
  const hudCheck = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const h = g.buildHud();
    return { slots: (h.skillSlots ?? []).map((x) => `${x.key}:${x.name}`), weapon: h.weaponName, touch: h.touch, combo: h.comboActive };
  });
  check(
    'v1.6 HUD exposes 3 skill slots (K/L/U) + weapon name',
    hudCheck.slots.length === 3 &&
      hudCheck.slots[0] === 'K:火球术' &&
      hudCheck.slots[1] === 'L:星辉护体' &&
      hudCheck.slots[2] === 'U:跳斩' &&
      hudCheck.weapon === '学徒短剑' &&
      hudCheck.touch === false,
    hudCheck,
  );

  const rwT = await page.evaluate(nearestMonster, null);
  if (rwT) await warps(rwT.tx - 1.4, rwT.ty);
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.mp = g.player.maxMp;
    g.player.rewriteCd = 0;
  });
  const mpRwBefore = (await state()).player.mp;
  await press('f', 220);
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
  check(
    'pixel rewrite consumes 6 MP + barrier + cooldown',
    rwInfo.mp <= mpRwBefore - 5 && rwInfo.cd > 0 && rwInfo.barrier > 0 && rwInfo.tried && rwInfo.stunned >= 1,
    { mpRwBefore, ...rwInfo },
  );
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

  // ================= 落墨定稿（月影池塘岸 + 森林营地） =================
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugSetDayHour(1, 8);
  });
  const tryCapture = async (id) => {
    const a = ANCHORS[id];
    for (let round = 0; round < 5; round++) {
      const left = await page.evaluate(
        (sid) => window.__pixelIsekai.game.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === sid).length,
        id,
      );
      if (left === 0) break;
      await attackLoop(guardOf, id, 12);
      await sleep(150);
    }
    const left = await page.evaluate(
      (sid) => window.__pixelIsekai.game.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === sid).length,
      id,
    );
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
    check(`stronghold captured: ${id}`, s.strongholds[id].captured === true && s.items.ink === inkBefore - 8, {
      captured: s.strongholds[id].captured,
      inkBefore,
      inkAfter: s.items.ink,
    });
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
  check('2 strongholds captured → stage 7 (守夜)', s.captured.length === 2 && s.quest.stage === 7, {
    captured: s.captured,
    stage: s.quest.stage,
  });
  await shot('two-strongholds');
  await step('strongholds-captured');

  // ================= v1.4：沿路发现点 / 探索雾格 / 精英怪 =================
  const eliteCount = await page.evaluate(() => window.__pixelIsekai.game.monsters.filter((m) => m.elite).length);
  check('elite monsters spawned (4 named elites)', eliteCount >= 4, eliteCount);
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.player.hp = 20;
  });
  await warps(171.5, 99.5);
  await sleep(450);
  const poiFound = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { found: !!g.poiFound.camp_north?.found, explored: g.exploredRows.some((r) => r !== 0), seen: [...g.seenRegions] };
  });
  check('POI auto-discovered on approach (camp_north) + fog marked', poiFound.found === true && poiFound.explored === true, poiFound);
  await shot('poi-camp');
  const coinBeforeCamp = (await state()).items.coin;
  await press('e', 380);
  s = await state();
  check('POI dialogue opened (camp)', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('营地'), s.dialogue);
  await advanceDialogue(8, 120);
  await sleep(300);
  const campAfter = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { opened: !!g.poiFound.camp_north?.opened, hp: Math.round(g.player.hp), maxHp: g.player.maxHp, coin: g.items.coin };
  });
  check(
    'camp POI heals + one-time coin reward',
    campAfter.opened === true && campAfter.hp === campAfter.maxHp && campAfter.coin === coinBeforeCamp + 2,
    { campAfter, coinBeforeCamp },
  );
  await warps(104.5, 64.5);
  await sleep(450);
  const chestBefore = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { ink: g.items.ink, coin: g.items.coin };
  });
  await press('e', 380);
  await advanceDialogue(8, 120);
  await sleep(300);
  const chestAfter = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { ink: g.items.ink, coin: g.items.coin, opened: !!g.poiFound.chest_west?.opened };
  });
  check(
    'chest POI grants ink +3 / coin +6 once',
    chestAfter.opened === true && chestAfter.ink === chestBefore.ink + 3 && chestAfter.coin === chestBefore.coin + 6,
    { chestBefore, chestAfter },
  );
  await shot('poi-chest-opened');
  await press('e', 380);
  s = await state();
  check('opened chest shows empty text, no reward', s.mode === 'dialogue' && s.dialogue.lines.join('').includes('空'), s.dialogue);
  await advanceDialogue(4, 120);
  const chestAgain = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return { ink: g.items.ink, coin: g.items.coin };
  });
  check('chest does not reward twice', chestAgain.ink === chestAfter.ink && chestAgain.coin === chestAfter.coin, {
    chestAgain,
    chestAfter,
  });
  await step('poi-discovered');

  // ================= 存档：自动保存（v4）→ reload → 继续游戏 =================
  const savedBefore = await page.evaluate(() => JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-0')));
  check(
    'autosave v8 contains equipment/flags/gear state + weapons/slots + exploration',
    savedBefore.version === 8 &&
      savedBefore.equipment.sword === true &&
      savedBefore.equipment.cloak === true &&
      savedBefore.equipment.weapon === 'apprentice_sword' &&
      savedBefore.equipment.outfit === 'adventurer' &&
      savedBefore.ownedWeapons.includes('apprentice_sword') &&
      Array.isArray(savedBefore.skillSlots) &&
      savedBefore.skillSlots.length === 3 &&
      savedBefore.flags.swordBought === true &&
      savedBefore.flags.outfitBought === true &&
      savedBefore.flags.fireLearned === true &&
      savedBefore.skills.slash === 1 &&
      savedBefore.strongholds.pond.captured === true &&
      savedBefore.explored.length === 24 &&
      savedBefore.explored.some((r) => r !== 0) &&
      savedBefore.discoveries.camp_north?.found === true &&
      savedBefore.seenRegions.length >= 2,
    {
      v: savedBefore.version,
      eq: savedBefore.equipment,
      owned: savedBefore.ownedWeapons,
      slots: savedBefore.skillSlots,
      flags: { sword: savedBefore.flags.swordBought, outfit: savedBefore.flags.outfitBought, fire: savedBefore.flags.fireLearned },
      slash: savedBefore.skills.slash,
      explored: savedBefore.explored.filter((r) => r !== 0).length,
      seen: savedBefore.seenRegions,
    },
  );
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await sleep(800);
  s = await state();
  check('title shows 继续游戏 after reload', s.mode === 'title' && s.title.items[0].label === '继续游戏', s.title.items);
  await shot('title-continue');
  await logicalClick(240, 124);
  await sleep(700);
  s = await state();
  check(
    'continue restores run after reload (stage 7 / gear / flags / skill)',
    s.mode === 'play' &&
      s.quest.stage === 7 &&
      s.captured.length === 2 &&
      s.equipment.sword === true &&
      s.equipment.cloak === true &&
      s.flags.fireLearned === true &&
      s.skills.slash === 1 &&
      s.flags.rewriteUnlocked === true &&
      s.heroSheet === 'hero' &&
      s.prologue === null,
    { mode: s.mode, stage: s.quest.stage, captured: s.captured, eq: s.equipment, flags: s.flags, sheet: s.heroSheet },
  );
  await shot('continued');
  await step('reloaded');
}
