import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { playerHud, playerPrompt, playerInventory, drawMinimap, questDetails, drawHud, drawDungeonHud, drawEndingScreen } = await load('ui');
const { STRONGHOLDS, STRONGHOLD_BY_ID, strongholdAnchorPos, POI_BY_ID, W, H, TILE, INK_CAPTURE_COST } = await load('data');

const player = Object.freeze({
  hp: 7.1, maxHp: 10, mp: 4.9, maxMp: 8, level: 2, exp: 4, expNext: 10,
  x: 20, y: 18, attackT: 0, attackStage: 1, comboT: 0, comboNext: 0, skillCd: { fire: 1.5 },
});
const camp = STRONGHOLD_BY_ID.camp;
const cam = strongholdAnchorPos(camp);
const mapPaths={save(){},restore(){},translate(){},rotate(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},stroke(){},fill(){}};
const guide = { sx: 10, sy: 12, angle: 1, distTiles: 4, label: '米拉', onScreen: true, color: 'gold' };
const strongholds = Object.freeze(Object.fromEntries(STRONGHOLDS.map(({ id }) => [
  id, Object.freeze({ captured: false, stability: 3, anchorLevel: 1, lastTideAbs: 0 }),
])));
const forbidden = () => assert.fail('隐藏内容不应触发查询');

function hud(overrides = {}) {
  return playerHud(Object.freeze({
    player, cam, strongholds, portal: { x: 4, y: 5 }, attack: null, poiFound: {}, side: '',
    sideTarget: null, target: null,
    quest: { title: '启程', lines: ['出发'], progress: '1/2' },
    playing: true, navigation: true, touch: false, hintBarT: 0.25, bannerT: 0.1,
    currentPrompt: () => '调查', buildGuide: () => guide, sideGoal: () => '池岸',
    captured: [], nextTideAbs: 26, now: 25.75, timeLeft: 4.1, waveLeft: 2, tideExpiry: null,
    clockLabel: '01:45', regionName: '镇北', herb: 2, potions: 2, ink: 3, minimap: {},
    tidesDefended: 1, exploredRows: [], found: 0, seen: 1, regionTotal: 4,
    skillSlots: ['fire', 'rewrite', 'gust', 'crescent'],
    skillCooldown: () => 3, activeSkillUnlocked: (id) => id === 'fire', lockTarget: null,
    ...overrides,
  }));
}

test('主世界键鼠与触控 HUD 投影只读实际药水数，保留零值', () => {
  assert.equal(hud().potions, 2);
  assert.equal(hud({ potions: 1, touch: true }).potions, 1);
  assert.equal(hud({ potions: 0 }).potions, 0);
});

test('主世界与地牢的血条下方不重复显示药水余量', () => {
  const rendered = (draw, view) => {
    const rows = [];
    const ctx = {
      ...mapPaths, globalAlpha: 1, fillRect() {}, strokeRect() {}, drawImage() {}, strokeText() {},
      createLinearGradient: () => ({ addColorStop() {} }),
      measureText: text => ({ width: text.length * 8 }),
      fillText(text, x, y) { rows.push({ text, x, y, color: this.fillStyle }); },
    };
    draw(ctx, { panel: {}, portraitsHd: {}, icons: {} }, view, 0);
    return rows.filter(r => r.text.startsWith('H 药水 ×'));
  };
  const map = hud({ skillSlots: [], currentPrompt: () => null });
  const dungeon = { ...map, regionName: '腐朽地牢', roomName: '入口', boss: null };
  for (const [draw, view] of [[drawHud, map], [drawDungeonHud, dungeon]]) {
    assert.deepEqual(rendered(draw, { ...view, potions: 2 }), []);
    assert.deepEqual(rendered(draw, { ...view, potions: 0 }), []);
    assert.deepEqual(rendered(draw, { ...view, potions: 1, touch: true }), []);
  }
});

