// 在独立存档中跑规则回归。使用夹具覆盖非法输入和分支边界，不作为正常输入通关证据。
export async function checkGrowth(page, check, shot) {
  const checks = await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const results = [];
    const test = (name, ok) => results.push([name, !!ok]);
    const snapshot = () => JSON.stringify([g.items, g.ownedWeapons, g.levels, g.equipment, g.side, g.strongholds]);
    const unchanged = (name, action) => {
      const before = snapshot();
      action();
      test(name, snapshot() === before);
    };
    g.debugNewGame(2, true);
    g.debugSetStage(1);
    g.items.coin = 20;
    unchanged('reserve protects starter funds', () => g.transact({ kind: 'potion' }));
    g.items.coin = 0;
    g.debugTalk('mira');
    g.closeDialogue(true);
    g.debugTalk('mira');
    g.closeDialogue(true);
    test('old shortfall is restored only to outstanding cost', g.items.coin === 20);
    g.buySwordFromGeln();
    g.buyOutfitFromLily();
    g.debugSetStage(3);
    const iron = { kind: 'forge', id: 'iron_sword' };
    const gale = { kind: 'forge', id: 'gale_dualblade' };
    const upgrade = { kind: 'upgrade', id: iron.id };
    unchanged('shortage does not change inventory', () => g.transact(iron));
    g.items.gel = -1;
    unchanged('negative stock rejected', () => g.transact({ kind: 'sell', item: 'gel' }));
    g.items.gel = 0;
    g.debugObject('anvil');
    g.forgeSel = 1;
    const view = g.forgeView();
    test('forge lists missing materials and sources', view.error.includes('缺') && view.rows.every(r => r.have === 0 && r.source));
    Object.assign(g.items, { gel: 20, ear: 20, herb: 20, coin: 100 });
    unchanged('preview has no effects', () => g.forgeView());
    unchanged('upgrade requires ownership', () => g.transact(upgrade));
    unchanged('unearned story choice blocked', () => g.transact({ kind: 'story', branch: 'light' }));
    g.transact({ kind: 'brew' });
    test('brewing consumes gel and herb', g.items.gel === 19 && g.items.herb === 19 && g.items.potion === 1);
    unchanged('potion resale blocked', () => g.transact({ kind: 'sell', item: 'potion' }));
    g.transact(iron);
    test('forge iron and auto equip', g.items.gel === 17 && g.items.ear === 17 && g.items.coin === 98 && g.equipment.weapon === iron.id);
    unchanged('duplicate purchase blocked', () => g.transact({ ...iron, kind: 'buy' }));
    unchanged('duplicate forge blocked', () => g.transact(iron));
    const dmg = g.swordDamage();
    g.transact(upgrade);
    g.transact(upgrade);
    test('iron levels scale real damage and cost', g.swordDamage() === dmg + 4 && g.items.coin === 74 && g.items.ear === 14 && g.items.gel === 13);
    unchanged('max refinement enforced', () => g.transact(upgrade));
    g.transact(gale);
    test('dual blades recipe differs', g.items.herb === 17 && g.items.gel === 11 && g.items.coin === 70 && g.equipment.weapon === gale.id);
    g.transact({ ...upgrade, id: gale.id });
    test('dual blades raise crit, retain speed', Math.abs(g.weaponDef().crit - .3) < .001 && g.weaponDef().speed === 1.28);
    g.cycleWeapon();
    g.cycleWeapon();
    test('switching retains both refinements', g.swordDamage() === dmg + 4 && g.levels.gale_dualblade === 1);
    const save = g.collectSave(2);
    const dirty = g.debugNormalizeSave({ ...save, ownedWeapons: [iron.id], levels: { iron_sword: 500, gale_dualblade: 2 }, side: 'bogus', items: { gel: -8 } });
    test('v6 clamps levels by ownership, invalid quest and inventory', dirty.levels.iron_sword === 2 && !dirty.levels.gale_dualblade && dirty.side === 'idle' && dirty.items.gel === 0);
    test('premature ending cannot enter old stage', g.debugNormalizeSave({ ...save, side: 'lit' }).side === 'idle');
    for (const version of [2,3,4,5]) {
      const old = g.debugNormalizeSave({ ...save, version, player: { ...save.player, x: 990 }, side: 'lit' });
      test('v' + version + ' migration keeps stage and correct map', old.version === 6 && old.quest.stage === 3 && old.side === 'idle' && old.levels.iron_sword === 0 && old.player.x === (version === 2 ? 2568 : 990));
    }
    test('future save rejected', !g.importSaveText('{"version":7}', 2));
    const write = Storage.prototype.setItem;
    try {
      Storage.prototype.setItem = () => { throw Error('full'); };
      test('save failure is reported', !g.saveNow() && g.saveFailed);
    } finally { Storage.prototype.setItem = write; }
    test('save recovers', g.saveNow() && !g.saveFailed);
    g.debugPlay();
    g.debugSetStage(10);
    g.flags.epilogue = true;
    g.flags.tidesDefended = 4;
    g.debugCapture('pond');
    unchanged('full anchor refuses repair', () => g.repairStronghold('pond', true));
    g.strongholds.pond.stability--;
    const before = { ...g.items };
    g.repairStronghold('pond', true);
    test('material repair costs no gold', g.strongholds.pond.stability === 3 && g.items.gel === before.gel - 1 && g.items.ear === before.ear - 1 && g.items.coin === before.coin);
    g.strongholds.pond.stability = 1;
    const points = g.skillPoints;
    g.debugTideNow();
    g.debugResolveTide(false);
    unchanged('lost anchor refuses repair', () => g.repairStronghold('pond', true));
    g.debugCapture('pond');
    test('recapture cannot farm first skill point', g.skillPoints === points);
    g.debugTalk('geln');
    g.closeDialogue(true);
    test('epilogue can accept ferry story', g.side === 'shore' && g.mode === 'forge');
    g.debugObject('pond');
    g.closeDialogue(true);
    test('pond investigation required', g.side === 'hunt');
    const slime = g.monsters.find(m => m.kind === 'slime' && !m.dead && Math.abs(m.y - 76 * 16) < 90);
    g.killMonster(slime);
    test('pond combat restores name', g.side === 'forge');
    const both = g.collectSave(2);
    for (const branch of ['light', 'stone']) {
      g.applySave(both);
      g.debugPlay();
      g.transact({ kind: 'story', branch });
      test(branch + ' waits for a fresh tide', g.side === branch && !g.equipment.boots && !g.equipment.amulet);
      unchanged(branch + ' choice locked', () => g.transact({ kind: 'story', branch: branch === 'light' ? 'stone' : 'light' }));
      g.debugTideNow();
      g.debugResolveTide(false);
      test(branch + ' failure keeps craft', g.side === branch && !g.tide.active);
      g.anchorRowAction('pond', 5);
      g.debugLoadSlot(2);
      test(branch + ' resumes active tide', g.side === branch && g.tide.active && g.tide.strongholdId === 'pond');
      const start = { ...g.items };
      g.debugResolveTide(true);
      test(branch + ' grants distinct rewards', branch === 'light'
        ? g.side === 'lit' && g.equipment.boots && !g.equipment.amulet && g.items.potion === start.potion + 3
        : g.side === 'engraved' && g.equipment.amulet && !g.equipment.boots && g.items.ink === start.ink + 10);
      unchanged(branch + ' reload cannot duplicate grant', () => { g.debugLoadSlot(2); g.debugResolveTide(true); });
      g.debugTalk('geln');
      test(branch + ' changes later dialogue', g.dialogue.lines[0].text.includes(branch === 'light' ? '想不起' : '小芦'));
      g.closeDialogue(true);
      g.debugPlay();
      g.debugWarp(188, 70);
      g.hours = 22;
      g.fadeIn = g.bannerT = 0;
      g.toasts = [];
      g.render();
      window['ferry_' + branch] = g.collectSave(2);
    }
    g.debugNewGame(1, true);
    test('new slot clears choice, selection and levels', g.side === 'idle' && g.forgeSel === 0 && !g.levels.iron_sword && !g.equipment.boots);
    test('water stays blocked and shore remains accessible', g.world.isSolidAt(192 * 16 + 8, 56 * 16 + 8) && !g.world.isSolidAt(188 * 16 + 8, 68 * 16 + 8));
    const c = document.createElement('canvas');
    c.width = 480; c.height = 270;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    let filled = true;
    for (let x = 0; x <= 5600; x += 256) {
      ctx.clearRect(0, 0, 480, 270);
      g.world.drawStatic(ctx, x, 1535);
      const pixels = ctx.getImageData(0, 0, 480, 270).data;
      for (let a = 3; a < pixels.length; a += 4) if (!pixels[a]) filled = false;
    }
    test('cross-page ground has no transparent holes', filled);
    c.width = 1358; c.height = 764;
    ctx.scale(c.width / 480, c.width / 480);
    let transparent = 0;
    for (const x of [2765, 2768, 2771]) {
      ctx.clearRect(0, 0, 480, 270);
      g.world.drawStatic(ctx, x, 986);
      const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 255) transparent++;
    }
    test('fractional touch scale has no seams at page boundaries', transparent === 0);
    test('chunk cache bounded', g.world.cachedChunks === 12);
    return results;
  });
  for (const [name, ok] of checks) check('v1.7 ' + name, ok);
  for (const choice of ['light', 'stone']) {
    await page.evaluate(id => {
      const g = window.__pixelIsekai.game;
      const data = window['ferry_' + id];
      g.applySave(data);
      g.hours = 22;
      g.nextTideAbs = g.nextTideAbsTime();
      g.strongholds.pond.nextYieldAbs = g.absTime() + 2;
      g.seenRegions.push('月影池塘');
      g.bannerT = 0;
      g.debugPlay();
      g.fadeIn = 0;
      g.render();
    }, choice);
    await shot('ferry-' + choice);
  }
}

