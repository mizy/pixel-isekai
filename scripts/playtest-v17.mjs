import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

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
    g.items.potion = 1;
    g.debugSetPlayerHp(47);
    test('potion stock agrees between world HUD and touch controls', g.buildHud().potions === 1 && g.touchHudState().potions === 1);
    g.drinkPotion();
    test('clamped potion restores actual health and both HUD stocks become zero', g.player.hp === 60
      && g.items.potion === 0 && g.buildHud().potions === 0 && g.touchHudState().potions === 0
      && g.toasts.some(t => t.text === '饮下回复药水：生命 +13 · 剩余 0 瓶'));
    g.debugNewGame(2, true);
    g.debugSetStage(1);
    test('ferry map target is hidden before commission', !g.buildHud().markers.some(m => m.color === '#ff9acb'));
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
    const giver = g.npcs.find(n => n.id === 'geln');
    const ferryHud = g.buildHud();
    const sideDot = ferryHud.markers.find(m => m.color === '#ff9acb');
    test('available ferry points to actual blacksmith with separate main tracking', !!giver && !!sideDot
      && sideDot.x === giver.x && sideDot.y === giver.y && ferryHud.sideGoal.includes('铁匠铺')
      && !!ferryHud.sideHint && ferryHud.markers.at(-1)?.color === '#ffd45a');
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
    test('v7 clamps levels by ownership, invalid quest and inventory', dirty.levels.iron_sword === 2 && !dirty.levels.gale_dualblade && dirty.side === 'idle' && dirty.items.gel === 0);
    test('premature ending cannot enter old stage', g.debugNormalizeSave({ ...save, side: 'lit' }).side === 'idle');
    for (const version of [2,3,4,5]) {
      const old = g.debugNormalizeSave({ ...save, version, player: { ...save.player, x: 990 }, side: 'lit' });
      test('v' + version + ' migration keeps stage and correct map', old.version === 8 && old.quest.stage === 3 && old.side === 'idle' && old.levels.iron_sword === 0 && old.player.x === (version === 2 ? 2568 : 990));
    }
    test('future save rejected', !g.importSaveText(JSON.stringify({version:save.version+1}), 2));
    const write = Storage.prototype.setItem;
    try {
      Storage.prototype.setItem = () => { throw Error('full'); };
      test('save failure is reported', !g.saveNow() && g.saveFailed);
    } finally { Storage.prototype.setItem = write; }
    test('save recovers', g.saveNow() && !g.saveFailed);
    const validSlot = localStorage.getItem('pixel-isekai-save-slot-2');
    g.items.potion = 10000;
    test('out-of-range write leaves last good slot intact', !g.saveNow() && localStorage.getItem('pixel-isekai-save-slot-2') === validSlot);
    g.debugLoadSlot(2);
    g.items.herb = 9998;
    const picked = g.quest.herbsPicked;
    const herb = { kind: 'herb', amount: 2, x: g.player.x, y: g.player.y, life: 40, bob: 0 };
    g.drops.spawn(herb);
    g.updatePickups(0);
    test('pickup stops exactly at the stack limit', g.items.herb === 9999 && g.quest.herbsPicked === picked + 1 && g.pickups.some(p => p.kind === 'herb' && p.amount === 1));
    g.debugLoadSlot(2);
    g.debugPlay();
    g.debugSetStage(10);
    g.flags.epilogue = true;
    g.flags.tidesDefended = 4;
    g.debugCapture('pond');
    unchanged('full anchor refuses repair', () => g.repairStronghold('pond', true));
    g.occupation.adjust('pond', -1);
    const before = { ...g.items };
    g.repairStronghold('pond', true);
    test('material repair costs no gold', g.strongholds.pond.stability === 3 && g.items.gel === before.gel - 1 && g.items.ear === before.ear - 1 && g.items.coin === before.coin);
    g.occupation.restore({ ...g.strongholds, pond: { ...g.strongholds.pond, stability: 1 } });
    const points = g.skillPoints;
    g.debugTideNow();
    g.debugResolveTide(false);
    unchanged('lost anchor refuses repair', () => g.repairStronghold('pond', true));
    g.debugCapture('pond');
    test('recapture cannot farm first skill point', g.skillPoints === points);
    g.debugTalk('geln');
    g.closeDialogue(true);
    test('epilogue can accept ferry story', g.side === 'shore' && g.mode === 'forge');
    const pondPoint = g.interactables.find(it => it.id === 'pond');
    const shoreHud = g.buildHud();
    test('ferry after acceptance moves pink marker and clue to same shore', !!pondPoint
      && shoreHud.markers.some(m => m.color === '#ff9acb' && m.x === pondPoint.x && m.y === pondPoint.y)
      && shoreHud.sideGoal.includes('池塘南岸') && !!shoreHud.sideHint);
    g.debugObject('pond');
    g.closeDialogue(true);
    test('pond investigation required', g.side === 'hunt');
    const slime = g.monsters.find(m => m.kind === 'slime' && !m.dead && Math.abs(m.y - 76 * 16) < 90);
    g.killMonster(slime);
    test('pond combat restores name', g.side === 'forge');
    g.openForge();
    const lightPreview = g.forgeView();
    test('ferry light preview states exact cost, delayed reward and name consequence', lightPreview.tip.includes('格伦忘记小芦的名字')
      && lightPreview.details[0].includes('移速 +10% / 药水 ×3')
      && lightPreview.details[1].includes('守住池岸夜潮后领取')
      && lightPreview.details[1].includes('不可改铸')
      && lightPreview.rows.some(r => r.name === '月光草' && r.need === 1));
    g.forgeSel = 6;
    const stonePreview = g.forgeView();
    test('ferry stone preview states alternative delayed reward, no mutation or instant equip', stonePreview.tip.includes('保留小芦的名字')
      && stonePreview.details[0].includes('回魔 +0.4/秒 / 墨 ×8')
      && stonePreview.details[1] === lightPreview.details[1]
      && stonePreview.rows.some(r => r.name === '哥布林耳' && r.need === 2)
      && g.side === 'forge' && !g.equipment.boots && !g.equipment.amulet);
    g.debugPlay();
    const both = g.collectSave(2);
    for (const branch of ['light', 'stone']) {
      g.applySave(both);
      g.debugPlay();
      g.transact({ kind: 'story', branch });
      test(branch + ' waits for a fresh tide', g.side === branch && !g.equipment.boots && !g.equipment.amulet);
      const anchor = g.interactables.find(it => it.kind === 'anchor' && it.strongholdId === 'pond');
      const branches = g.buildHud().markers.filter(m => m.color === '#ff9acb' || m.outline === '#ff9acb');
      test(branch + ' crafted branch points to actual pond anchor, not the earlier shore', !!anchor && !!pondPoint
        && anchor.y !== pondPoint.y && branches.length === 1
        && branches[0].x === anchor.x && branches[0].y === anchor.y);
      unchanged(branch + ' choice locked', () => g.transact({ kind: 'story', branch: branch === 'light' ? 'stone' : 'light' }));
      g.debugTideNow();
      g.debugResolveTide(false);
      test(branch + ' failure keeps craft', g.side === branch && !g.tide.active);
      g.anchorRowAction('pond', 5);
      g.debugLoadSlot(2);
      test(branch + ' resumes active tide', g.side === branch && g.tide.active && g.tide.strongholdId === 'pond');
      const pending = g.collectSave(2);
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
      window['ferry_' + branch] = g.collectSave(2);

      g.applySave(pending);
      g.debugPlay();
      Object.assign(g.items, { potion: 9998, coin: 999998, ink: 999992 });
      g.debugResolveTide(true);
      const lit = branch === 'light';
      test(branch + ' caps story and tide credits before saving', g.items.coin === 999999
        && g.items.ink === (lit ? 999994 : 999999) && g.items.potion === (lit ? 9999 : 9998)
        && g.toasts.some(t => t.text.includes(lit ? '药水' : '墨') && t.text.includes('未收下')));
      const saved = JSON.parse(localStorage.getItem('pixel-isekai-save-slot-2'));
      test(branch + ' raw slot keeps capped inventory and settled quest', saved.items.potion === g.items.potion
        && saved.items.coin === g.items.coin && saved.items.ink === g.items.ink && saved.side === (lit ? 'lit' : 'engraved'));
      if (lit) {
        unchanged('full potions reject purchase', () => g.transact({ kind: 'potion' }));
        unchanged('full potions reject brewing', () => g.transact({ kind: 'brew' }));
      }
      unchanged('full coins reject sale without losing material', () => g.transact({ kind: 'sell', item: 'gel' }));
      g.occupation.restore({ ...g.strongholds, pond: { ...g.strongholds.pond, stability: 2 } });
      const gel = g.items.gel;
      g.repairStronghold('pond', true);
      test(branch + ' full inventory permits unrelated repair', g.strongholds.pond.stability === 3 && g.items.gel === gel - 1);
      unchanged(branch + ' capped rewards survive reload once', () => { g.debugLoadSlot(2); g.debugResolveTide(true); });
      if (lit) window.pendingLight = pending;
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
  // 通过源码入口检查返回对象的隔离性，生产游戏无须暴露额外调试接口。
  const { module: { quoteAction } } = await runnerImport(fileURLToPath(new URL('../src/economy/index.ts', import.meta.url)), { configFile: false });
  const snapshot = await page.evaluate(() => window.__pixelIsekai.game.economy());
  snapshot.ownedWeapons = ['apprentice_sword'];
  const forge = { kind: 'forge', id: 'iron_sword' };
  const preview = quoteAction(snapshot, forge);
  Object.assign(preview.cost, { ear: 0, gel: 0, coin: 0 });
  const second = quoteAction(structuredClone(snapshot), forge);
  check('v1.7 failed preview cannot alter the next forge price', !preview.next && !second.next
    && second.cost.ear === 3 && second.cost.gel === 2 && second.cost.coin === 2);
  Object.assign(snapshot.items, { ear: 3, gel: 2, coin: 2 });
  const paid = quoteAction(snapshot, forge);
  check('v1.7 isolated forge charges the exact recipe', paid.next?.items.ear === 0
    && paid.next.items.gel === 0 && paid.next.items.coin === 0 && snapshot.items.coin === 2);
  for (const choice of ['light', 'stone']) {
    await page.evaluate(id => {
      const g = window.__pixelIsekai.game;
      const data = window['ferry_' + id];
      g.applySave(data);
      g.hours = 22;
      g.nextTideAbs = g.nextTideAbsTime();
      g.occupation.schedule('pond', g.absTime() + 2);
      g.seenRegions.push('月影池塘');
      g.bannerT = 0;
      g.debugPlay();
      g.fadeIn = 0;
    }, choice);
    await shot('ferry-' + choice);
  }
  await checkSaveExit(page, check, shot);
}

