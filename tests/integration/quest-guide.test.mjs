import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { mainQuestTarget, mainQuestView, mainQuestGuide, anchorPatrol } = await load('quests');
const { ST } = await load('story');
const { PLACES, TILE, STRONGHOLD_BY_ID, strongholdAnchorPos } = await load('data');

const anchor = Object.freeze({ x: 70, y: 40, label: '墨锚' });
const npcs = ['mira', 'geln', 'lily', 'luna', 'aila'].map((id, i) => ({ id, x: i, y: 10 }));
function query(stage, overrides = {}) {
  const facts = Object.freeze({
    stage,
    player: { x: 0, y: 0 },
    npcs,
    monsters: [],
    captured: [],
    nearestAnchor: () => anchor,
    hasSword: false,
    hasOutfit: false,
    hasFireball: false,
    activeTide: null,
    tidesDefended: 0,
    strongholdsLost: 1,
    coin: 11,
    ink: 5,
    kills: 2,
    ...overrides,
  });
  return {
    target: mainQuestTarget(facts),
    view: mainQuestView({ ...facts, capturedCount: facts.captured.length }),
  };
}

test('公会与艾拉按身份定位，缺少目标时不借用其他 NPC', () => {
  for (const stage of [ST.WAKE, ST.REPORT]) {
    assert.deepEqual(query(stage).target, { x: 0, y: 10, label: '米拉' });
    assert.equal(query(stage, { npcs: npcs.slice(1) }).target, null);
  }
  assert.deepEqual(query(ST.AILA).target, { x: 4, y: 10, label: '艾拉' });
});

test('装备目标与清单按相同优先级消去，齐备后回公会', () => {
  const start = query(ST.GEAR);
  assert.equal(start.target.label, '铁匠·格伦');
  assert.deepEqual(start.view.lines, ['短剑→格伦（12 金）\n旧装→莉莉（8 金）', '火球→露娜（免费）']);
  assert.equal(start.view.progress, '主线 1 / 9 · 金币 11');
  assert.equal(query(ST.GEAR, { hasSword: true }).target.label, '杂货商·莉莉');
  const equipped = { hasSword: true, hasOutfit: true };
  const magic = query(ST.GEAR, equipped);
  assert.equal(magic.target.label, '学徒·露娜');
  assert.deepEqual(magic.view.lines, ['火球→露娜（免费）', '']);
  const done = query(ST.GEAR, { ...equipped, hasFireball: true });
  assert.equal(done.target.label, '米拉');
  assert.deepEqual(done.view.lines, ['行头齐了，回公会找米拉。']);
});

test('清剿指向实际最近可计数的存活魔物并显示名字，找不到时指向池岸', () => {
  const excluded = [
    { x: 1, y: 0, name: '史莱姆', dead: true },
    ...['tide', 'dungeon', 'summon', 'boss'].map(role => ({ x: 2, y: 0, name: '不可计数', role, dead: false })),
  ];
  const monsters = [...excluded, { x: 8, y: 0, name: '哥布林', dead: false }, { x: 3, y: 4, name: '史莱姆', dead: false }];
  const clear = query(ST.CLEAR, { monsters });
  assert.deepEqual(clear.target, { x: 3, y: 4, label: '史莱姆' });
  assert.match(clear.view.lines[0], /跟随金箭头.*镇东农田/);
  assert.deepEqual(query(ST.CLEAR, { monsters: [...monsters, { x: 3, y: 0, dead: false, name: '遗迹守卫', role: 'guard' }] }).target, { x: 3, y: 0, label: '遗迹守卫' });
  assert.deepEqual(query(ST.CLEAR, { monsters: monsters.map(m => m.name === '史莱姆' ? { ...m, dead: true } : m) }).target, { x: 8, y: 0, label: '哥布林' });
  assert.equal(clear.view.progress, '魔物 2/3 · 主线 3 / 9');
  assert.deepEqual(query(ST.CLEAR, { monsters: excluded }).target, {
    x: PLACES.pondShore.tx * TILE, y: PLACES.pondShore.tz * TILE, label: '月影池塘',
  });
});

const captured = Object.freeze([{ id: 'camp', lastTideAbs: 8 }, { id: 'pond', lastTideAbs: 2 }]);
const watch = (id) => ({ ...strongholdAnchorPos(STRONGHOLD_BY_ID[id]), label: '守夜' });