export async function checkForgeTouch(page, check, shot) {
  const box = await page.locator('#game-canvas').boundingBox();
  const tap = async (x, y) => {
    await page.touchscreen.tap(box.x + x * box.width / 480, box.y + y * box.height / 270);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugPlay();
    g.debugGiveWeapon('apprentice_sword');
    Object.assign(g.items, { gel: 2, herb: 2, coin: 4 });
    g.debugObject('anvil');
  });
  await page.waitForSelector('body[data-game-mode="forge"]');
  await tap(80, 82);
  check('touch forge shortage and no controls over panel', await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return g.forgeSel === 1 && g.forgeView().error.includes('哥布林耳') && !document.querySelector('#touch-controls').getClientRects().length;
  }));
  await shot('forge-shortage');
  await tap(310, 222);
  await tap(80, 111);
  await tap(416, 23);
  check('touch failed confirmation and cancelled preview cost nothing', await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return g.mode === 'play' && g.items.coin === 4 && g.items.gel === 2 && g.items.herb === 2;
  }));
  await page.evaluate(() => window.__pixelIsekai.game.debugObject('anvil'));
  await page.waitForSelector('body[data-game-mode="forge"]');
  await tap(80, 111);
  await shot('forge-compare');
  await tap(310, 222);
  await tap(310, 222);
  check('touch craft equips exactly once', await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return g.equipment.weapon === 'gale_dualblade' && !g.items.coin && !g.items.gel && !g.items.herb &&
      g.ownedWeapons.filter(w => w === 'gale_dualblade').length === 1;
  }));
}