test('夜潮视口含左上、排除右下，视野外仍告警并保留探索提示', () => {
  const attack = {
    attack: 'camp', captured: ['camp'], sideGoal: forbidden,
    strongholds: { ...strongholds, camp: { ...strongholds.camp, captured: true } },
  };
  const inside = hud({ ...attack, currentPrompt: forbidden, buildGuide: forbidden });
  assert.equal(inside.defending, true);
  assert.equal(inside.prompt, null);
  assert.equal(inside.guide, null);
  assert.equal(inside.tideLine, `夜潮！${camp.name} · 5秒`);
  assert.equal(inside.strongholdLine, '擦除团剩 2 只 · 稳定 3/3');
  assert.deepEqual(inside.markers.at(-1), { x: cam.x, y: cam.y, color: '#ff5a6e', size: 4, blink: true });
  for (const outside of [{ ...cam, x: cam.x - W }, { ...cam, y: cam.y - H }]) {
    const view = hud({ ...attack, cam: outside });
    assert.equal(view.defending, false);
    assert.equal(view.tideAlert, true);
    assert.equal(view.sideGoal, '');
    assert.equal(view.prompt, '调查');
    assert.deepEqual(view.guide, guide);
  }
});

test('夜潮方位取同一红色墨锚标记，区分超时扣稳、已扣和失守，结束无提示', () => {
  const near = { ...player, x: cam.x - 3 * TILE, y: cam.y + 4 * TILE };
  const facts = { attack: 'camp', player: near };
  const risk = (additionalLoss, lost) => hud({ ...facts, tideExpiry: { additionalLoss, lost } });
  const pending = risk(1, false);
  assert.equal(pending.tideDirection, '墨锚 东北 5 格（直线）');
  assert.equal(pending.tideRisk, '超时稳定度 -1 · 清完可守住');
  assert.deepEqual(pending.markers.at(-1), { ...cam, color: '#ff5a6e', size: 4, blink: true });
  assert.equal(risk(0, false).tideRisk, '已受损 · 超时不再扣 · 守住恢复');
  assert.equal(risk(1, true).tideRisk, '超时失守 · 清完可守住');
  assert.equal(risk(0, true).tideRisk, '超时失守 · 清完可守住');
  assert.equal(hud({ ...facts, player: { ...player, ...cam }}).tideDirection, '墨锚附近');
  assert.equal(hud().tideDirection, '');
  assert.equal(hud().tideRisk, '');
});

test('夜潮额外两行在桌面与触控绘制同一实时提示，结束不留残影', () => {
  const rows = [];
  const ctx = {
    ...mapPaths, globalAlpha: 1, fillRect() {}, strokeRect() {}, drawImage() {}, strokeText() {},
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: text.length * 8 }),
    fillText(text, x, y) { rows.push({ text, x, y }); },
  };
  for (const touch of [false, true]) {
    const facts = { touch, skillSlots: [], attack: 'camp', tideExpiry: { additionalLoss: 0, lost: false } };
    const projected = hud(facts);
    drawHud(ctx, { panel: {}, portraitsHd: {}, icons: {} }, projected, 0);
    assert.equal(rows.filter(r => r.text === projected.tideDirection).length, 1);
    assert.equal(rows.filter(r => r.text === projected.tideRisk).length, 1);
    rows.length = 0;
    drawHud(ctx, { panel: {}, portraitsHd: {}, icons: {} }, hud({ touch, skillSlots: [], currentPrompt: () => null }), 0);
    assert.equal(rows.some(r => r.text === projected.tideDirection || r.text === projected.tideRisk), false);
    rows.length = 0;
  }
});

test('倒计时跨日向上取整、过期归零，据点按稳定比例再按上次夜潮时间选择', () => {
  assert.equal(hud().tideLine, '下一夜潮 02:00 · 4秒');
  assert.equal(hud({ now: 27 }).tideLine, '下一夜潮 02:00 · 0秒');
  assert.equal(hud().strongholdLine, '暂无据点 · 落墨定稿可定住一方');
  const view = (stability) => hud({
    captured: ['camp', 'pond'],
    strongholds: {
      ...strongholds,
      camp: { captured: true, stability: 3, anchorLevel: 1, lastTideAbs: 3 },
      pond: { captured: true, stability, anchorLevel: 2, lastTideAbs: 2 },
    },
  });
  assert.equal(view(4).strongholdLine, `${STRONGHOLD_BY_ID.pond.name} 稳定 4/5`);
  assert.equal(view(5).strongholdLine, `${STRONGHOLD_BY_ID.pond.name} 稳定 5/5`);
});