test('落墨与守夜在无据点时查询墨锚，夜潮进行中优先受袭点', () => {
  const ink = query(ST.ANCHORS);
  assert.deepEqual(ink.target, anchor);
  assert.match(ink.view.lines[0], /墨 5\/8/);
  assert.equal(query(ST.WATCH, { nearestAnchor: () => null }).target, null);
  assert.deepEqual(query(ST.WATCH, { captured }).target, watch('pond'));
  const active = query(ST.WATCH, { captured, activeTide: 'camp' });
  assert.deepEqual(active.target, watch('camp'));
  assert.equal(active.view.lines[0], `去${STRONGHOLD_BY_ID.camp.name}\n清完擦除团，守住墨锚。`);
  assert.equal(active.view.progress, '据点 2/4 · 守夜 0/1 · 7 / 9');
});

test('地牢先补足据点，再按历史夜潮选点，满足两个条件才指向入口中心', () => {
  const lost = query(ST.DUNGEON, { captured: captured.slice(1), tidesDefended: 1 });
  assert.deepEqual(lost.target, anchor);
  assert.match(lost.view.lines[0], /重新落墨/);
  const pending = query(ST.DUNGEON, { captured, activeTide: 'camp' });
  assert.deepEqual(pending.target, watch('pond'));
  assert.match(pending.view.lines[0], /还差一次守夜/);
  const door = { x: PLACES.dungeonDoor.tx * TILE + 8, y: PLACES.dungeonDoor.tz * TILE + 8 };
  assert.deepEqual(query(ST.DUNGEON_DOOR).target, { ...door, label: '地牢入口' });
  const ready = query(ST.DUNGEON, { captured, tidesDefended: 1 });
  assert.deepEqual(ready.target, { ...door, label: '地牢深处' });
  assert.match(ready.view.lines[1], /封印已解/);
});

test('终章选择最近裂隙，不提前声称收笔；后日谈区分丢失据点与守夜', () => {
  for (const place of [PLACES.edgeNorth, PLACES.edgeWest]) {
    const player = { x: place.tx * TILE, y: place.tz * TILE };
    const finale = query(ST.FINALE, { player });
    assert.deepEqual(finale.target, { ...player, label: '世界边缘' });
    assert.equal(finale.view.title, '第 0 笔');
    assert.equal(finale.view.progress, '终章 · 尚未收笔');
    assert.match(finale.view.lines[0], /世界裂隙.*写下第 0 笔/);
  }
  const end = query(ST.EPILOGUE, { captured, tidesDefended: 3 });
  assert.equal(end.target, null);
  assert.equal(end.view.progress, '已占 2/4 · 守夜成功 3\n丢失据点 1');
});

test('箭头按世界距离隐藏，屏幕坐标包含边界，竖屏仅为醒来和回报避让标记', () => {
  const view = { viewX: 10, viewY: 20, viewW: 400, viewH: 800, portrait: true };
  const player = { x: 4, y: 200 };
  const target = { x: 30, y: 200, label: '米拉' };
  assert.equal(mainQuestGuide(ST.GEAR, player, null, view), null);
  assert.equal(mainQuestGuide(ST.GEAR, { ...player, x: 5 }, target, view), null);
  assert.deepEqual(mainQuestGuide(ST.GEAR, player, target, view), {
    sx: 20, sy: 180, angle: 0, distTiles: 2, label: '米拉', onScreen: true,
  });
  for (const stage of [ST.WAKE, ST.REPORT]) {
    assert.equal(mainQuestGuide(stage, player, target, view), null);
    assert.equal(mainQuestGuide(stage, player, { ...target, y: 199 }, view).onScreen, false);
    const landscape = { ...view, portrait: false };
    assert.equal(mainQuestGuide(stage, player, target, landscape).onScreen, true);
    assert.equal(mainQuestGuide(stage, player, { ...target, x: 291 }, landscape).onScreen, false);
  }
});