async function checkSaveExit(page, check, shot) {
  const press = async key => {
    await page.keyboard.press(key);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.applySave(window.pendingLight);
    g.debugPlay();
    g.saveNow();
    window.restoreStorage = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw Error('quota'); };
  });
  try {
    await page.evaluate(() => window.__pixelIsekai.game.debugResolveTide(true));
    for (const key of ['Escape', 'ArrowUp', 'Enter', 'ArrowDown', 'Enter']) await press(key);
    check('v1.7 failed exit preserves unsaved ending and allows retry', await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      const old = JSON.parse(localStorage.getItem('pixel-isekai-save-slot-2'));
      return g.mode === 'pause' && g.pauseConfirm === 1 && g.saveFailed && g.side === 'lit'
        && g.equipment.boots && old.side === 'light' && !old.equipment.boots;
    }));
    await shot('save-failed-retry');
    await press('Escape');
    check('v1.7 cancel retains unsaved progress', await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      return g.mode === 'pause' && g.pauseConfirm === null && g.side === 'lit' && g.saveFailed;
    }));
    await press('Enter');
    await press('ArrowDown');
  } finally {
    await page.evaluate(() => { Storage.prototype.setItem = window.restoreStorage; delete window.restoreStorage; });
  }
  await press('Enter');
  check('v1.7 retry saves before leaving and reloads the reward once', await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return g.mode === 'title' && !g.saveFailed && g.debugLoadSlot(2) && g.side === 'lit'
      && g.equipment.boots && g.items.potion === window.pendingLight.items.potion + 3 && !g.tide.active;
  }));
  check('v1.7 failed exit leaves dungeon intact', await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugEnterDungeon();
    g.debugPause(3);
    const room = g.dungeon;
    const write = Storage.prototype.setItem;
    try {
      Storage.prototype.setItem = () => { throw Error('quota'); };
      g.backToTitle();
      return g.saveFailed && g.mode === 'pause' && g.inDungeon && room && room === g.dungeon;
    } finally { Storage.prototype.setItem = write; }
  }));
  check('v1.7 successful dungeon exit saves return coordinates before clearing the room', await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    const { x, y } = g.dungeonReturnPos;
    g.backToTitle();
    const saved = JSON.parse(localStorage.getItem('pixel-isekai-save-slot-2'));
    return g.mode === 'title' && !g.inDungeon && !g.dungeon && !g.saveFailed && saved.player.x === x && saved.player.y === y;
  }));
}