test('发现点区分冷却与一次性奖励，支线缺目标时不造标记，主线最后绘制', () => {
  const count = hud().markers.length;
  const view = hud({
    poiFound: {
      camp_north: { found: true, opened: true },
      stele_north: { found: true, opened: true },
    },
    side: 'hunt', sideTarget: { x: 12, y: 30 + 8 * TILE },
    target: { x: 1, y: 9 },
  });
  assert.deepEqual(view.markers.slice(count).map((m) => m.color), ['#a7e888', '#8a86a0', '#ff9acb', '#ffd45a']);
  assert.equal(view.markers.at(-2).y, 30 + 8 * TILE);
  assert.equal(view.markers.at(-1).x, 1);
  assert.equal(hud({
    side: 'forge', sideTarget: null, poiFound: { camp_north: { found: false, opened: true } },
  }).markers.length, count);
});

test('渡口支线方位和粉标取同一个实际目标，金色主线保持独立', () => {
  const goal = { x: player.x + 3 * TILE, y: player.y - 4 * TILE };
  const view = hud({ side: 'idle', sideGoal: () => '镇东北铁匠铺找格伦', sideTarget: goal,
    target: { x: player.x + 100 * TILE, y: player.y }, buildGuide: () => guide });
  assert.equal(view.sideGoal, '镇东北铁匠铺找格伦');
  assert.equal(view.sideHint, '东北 5 格');
  assert.deepEqual(view.markers.at(-2), { ...goal, color: '#ff9acb', size: 3, blink: true });
  assert.equal(view.markers.at(-1).color, '#ffd45a');
  assert.deepEqual(view.guide, guide);
  assert.equal(hud({ side: 'shore', sideTarget: player }).sideHint, '附近');
  assert.equal(hud({ side: 'shore', sideTarget: { x: player.x, y: player.y + 2 * TILE } }).sideHint, '南 2 格');
  assert.equal(hud({ sideTarget: null }).sideHint, '');
  assert.equal(hud({ side: 'idle', sideTarget: goal, sideGoal: () => '' }).sideHint, '');
  assert.equal(hud({ side: 'lit', sideTarget: null, sideGoal: forbidden }).sideHint, '');
  assert.equal(hud({ attack: 'camp', sideTarget: goal, sideGoal: forbidden, currentPrompt: forbidden, buildGuide: forbidden }).sideHint, '');
});

test('渡口落墨与主线同一锚时合并地图标记，主线不同目标仍独立', () => {
  const pond = strongholdAnchorPos(STRONGHOLD_BY_ID.pond);
  const shared = hud({ side: 'light', sideGoal: () => '落墨月影池塘岸', sideTarget: pond, target: pond });
  assert.equal(shared.sideShared, true);
  const tasks = shared.markers.filter(m => m.color === '#ffd45a' || m.color === '#ff9acb');
  assert.deepEqual(tasks, [{ ...pond, color: '#ffd45a', size: 4, blink: true, outline: '#ff9acb' }]);
  const other = hud({ side: 'light', sideGoal: () => '守住池岸下一波夜潮', sideTarget: pond, target: cam });
  assert.equal(other.sideShared, false);
  assert.deepEqual(other.markers.at(-2), { ...pond, color: '#ff9acb', size: 3, blink: true });
  assert.deepEqual(other.markers.at(-1), { ...cam, color: '#ffd45a', size: 4, blink: true });

  // 两个世界坐标即使投影到同一小地图像素，也不应视为共享任务。
  const almost = { x: pond.x + 0.01, y: pond.y + 0.01 };
  const close = hud({ side: 'stone', sideGoal: () => '落墨月影池塘岸', sideTarget: pond, target: almost });
  assert.equal(close.sideShared, false);
  assert.deepEqual(close.markers.at(-2), { ...pond, color: '#ff9acb', size: 3, blink: true });
  assert.deepEqual(close.markers.at(-1), { ...almost, color: '#ffd45a', size: 4, blink: true });
  const sideOnly = hud({ side: 'stone', sideGoal: () => '落墨月影池塘岸', sideTarget: pond });
  assert.equal(sideOnly.sideShared, false);
  assert.deepEqual(sideOnly.markers.at(-1), { ...pond, color: '#ff9acb', size: 3, blink: true });
  const shore = hud({ side: 'shore', sideGoal: () => '调查岸边', sideTarget: { x: pond.x, y: pond.y - TILE * 2 }, target: pond });
  assert.equal(shore.sideShared, false);
  assert.equal(shore.markers.at(-2).y, pond.y - TILE * 2);
});