test('目标名称和方向源于同一任务查询，购买或学习后切换到下一缺项', () => {
  const viewport = { viewX: -100, viewY: -100, viewW: 480, viewH: 270, portrait: false };
  const player = { x: 200, y: 200 };
  for (const [progress, label] of [
    [{}, '铁匠·格伦'],
    [{ hasSword: true }, '杂货商·莉莉'],
    [{ hasSword: true, hasOutfit: true }, '学徒·露娜'],
    [{ hasSword: true, hasOutfit: true, hasFireball: true }, '米拉'],
  ]) {
    const { target } = query(ST.GEAR, progress);
    const guide = mainQuestGuide(ST.GEAR, player, target, viewport);
    assert.equal(guide.label, label);
    assert.equal(guide.sx, target.x - viewport.viewX);
    assert.equal(guide.angle, Math.atan2(target.y - player.y, target.x - player.x));
    assert.equal(guide.distTiles, Math.max(1, Math.round(Math.hypot(target.x - player.x, target.y - player.y) / TILE)));
    assert.equal(mainQuestGuide(ST.GEAR, target, target, viewport), null);
  }
});

test('optional patrol identifies the real closest uncaptured anchor, then guild, without forced main guide', () => {
  const gate = strongholdAnchorPos(STRONGHOLD_BY_ID.gate);
  const mira = { x: 8, y: 9 };
  const facts = { stage: ST.EPILOGUE, epilogue: true, rewarded: false,
    captured: ['pond', 'ruins'], player: gate, mira, tidesDefended: 1, strongholdsLost: 0 };
  const active = anchorPatrol(facts);
  assert.equal(active.status, 'active');
  assert.deepEqual(active.target, { ...gate, label: STRONGHOLD_BY_ID.gate.name });
  assert.match(active.view.lines[0], /2 技能点/);
  assert.match(active.view.lines[1], /地牢门前 · 附近/);
  const full = anchorPatrol({ ...facts, captured: ['pond', 'ruins', 'gate', 'camp'] });
  assert.equal(full.status, 'ready');
  assert.deepEqual(full.target, { ...mira, label: '公会米拉' });
  assert.equal(anchorPatrol({ ...facts, rewarded: true }), null);
  assert.equal(anchorPatrol({ ...facts, stage: ST.FINALE }), null);
  assert.equal(anchorPatrol({ ...facts, epilogue: false }), null);
  assert.equal(query(ST.EPILOGUE).target, null);
  assert.equal(mainQuestGuide(ST.EPILOGUE, gate, null, { viewX: 0, viewY: 0, viewW: 480, viewH: 270, portrait: false }), null);
});

test('画术以教学记录为准，补笔与已开门不依赖占点和守夜', () => {
  const door = query(ST.DUNGEON_DOOR).target;
  for (const stage of [ST.ANCHORS, ST.WATCH]) {
    const study = query(stage, { rewriteUnlocked: false });
    assert.equal(study.target.label, '艾拉');
    assert.equal(study.view.title, '重温画术');
    const paint = query(stage, { rewriteUnlocked: true, activeTide: 'camp' });
    assert.deepEqual(paint.target, { ...door, label: '补全封条' });
    assert.match(paint.view.lines.join(''), /像素改写/);
  }
  for (const rewriteUnlocked of [false, true]) {
    const open = query(ST.DUNGEON, { rewriteUnlocked });
    assert.deepEqual(open.target, { ...door, label: '地牢深处' });
    assert.match(open.view.lines[0], /哥布林王/);
    assert.equal(query(ST.FINALE, { rewriteUnlocked }).target.label, query(ST.FINALE).target.label);
    assert.equal(query(ST.EPILOGUE, { rewriteUnlocked }).target, null);
  }
});

test('石门命令不越过艾拉，不补发奖励，不回退通关进度', async () => {
  const { createQuests } = await load('quests');
  const owner = createQuests();
  for (const stage of [ST.DUNGEON_DOOR, ST.AILA, ST.ANCHORS, ST.WATCH, ST.DUNGEON, ST.FINALE, ST.EPILOGUE]) {
    const before = { ...owner.read(), stage, kills: 3, totalKills: 15 };
    owner.restore(before);
    assert.equal(owner.paintSeal(false), false);
    assert.deepEqual(owner.read(), before);
    const ready = stage === ST.ANCHORS || stage === ST.WATCH;
    assert.equal(owner.paintSeal(true), ready);
    assert.equal(owner.paintSeal(true), false);
    assert.deepEqual(owner.read(), ready ? { ...before, stage: ST.DUNGEON } : before);
  }
});