export async function checkForgeTouch(page, check, shot) {
  const box = await page.locator('#game-canvas-webgpu').boundingBox();
  const tap = async (x, y) => {
    await page.touchscreen.tap(box.x + x * box.width / 480, box.y + y * box.height / 270);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  // Previous touch test intentionally starts a jump slash and opens dialogue.
  // Return to play and let existing simulation finish the committed action;
  // an immediate debug forge would freeze the recovery and correctly reject a trade.
  await page.evaluate(() => window.__pixelIsekai.game.debugPlay());
  await page.waitForFunction(() => {
    const g = window.__pixelIsekai.game, p = g.player;
    return g.mode === 'play' && !g.pendingSkill && !g.jump && !g.dash &&
      p.attackT <= 0 && p.comboT <= 0 && p.recoverT <= 0 && p.castT <= 0;
  }, {}, { timeout: 5000 });
  await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugGiveWeapon('apprentice_sword');
    Object.assign(g.items, { gel: 2, herb: 2, coin: 4 });
    g.debugObject('anvil');
  });
  await page.waitForSelector('body[data-game-mode="forge"]');
  await tap(80, 76);
  check('touch forge shortage and no controls over panel', await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return g.forgeSel === 1 && g.forgeView().error.includes('哥布林耳') && !document.querySelector('#touch-controls').getClientRects().length;
  }));
  await shot('forge-shortage');
  await tap(310, 222);
  await tap(80, 96);
  await tap(416, 23);
  check('touch failed confirmation and cancelled preview cost nothing', await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return g.mode === 'play' && g.items.coin === 4 && g.items.gel === 2 && g.items.herb === 2;
  }));
  await page.evaluate(() => window.__pixelIsekai.game.debugObject('anvil'));
  await page.waitForSelector('body[data-game-mode="forge"]');
  await tap(80, 96);
  check('touch nine-row forge selects the visible dual-blade recipe', await page.evaluate(() => window.__pixelIsekai.game.forgeSel === 2));
  await shot('forge-compare');
  await tap(310, 222);
  await tap(310, 222);
  check('touch craft equips exactly once', await page.evaluate(() => {
    const g = window.__pixelIsekai.game;
    return g.equipment.weapon === 'gale_dualblade' && !g.items.coin && !g.items.gel && !g.items.herb &&
      g.ownedWeapons.filter(w => w === 'gale_dualblade').length === 1;
  }));
  // Same isolated touch test fixture, new rows appended below the old seven.
  await page.evaluate(() => {
    const g=window.__pixelIsekai.game;
    Object.assign(g.items,{ gel:3, herb:1, ear:1, coin:12 });
  });
  await tap(80,201);
  check('touch eighth visible recipe previews the traveler spear', await page.evaluate(() => window.__pixelIsekai.game.forgeSel === 7));
  await tap(310,222);
  await tap(80,222);
  await tap(310,222);
  check('touch ninth visible recipe upgrades the same spear once', await page.evaluate(() => {
    const g=window.__pixelIsekai.game;
    return g.forgeSel===8 && g.equipment.weapon==='traveler_spear' && g.levels.traveler_spear===1 &&
      !g.items.coin && !g.items.gel && !g.items.herb && !g.items.ear &&
      g.ownedWeapons.filter(w=>w==='traveler_spear').length===1;
  }));
}