test('探索提示、按键栏、技能冷却和连段按当前输入和战斗状态派生', () => {
  const view = hud();
  assert.deepEqual([view.hp, view.mp, view.keybarAlpha, view.showKeybar], [8, 4, 0.5, true]);
  assert.deepEqual(view.skillSlots.map(({ cd, locked }) => [cd, locked]), [[1.5, false], [0, true], [0, true]]);
  assert.deepEqual([view.brush.id, view.brush.key, view.brush.locked], ["rewrite", "F", true]);
  assert.equal(view.comboStage, -1);
  assert.equal(hud({ player: { ...player, comboT: 1 } }).comboStage, 2);
  assert.equal(hud({ player: { ...player, comboT: 1, attackT: 1 } }).comboStage, 1);
  assert.equal(hud({ touch: true }).showKeybar, false);
  assert.equal(hud({ bannerT: 0.11, buildGuide: forbidden }).guide, null);
  const paused = hud({ playing: false, currentPrompt: forbidden, buildGuide: forbidden });
  assert.deepEqual([paused.showKeybar, paused.guide, paused.prompt], [false, null, null]);
  assert.equal(hud({ lockTarget: { name: '守卫', dead: true } }).lockName, null);
});

test('墨锚按进度、占领和守卫分支显示，触屏省略交互键', () => {
  const facts = {
    point: { kind: 'anchor', id: 'anchor', strongholdId: 'camp', label: '墨锚' },
    recapture: true, canFinishFinale: false, captured: false, guards: forbidden, ink: 2, side: '', touch: false,
  };
  assert.equal(playerPrompt({ ...facts, recapture: false }), `[E] 调查 墨锚·${camp.name}`);
  assert.equal(playerPrompt({ ...facts, captured: true }), `[E] 查看墨锚 · ${camp.name}`);
  assert.equal(playerPrompt({ ...facts, guards: () => 3 }), `[E] 墨锚·${camp.name}（守卫 3）`);
  assert.equal(playerPrompt({ ...facts, guards: () => 0, touch: true }),
    `落墨定稿·${camp.name}（墨 2/${INK_CAPTURE_COST}）`);
});

test('两侧裂隙仅在终章可完成时标为开始终章，触屏不含键位，其他阶段仍调查', () => {
  for (const id of ['edge_rift_w', 'edge_rift_n']) {
    const facts = {
      point: { kind: 'object', id, label: '世界边缘裂隙' },
      recapture: true, canFinishFinale: true, captured: false, guards: forbidden, ink: 2, side: '', touch: false,
    };
    assert.equal(playerPrompt(facts), '[E] 开始终章 · 第 0 笔');
    assert.equal(playerPrompt({ ...facts, touch: true }), '开始终章 · 第 0 笔');
    assert.equal(playerPrompt({ ...facts, canFinishFinale: false }), '[E] 调查 世界边缘裂隙');
    assert.equal(playerPrompt({ ...facts, point: { ...facts.point, id: 'pond' } }), '[E] 调查 世界边缘裂隙');
  }
});

