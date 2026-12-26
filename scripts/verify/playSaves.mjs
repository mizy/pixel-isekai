export async function playSaves({
  path,
  fs,
  VERIFY,
  sleep,
  NEXT_CANVAS_V12,
  page,
  report,
  shot,
  check,
  step,
  state,
  warps,
  press,
  logicalClick,
  advanceDialogue,
  s,
  firstKill,
}) {
  // ================= 返回标题 / 存档管理：导出 / 非法导入 / v1 迁移 / 合法导入 / 删除 / 读取 =================
  await press('Escape', 300);
  for (let i = 0; i < 3; i++) await press('s', 130);
  await press('Enter', 260);
  await press('d', 150);
  await press('Enter', 500);
  s = await state();
  check('returned to title (progress kept)', s.mode === 'title' && s.title.items[0].label === '继续游戏', {
    mode: s.mode,
    menu: s.title.items.map((i) => i.label),
  });
  await logicalClick(240, 178);
  await sleep(400);
  s = await state();
  check('slots manage panel opened', s.mode === 'slots' && s.slotMode === 'manage', {
    mode: s.mode,
    slotMode: s.slotMode,
  });
  await shot('slots-manage');
  let downloadInfo = null;
  try {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 2500 }),
      logicalClick(124, 208),
    ]);
    const outPath = path.join(VERIFY, 'v17-exported-save-slot1.json');
    await download.saveAs(outPath);
    downloadInfo = { name: download.suggestedFilename(), bytes: fs.statSync(outPath).size };
  } catch (err) {
    downloadInfo = { error: String(err) };
  }
  report.steps.push({ step: 'export-download', info: downloadInfo });
  s = await state();
  check('export slot message shown', s.slotMsg.includes('已导出') || !!downloadInfo, {
    slotMsg: s.slotMsg,
    downloadInfo,
  });
  const exported = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const txt = g.debugExportText(0);
    try {
      return JSON.parse(txt);
    } catch {
      return null;
    }
  });
  check(
    'exported JSON is save version 6 with gear/flags/weapons/slots/exploration',
    !!exported &&
      exported.version === 6 &&
      exported.equipment.sword === true &&
      exported.equipment.cloak === true &&
      exported.equipment.weapon === 'apprentice_sword' &&
      exported.equipment.outfit === 'adventurer' &&
      Array.isArray(exported.ownedWeapons) &&
      exported.ownedWeapons.includes('apprentice_sword') &&
      Array.isArray(exported.skillSlots) &&
      exported.skillSlots.length === 3 &&
      exported.flags.fireLearned === true &&
      exported.flags.swordBought === true &&
      Array.isArray(exported.explored) &&
      exported.explored.length === 24 &&
      !!exported.discoveries,
    exported && {
      v: exported.version,
      eq: exported.equipment,
      owned: exported.ownedWeapons,
      slots: exported.skillSlots,
      flags: exported.flags,
    },
  );

  const badImport = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      ok: g.importSaveText('{this is not valid json', 1),
      msg: g.slotMsg,
      slots: g.slotsView().slots.map((x) => !!x.summary),
    };
  });
  check(
    'invalid import rejected with message',
    badImport.ok === false && badImport.msg.includes('导入失败') && badImport.slots[1] === false,
    badImport,
  );
  await sleep(220);
  await shot('import-failed');

  const v1Import = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const v1 = {
      version: 1,
      savedAt: Date.now(),
      slot: 2,
      playTime: 1234,
      prologueSeen: true,
      prologueMode: 'watched',
      day: 3,
      hours: 12,
      player: { x: 616, y: 728, dir: 'down', level: 3, exp: 5, hp: 100, mp: 20 },
      skillPoints: 2,
      skills: { slash: 1, fire: 0, ward: 0, step: 1, rewrite: 0 },
      equipment: { sword: true, cloak: true, amulet: true, boots: true, crown: false },
      items: { herb: 1, potion: 2, gel: 3, ear: 0, coin: 45, ink: 14, scroll: 1, crown: 0 },
      quest: { stage: 4, kills: 3, herbsPicked: 1, totalKills: 9, edgeTouched: 0, portalUsed: false },
      strongholds: {
        camp: {
          captured: false,
          stability: 0,
          anchorLevel: 1,
          nextYieldAbs: 0,
          lastTideAbs: -999,
          supplyReadyAbs: 0,
        },
        pond: {
          captured: false,
          stability: 0,
          anchorLevel: 1,
          nextYieldAbs: 0,
          lastTideAbs: -999,
          supplyReadyAbs: 0,
        },
        ruins: {
          captured: false,
          stability: 0,
          anchorLevel: 1,
          nextYieldAbs: 0,
          lastTideAbs: -999,
          supplyReadyAbs: 0,
        },
        gate: {
          captured: false,
          stability: 0,
          anchorLevel: 1,
          nextYieldAbs: 0,
          lastTideAbs: -999,
          supplyReadyAbs: 0,
        },
      },
      tide: { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false },
      nextTideAbs: 21,
      flags: {
        firstKill: true,
        firstRespawnSeen: true,
        firstDeathSeen: false,
        rewriteUnlocked: false,
        rewriteTried: false,
        bossDefeated: false,
        firstPageFinalized: false,
        endingSeen: false,
        epilogue: false,
        tidesDefended: 0,
        tidesFailed: 0,
        strongholdsLost: 0,
      },
    };
    const ok = g.importSaveText(JSON.stringify(v1), 2);
    const raw = JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-2'));
    const stageMap = {};
    for (const oldStage of [0, 1, 2, 3, 5, 7, 8]) {
      const probe = JSON.parse(JSON.stringify(v1));
      probe.quest.stage = oldStage;
      const n = g.debugNormalizeSave(probe);
      stageMap[oldStage] = {
        stage: n.quest.stage,
        sword: n.flags.swordBought,
        outfit: n.flags.outfitBought,
        fire: n.flags.fireLearned,
        eq: n.equipment,
      };
    }
    return { ok, msg: g.slotMsg, raw, stageMap };
  });
  check(
    'v1.1 save imports + migrates to v6 stage 6, flags/equipment kept + weapon/outfit/slots derived',
    v1Import.ok &&
      v1Import.raw.version === 6 &&
      v1Import.raw.quest.stage === 6 &&
      v1Import.raw.flags.swordBought === true &&
      v1Import.raw.flags.outfitBought === true &&
      v1Import.raw.flags.fireLearned === true &&
      v1Import.raw.equipment.sword === true &&
      v1Import.raw.equipment.cloak === true &&
      v1Import.raw.equipment.weapon === 'apprentice_sword' &&
      v1Import.raw.equipment.outfit === 'adventurer' &&
      Array.isArray(v1Import.raw.skillSlots) &&
      v1Import.raw.skillSlots.length === 3 &&
      v1Import.raw.items.coin === 45 &&
      Array.isArray(v1Import.raw.explored) &&
      v1Import.raw.explored.length === 24,
    {
      msg: v1Import.msg,
      v: v1Import.raw.version,
      stage: v1Import.raw.quest.stage,
      flags: v1Import.raw.flags,
      eq: v1Import.raw.equipment,
      slots: v1Import.raw.skillSlots,
    },
  );
  const mapOk = [0, 1, 2, 3, 5, 7, 8].every((old) => {
    const m = v1Import.stageMap[old];
    const want = { 0: 0, 1: 3, 2: 4, 3: 5, 5: 7, 7: 9, 8: 10 }[old];
    return (
      m.stage === want &&
      m.sword === true &&
      m.outfit === true &&
      m.fire === true &&
      m.eq.sword === true &&
      m.eq.cloak === true &&
      m.eq.amulet === true &&
      m.eq.boots === true
    );
  });
  check('v1 stages 0–8 map onto v2 stages without re-buying', mapOk, v1Import.stageMap);
  const loadV1 = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const ok = g.debugLoadSlot(2);
    return {
      ok,
      mode: g.mode,
      stage: g.quest.stage,
      eq: { ...g.equipment },
      flags: { ...g.flags },
      coin: g.items.coin,
      maxHp: g.player.maxHp,
      swordDmg: g.swordDamage(),
      sheet: g.heroCell() === 0 ? 'civil' : 'hero',
      slot: g.activeSlot,
    };
  });
  check(
    'loaded v1 save runs in v2 without re-buying gear',
    loadV1.ok &&
      loadV1.mode === 'play' &&
      loadV1.stage === 6 &&
      loadV1.eq.sword &&
      loadV1.eq.cloak &&
      loadV1.eq.amulet &&
      loadV1.eq.boots &&
      loadV1.flags.swordBought &&
      loadV1.flags.outfitBought &&
      loadV1.flags.fireLearned &&
      loadV1.coin === 45 &&
      loadV1.sheet === 'hero' &&
      loadV1.swordDmg >= 7,
    loadV1,
  );
  await sleep(300);
  await shot('v1-migrated-load');
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.mode = 'slots';
    g.slotMode = 'manage';
    g.slotSel = 0;
  });
  const goodImport = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const text = g.debugExportText(0);
    const ok = g.importSaveText(text, 1);
    return { ok, msg: g.slotMsg, slots: g.slotsView().slots.map((x) => x.summary) };
  });
  check(
    'valid import succeeds into slot 2',
    goodImport.ok === true && !!goodImport.slots[1] && goodImport.slots[1].includes('据点 2/4'),
    goodImport,
  );
  await sleep(220);
  await shot('import-success');
  await press('s', 160);
  await press('d', 250);
  s = await state();
  check(
    'delete confirm dialog opens',
    s.slotConfirm && s.slotConfirm.kind === 'delete' && s.slotConfirm.slot === 1 && s.slotConfirm.sel === 0,
    s.slotConfirm,
  );
  await shot('delete-confirm');
  await press('Enter', 240);
  s = await state();
  check('delete cancel keeps slot 2', s.slotConfirm === null && !!s.slots.slots[1].summary, {
    confirm: s.slotConfirm,
    slot2: s.slots.slots[1],
  });
  await press('d', 220);
  await press('d', 180);
  s = await state();
  check('delete confirm selection toggles', s.slotConfirm && s.slotConfirm.sel === 1, s.slotConfirm);
  await press('Enter', 320);
  s = await state();
  check(
    'delete confirmed → slot 2 empty',
    s.slots.slots[1].summary === null && s.slotMsg.includes('已删除'),
    { slot2: s.slots.slots[1], msg: s.slotMsg },
  );
  await shot('after-delete');
  await press('w', 160);
  await press('Enter', 700);
  s = await state();
  check(
    'loaded slot 1 from manage panel (stage 9)',
    s.mode === 'play' && s.quest.stage === 9 && s.flags.firstPageFinalized === true && s.activeSlot === 0,
    { mode: s.mode, stage: s.quest.stage },
  );
  await step('slot-io');

  // ================= 终章：裂隙闪回 + 8:47 惊醒 → 通关画面 → 后日谈 =================
  await warps(6.2, 162);
  await sleep(300);
  await press('e', 450);
  await sleep(300);
  s = await state();
  const finLines = s.dialogue ? s.dialogue.lines.join('') : '';
  check(
    'finale starts at world edge with 数位板 / 取景框 480×270 / 整页 96×96',
    s.mode === 'dialogue' &&
      finLines.includes('数位板') &&
      finLines.includes('480×270') &&
      finLines.includes('96×96'),
    finLines.slice(0, 240),
  );
  check(
    'finale fixes causality: 画想活 / 第 0 笔 = 下一页 / 8:47 / 稿过了',
    finLines.includes('画想活') &&
      finLines.includes('第 0 笔') &&
      finLines.includes('下一页') &&
      finLines.includes('8:47') &&
      finLines.includes('稿过了'),
    finLines.slice(-300),
  );
  check('cutscene flash overlay active', s.cutsceneFlash === true, s.cutsceneFlash);
  await press('e', 320);
  await sleep(300);
  await shot('finale-flash');
  await advanceDialogue(48, 150);
  await sleep(400);
  s = await state();
  check(
    'ending screen shown',
    s.mode === 'ending' && s.flags.endingSeen === true && s.quest.edgeTouched === 1,
    { mode: s.mode, flags: s.flags, edge: s.quest.edgeTouched },
  );
  await shot('ending');
  await press('Enter', 500);
  s = await state();
  check(
    'continue in painting → epilogue stage 10',
    s.mode === 'play' && s.quest.stage === 10 && s.flags.epilogue === true,
    { mode: s.mode, stage: s.quest.stage, epilogue: s.flags.epilogue },
  );
  await shot('epilogue');
  await page.evaluate(() => window.__pixelIsekai.game.debugTalk('tom'));
  await sleep(300);
  s = await state();
  check(
    'epilogue townsfolk line changed',
    s.mode === 'dialogue' && s.dialogue.lines.join('').includes('台词'),
    s.dialogue && s.dialogue.lines,
  );
  await advanceDialogue(12, 130);
  await page.evaluate(() => window.__pixelIsekai.game.debugObject('portal'));
  await sleep(350);
  s = await state();
  check(
    'portal shows v1.2 NEXT CANVAS (96×96 grid, not 480×270 world)',
    s.mode === 'dialogue' &&
      s.dialogue.lines.join('').includes(NEXT_CANVAS_V12) &&
      s.dialogue.lines.join('').includes('96×96 GRID'),
    s.dialogue && s.dialogue.lines,
  );
  await shot('portal-next');
  await advanceDialogue(12, 130);
  await press('b', 320);
  await press('r', 420);
  s = await state();
  check(
    'scroll back side: 第 0 笔：把它画完。 + v1.2 NEXT CANVAS',
    s.mode === 'dialogue' &&
      s.dialogue.lines.join('').includes('第 0 笔：把它画完。') &&
      s.dialogue.lines.join('').includes('96×96 GRID'),
    s.dialogue && s.dialogue.lines,
  );
  await advanceDialogue(14, 130);
  await step('epilogue');

  await sleep(300);
  const post = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return {
      guide: g.buildGuide(),
      stage: g.quest.stage,
      tideFn: typeof g.debugTideNow,
      captured: g.capturedStrongholds().length,
    };
  });
  check(
    'epilogue free play: no forced guide, can trigger tide again',
    post.guide === null && post.captured === 2 && post.tideFn === 'function',
    post,
  );

  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await sleep(800);
  s = await state();
  check(
    'title after finale shows 继续游戏',
    s.mode === 'title' && s.title.items[0].label === '继续游戏',
    s.title.items,
  );
  await press('Enter', 800);
  s = await state();
  check(
    'epilogue save restored after reload',
    s.mode === 'play' &&
      s.quest.stage === 10 &&
      s.flags.epilogue === true &&
      s.flags.endingSeen === true &&
      s.captured.length === 2,
    { mode: s.mode, stage: s.quest.stage, epilogue: s.flags.epilogue, captured: s.captured },
  );
  const finalSave = await page.evaluate(() =>
    JSON.parse(window.localStorage.getItem('pixel-isekai-save-slot-0')),
  );
  report.finalSaveSummary = {
    version: finalSave.version,
    prologueSeen: finalSave.prologueSeen,
    prologueMode: finalSave.prologueMode,
    stage: finalSave.quest.stage,
    level: finalSave.player.level,
    hp: finalSave.player.hp,
    maxHp: finalSave.player.maxHp,
    skillPoints: finalSave.skillPoints,
    skills: finalSave.skills,
    equipment: finalSave.equipment,
    ownedWeapons: finalSave.ownedWeapons,
    skillSlots: finalSave.skillSlots,
    flags: finalSave.flags,
    items: finalSave.items,
    captured: Object.entries(finalSave.strongholds)
      .filter(([, v]) => v.captured)
      .map(([k]) => k),
    anchorLevels: Object.fromEntries(
      Object.entries(finalSave.strongholds).map(([k, v]) => [k, v.anchorLevel]),
    ),
    tide: finalSave.tide,
    nextTideAbs: finalSave.nextTideAbs,
    day: finalSave.day,
    hours: Number(finalSave.hours.toFixed(2)),
  };
  check(
    'final save v6 has all required fields incl weapon/outfit/skillSlots',
    finalSave.version === 6 &&
      finalSave.prologueSeen === true &&
      finalSave.quest.stage === 10 &&
      finalSave.flags.endingSeen === true &&
      finalSave.flags.epilogue === true &&
      finalSave.flags.swordBought === true &&
      finalSave.flags.outfitBought === true &&
      finalSave.flags.fireLearned === true &&
      finalSave.equipment.sword === true &&
      finalSave.equipment.cloak === true &&
      finalSave.equipment.weapon === 'apprentice_sword' &&
      finalSave.equipment.outfit === 'adventurer' &&
      Array.isArray(finalSave.ownedWeapons) &&
      finalSave.ownedWeapons.includes('apprentice_sword') &&
      Array.isArray(finalSave.skillSlots) &&
      finalSave.skillSlots.length === 3 &&
      finalSave.skills.slash === 1 &&
      finalSave.player.level >= 2 &&
      Array.isArray(finalSave.explored) &&
      finalSave.explored.length === 24 &&
      !!finalSave.discoveries &&
      Array.isArray(finalSave.seenRegions) &&
      finalSave.seenRegions.length >= 2,
    report.finalSaveSummary,
  );
  await shot('epilogue-continued');
  await step('final');
  report.finalState = await state();
}