test('通关统计明确标注守夜失败而非据点丢失，保留真实数值', () => {
  const texts = [];
  const noop = () => {};
  const ctx = new Proxy({
    fillText: text => texts.push(text),
    measureText: text => ({ width: text.length * 8 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    globalAlpha: 1,
  }, { get: (obj, key) => key in obj ? obj[key] : noop });
  drawEndingScreen(ctx, { panel: {}, actors: { royal: { width: 4096, height: 4096 } } }, {
    level: 7, captured: 2, totalKills: 32, tidesDefended: 1, tidesFailed: 1,
    playTime: '59分48秒', sel: 0, touch: false,
  }, 0);
  assert.ok(texts.includes('守夜'));
  assert.ok(texts.includes('成功 1 · 失败 1'));
  assert.ok(!texts.some(text => text.includes('成功 1 · 失守 1')));
  assert.ok(texts.includes('2 / 4'));
  assert.ok(texts.includes('再翻开这页（留下）'));
  assert.ok(texts.includes('合上这页（返回）'));
});

const items = Object.freeze({ potion: 0, coin: 2, ink: 0, herb: 0, gel: 0, ear: 0, scroll: 1, crown: 0 });
function inventory(overrides = {}) {
  const points = overrides.skillPoints ?? 1;
  return playerInventory(Object.freeze({
    player, items, outfit: 'civil', hasOutfit: false, weapon: null, nextOwned: false,
    nextWeapon: { name: '铁剑', price: 20, speed: 1, crit: 0.1, atkBonus: 3 },
    nextSwordDamage: 12, nextPurchase: null,
    equipment: { sword: false, amulet: false, boots: false },
    skillSlots: Object.freeze(['fire']), skillPoints: points,
    skill: (key) => ({ rank: key === 'step' ? 3 : 1, locked: key === 'rewrite', maxRank: 3, points }),
    skillRank: () => 1, skillCooldown: () => 2.25, swordDamage: 10, fireLearned: true, fireballDamage: 12,
    rewriteUnlocked: false, rewriteBarrierDur: 1, rewriteStunDur: 2, panelTab: 0, touch: false,
    mpRegenRate: 1.2, side: '', kills: 5, skillSel: 0, panelMsg: null, heroCell: 3, captured: 1,
    ...overrides,
  }));
}

test('行囊隐藏零库存，卷轴提示随页签、设备与持有情况变化', () => {
  const view = inventory();
  assert.deepEqual(view.items.map((it) => it.name), ['金币', '旧卷轴']);
  assert.equal(view.readHint, '旧卷轴：按 R 展开阅读（第 0 笔的线索 · 无消耗）');
  assert.equal(inventory({ touch: true }).readHint, '选中旧卷轴后点阅读（无消耗）');
  assert.equal(inventory({ panelTab: 1 }).readHint, null);
  assert.equal(inventory({ items: { ...items, scroll: 0 } }).readHint, '行商可买卖药水与素材 · 墨用于落墨定稿与加固墨锚');
  assert.equal(view.equips[0].name, '未持武器');
  const weapon = { name: '短剑', icon: 4, speed: 1, crit: 0, atkBonus: 1 };
  assert.equal(inventory({ weapon }).equips[0].name, '短剑  →  铁剑 · 20 金购入');
  assert.equal(inventory({ weapon, nextOwned: true }).equips[0].name, '短剑  →  铁剑 · 切换');
  assert.equal(inventory({ hasOutfit: true }).items[1].name, '旧冒险装（已收纳）');
});

test('装备页展示真实基础伤害和交易报价，切换持有武器不显示购买缺口', () => {
  const weapon = { name: '学徒短剑', icon: 4, speed: 1, crit: 0.1, atkBonus: 2 };
  const nextWeapon = { name: '疾风双刃', price: 24, speed: 1.28, crit: 0.22, atkBonus: 3 };
  const facts = { weapon, nextWeapon, swordDamage: 6, nextSwordDamage: 7, panelTab: 2 };
  const short = inventory({ ...facts, items: { ...items, coin: 20 }, nextPurchase: { error: '缺 金币4', remainingCoins: null } });
  assert.deepEqual(short.weaponBudget, { coin: 20, purchase: { error: '缺 金币4', remainingCoins: null } });
  assert.equal(short.equips[0].desc, '基础伤害 6→7 · 攻速 ×1→×1.28 · 暴击 10→22%');
  const exact = inventory({ ...facts, items: { ...items, coin: 24 }, nextPurchase: { error: '', remainingCoins: 0 } });
  assert.deepEqual(exact.weaponBudget, { coin: 24, purchase: { error: '', remainingCoins: 0 } });
  const reserve = inventory({ ...facts, items: { ...items, coin: 24 }, nextPurchase: { error: '需留 8 金币置办行头', remainingCoins: null } });
  assert.equal(reserve.weaponBudget.purchase.error, '需留 8 金币置办行头');
  const owned = inventory({ ...facts, items: { ...items, coin: 0 }, nextOwned: true });
  assert.deepEqual(owned.weaponBudget, { coin: 0, purchase: null });
  assert.match(owned.equips[0].name, /切换/);
});

test('技能行保留装备槽和伤害文案，锁定、满级或无点数时不可升级', () => {
  const { skills, hero, brush } = inventory();
  const fire = skills.find((row) => row.id === 'fire');
  const rewrite = skills.find((row) => row.id === 'rewrite');
  assert.deepEqual([fire.equippedSlot, fire.canUpgrade], [0, true]);
  assert.equal(fire.desc, '命中 12 伤害（每级 +2）· 自动追踪锁定目标 · 冷却 2.3s');
  assert.equal(rewrite,undefined);
  assert.equal(brush.learned,false);
  assert.ok(skills.every(row=>row.id!=='rewrite'));
  assert.equal(skills.find(s=>s.name==='疾风步·轻身').canUpgrade, false);
  for(const id of ['parry','dodge']) assert.equal(skills.find(s=>s.id===id).canUpgrade,true);
  assert.ok(inventory({ skillPoints: 0 }).skills.every((row) => !row.canUpgrade));
  assert.deepEqual([hero.hp, hero.mp, hero.kills, hero.actor], [8, 4, 5, 3]);
});

test('optional patrol marker is distinct from main quest and independent of ferry marker', () => {
  const target = { x: 124, y: 288 };
  const optional = hud({ patrolTarget: target, sideTarget: null });
  assert.equal(optional.markers.filter(m => m.color === '#a7e888').length, 1);
  assert.deepEqual(optional.markers.at(-1), { ...target, color: '#a7e888', size: 4, blink: true });
  assert.ok(!optional.markers.some(m => m.color === '#ffd45a' && m.x === target.x && m.y === target.y));
  assert.equal(hud().markers.filter(m => m.color === '#a7e888').length, 0);
});

test('后日谈已发现未完成地点：只显示可选最近目标，已使用可重复点不入列，完成立即更新', () => {
  const def=POI_BY_ID.stele_west;
  const pos={ x:(def.tx+0.5)*TILE, y:(def.tz+0.5)*TILE };
  const poiFound={
    stele_west:{found:true,opened:false},
    camp_north:{found:true,opened:true},
    chest_west:{found:false,opened:false},
    fishing_creek:{found:false,opened:true}
  };
  const facts={epilogue:true,poiFound,player:{...player,x:pos.x+4*TILE,y:pos.y},side:'lit'};
  const first=hud(facts);
  assert.deepEqual(first.knownPoi,{count:1,name:'断碑·溪畔',direction:'西 4 格（直线）'});
  assert.ok(first.markers.some(m=>m.x===pos.x&&m.y===pos.y&&m.color==='#ffd45a'));
  const near=hud({...facts,player:{...player,...pos}});
  assert.equal(near.knownPoi.direction,'附近');
  const two={...poiFound,chest_west:{found:true,opened:false}};
  const chest=POI_BY_ID.chest_west, chestPos={x:(chest.tx+0.5)*TILE,y:(chest.tz+0.5)*TILE};
  assert.deepEqual(hud({...facts,poiFound:two,player:{...player,...chestPos}}).knownPoi,{count:2,name:'藤蔓宝箱·溪畔',direction:'附近'});
  assert.equal(hud({...facts,poiFound:two,player:{...player,x:(pos.x+chestPos.x)/2,y:(pos.y+chestPos.y)/2}}).knownPoi.name,'断碑·溪畔');
  assert.equal(hud({...facts,poiFound:{...two,stele_west:{found:true,opened:true}}}).knownPoi.name,'藤蔓宝箱·溪畔');
  assert.equal(hud({...facts,poiFound:{...poiFound,stele_west:{found:true,opened:true}}}).knownPoi,null);
  for (const gate of [{epilogue:false},{playing:false},{attack:'camp'},{patrolTarget:{x:1,y:1}},{target:{x:1,y:1}}]) {
    assert.equal(hud({...facts,...gate}).knownPoi,null);
  }
  assert.deepEqual(hud({...facts,touch:true}).knownPoi,first.knownPoi);
});
test('桌面/触控用同一可选待访事实；2像素已知点不被白高光覆盖', () => {
  const rows=[], rects=[];
  const ctx={...mapPaths,globalAlpha:1,fillRect(x,y,w,h){rects.push({x,y,w,h,color:this.fillStyle})},strokeRect(){},drawImage(){},strokeText(){},
    createLinearGradient:()=>({addColorStop(){}}),measureText:text=>({width:[...text].length*8}),fillText(text){rows.push(text)}};
  for(const touch of [false,true]) {
    const data=hud({epilogue:true,touch,side:'lit',skillSlots:[],currentPrompt:()=>null,
      poiFound:{stele_west:{found:true,opened:false},camp_north:{found:true,opened:true}}});
    drawHud(ctx,{panel:{},portraitsHd:{},icons:{}},data,0);
    assert.ok(!rows.join('').includes('可选待访'));
    assert.ok(!rows.includes(data.regionName));
    drawMinimap(ctx,data,0,0,320,0,true);
    rows.push(...questDetails(data));
    assert.ok(rows.join('').includes('可选待访 1 处'));
    assert.ok(rows.join('').includes('断碑·溪畔'));
    assert.ok(rows.join('').includes('（直线）'));
    for(const color of ['#ffd45a','#a7e888']){
      const idx=rects.findIndex(r=>r.color===color&&r.w===2&&r.h===2);
      assert.ok(idx>=0);
      const mark=rects[idx];assert.ok(!rects.slice(idx+1).some(r=>r.x===mark.x&&r.y===mark.y&&r.w===2&&r.h===2&&r.color==='rgba(255,255,255,0.85)'));
    }
    rows.length=0;rects.length=0;
    drawHud(ctx,{panel:{},portraitsHd:{},icons:{}},hud({epilogue:true,touch,skillSlots:[],currentPrompt:()=>null}),0);
    assert.ok(!rows.join('').includes('可选待访'));
    rows.length=0;rects.length=0;
  }
});

test('哥布林耳按两份配方合计提示缺口，仅判断耳数量，零库存隐藏', () => {
  const card = ear => inventory({ items: { ...items, ear, gel: 0, coin: 0 } })
    .grid.find(item => item.name === '哥布林耳');
  assert.equal(card(0), undefined);
  assert.match(card(3).desc, /锻铁剑需 3 耳，刻名碑需 2 耳/);
  assert.match(card(4).desc, /还差 1 耳/);
  for (const count of [5, 6]) {
    assert.match(card(count).desc, /所需的耳已备齐/);
    assert.doesNotMatch(card(count).desc, /可以锻造|还差/);
  }
});

test('已持有铁剑或渡口已选分支时，材料提示不再重复预留', () => {
  const text = (side, ownsIronSword) => inventory({ side, ownsIronSword, items:{ ...items, ear:1 } })
    .grid.find(item => item.name === '哥布林耳').desc;
  assert.match(text('forge',true), /刻名碑需 2 耳\n还差 1 耳/);
  for (const side of ['stone','light','lit','engraved']) {
    assert.doesNotMatch(text(side,true), /刻名碑|锻铁剑|还差/);
    assert.match(text(side,false), /锻铁剑需 3 耳\n还差 2 耳/);
  }
});

test('后日谈未落笔时星门方向与巡守共存，不接管主线箭头或夜潮',()=>{
  const portal={x:player.x+TILE*3,y:player.y-TILE*3};
  const patrolTarget={x:900,y:700};
  const facts={portal,epilogue:true,valleyPending:true,patrolTarget,buildGuide:()=>null};
  for(const touch of [true,false]){
    const view=hud({...facts,touch});
    assert.equal(view.valleyDirection,'东北 4 格');
    assert.equal(view.guide,null);
    assert.equal(view.markers.filter(m=>m.x===portal.x&&m.y===portal.y&&m.size===4).length,1);
    assert.ok(view.markers.some(m=>m.x===900&&m.y===700&&m.color==='#a7e888'));
  }
  assert.equal(hud({...facts,player:{...player,...portal}}).valleyDirection,'附近');
  assert.equal(hud({...facts,patrolTarget:null}).valleyDirection,'东北 4 格');
  for(const gate of [{epilogue:false},{valleyPending:false},{playing:false},{attack:'camp'},{target:portal}]){
    const view=hud({...facts,...gate});
    assert.equal(view.valleyDirection,undefined);
    assert.equal(view.markers[0].size,2);
  }
});

test('触控星门和待访提示同在任务详情，局部地图和大地图使用同一数据',()=>{
  const data=hud({epilogue:true,valleyPending:true,touch:true,side:'lit',skillSlots:[],currentPrompt:()=>null,
    portal:{x:3000,y:3000},poiFound:{stele_west:{found:true,opened:false}}});
  const rows=questDetails(data);
  assert.ok(rows.includes('断碑·溪畔'));
  assert.match(rows.at(-1),/^第二章 星门 东南 \d{3} 格$/);
  const images=[];
  const ctx={...mapPaths,fillRect(){},strokeRect(){},drawImage(...args){images.push(args.slice(1,5))}};
  for(const full of [false,true]) drawMinimap(ctx,{...data,minimap:{width:320,height:320},
    playerX:2560,playerY:2560,worldSize:5120},0,0,82,0,full);
  assert.deepEqual(images,[[136,136,48,48],[0,0,320,320]]);
});

test('清剿目标独立于闲置提示，暂停和章节横幅仍抑制引导',()=>{
  const active={navigation:false,trackTarget:true};
  assert.equal(hud(active).guide,guide);
  assert.equal(hud({...active,playing:false}).guide,null);
  assert.equal(hud({...active,bannerT:1}).guide,null);
  assert.equal(hud({navigation:false}).guide,null);
});

test('地图朝向沿用角色角度，屏外只追踪当前任务，大地图拖动不伪造玩家位置',()=>{
  const angles=[], crops=[];
  const ctx={...mapPaths,fillRect(){},strokeRect(){},rotate(angle){angles.push(angle)},
    drawImage(...args){crops.push(args.slice(1,5))}};
  const data={...hud(),heading:Math.PI/4,worldSize:6144,playerX:3072,playerY:3072,
    minimap:{width:1536,height:1536},fog:{width:48,height:48},exploreGrid:24,
    markers:[{x:5120,y:3072,blink:true,color:'#ffd45a'},{x:5120,y:3100,color:'#ffd45a',size:2}]};
  drawMinimap(ctx,data,0,0,86,0,false);
  assert.deepEqual(angles,[0,Math.PI/4]);
  assert.deepEqual(crops,[[672,672,192,192],[21,21,6,6]]);
  angles.length=0;crops.length=0;
  drawMinimap(ctx,data,0,0,640,0,true,{x:0,y:0,zoom:8});
  assert.deepEqual(angles,[]);
  assert.deepEqual(crops,[[0,0,192,192],[0,0,6,6]]);
});
