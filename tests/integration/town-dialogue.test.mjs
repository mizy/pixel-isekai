import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { createStoryFixture } = await load('story');
const { createQuestFixture } = await load('quests');

const { planTownDialogue } = await load('dialogue');
const { ST } = await load('story');
const { createProgression } = await load('progression');
const { defaultSave, normalizeSave } = await load('saves');
const { createSettlements } = (await runnerImport(resolve('src/application/settlements/settle.ts'), { configFile: false })).module;
const { createTownDialogue } = (
  await runnerImport(resolve('src/application/sessions/townDialogue.ts'), { configFile: false })
).module;

function talk(id, changes = {}) {
  return planTownDialogue(id, Object.freeze({
    stage: ST.GEAR, kills: 0, epilogue: false, anchorPatrolRewarded: false, firstPageFinalized: false,
    fireLearned: false, rewriteUnlocked: false, captured: 0,
    coin: 20, reserve: 20, gearStatus: '缺短剑', hasSword: false, swordPrice: 12,
    hasOutfit: false, outfitPrice: 8, side: 'idle', sideGoal: '', ...changes,
  }));
}

test('garden content explains touch controls and that an optional appointment need not require leaving the garden', () => {
  const vera = talk('vera');
  assert.equal(vera.after, null);
  assert.match(vera.lines.join(''), /东门靠土路.*南门在篱笆中段.*点交互键.*白天也能采/);
  assert.match(vera.lines.join(''), /留在园边等也可以.*不必特意走远/);
  const nico = talk('nico');
  assert.equal(nico.after, null);
  assert.match(nico.lines.join(''), /根留点空隙.*新叶长出来/);
  assert.doesNotMatch(nico.lines.join(''), /刷新/);
});

test('Mira distinguishes registration, exact reserve, shortfall and active commission', () => {
  const intro = talk('mira', { stage: ST.WAKE });
  assert.equal(intro.after, 'register');
  assert.equal(intro.lines.length, 5);
  assert.match(intro.lines[0], /印泥/);
  assert.match(intro.lines[2], /二十枚铜币.*短剑十二.*八枚/);
  const exact = talk('mira');
  assert.equal(exact.after, null);
  assert.equal(exact.lines[1], '缺短剑');
  const short = talk('mira', { coin: 19 });
  assert.equal(short.after, 'coverGap');
  assert.deepEqual(short.lines.slice(1), exact.lines.slice(1));
  const report = talk('mira', { stage: ST.REPORT });
  assert.equal(report.after, 'startClear');
  assert.match(report.lines[1], /镇东农田.*三只史莱姆/);
  const active = talk('mira', { stage: ST.CLEAR, kills: 2 });
  assert.equal(active.after, null);
  assert.match(active.lines[0], /还差1只/);
  assert.equal(talk('mira',{stage:ST.CLEAR,kills:3}).after,'settleClear');
});

test('sales require registration and enough coins, existing gear changes the destination', () => {
  for (const [id, price, action] of [['geln', 12, 'buySword'], ['lily', 8, 'buyOutfit']]) {
    assert.equal(talk(id, { stage: ST.WAKE }).after, null);
    assert.equal(talk(id, { coin: price - 1 }).after, null);
    assert.equal(talk(id, { coin: price }).after, action);
  }
  assert.deepEqual(talk('lily', { hasOutfit: true }), { kind: 'shop', shop: 'lily' });
  assert.equal(talk('geln', { hasSword: true }).after, 'forge');
});

test('Geln only offers the side quest once and respects both endings', () => {
  const armed = { stage: ST.CLEAR, hasSword: true, sideGoal: '找名钉' };
  assert.equal(talk('geln', armed).after, 'acceptAndForge');
  assert.equal(talk('geln', { ...armed, hasSword: false }).after, 'buySword');
  for (const [side, text] of [['lit', /想不起她的名字/], ['engraved', /小芦。今天一睁眼/]]) {
    const plan = talk('geln', { ...armed, side });
    assert.equal(plan.after, 'forge');
    assert.match(plan.lines[0], text);
    assert.match(plan.lines[1], /铜币买.*魔物.*强化/);
    assert.doesNotMatch(plan.lines[1], /锻造|打造/);
  }
});

test('Aila grants rewrite at one stage and reports current progress afterwards', () => {
  assert.equal(talk('aila', { stage: ST.DUNGEON_DOOR }).after, null);
  const meeting = talk('aila', { stage: ST.AILA });
  assert.match(meeting.lines.join(''),/地图.*山脊.*墨锚.*封条/);
  assert.equal(meeting.after, 'unlockRewrite');
  assert.match(meeting.lines.at(-1), /卷轴和墨/);
  assert.doesNotMatch(meeting.lines.join(''),/480|重置|画布|像素/);
  assert.doesNotMatch(meeting.lines.join(''), /按 L/);
  for (const [stage, hint] of [[ST.ANCHORS, /占下两处/], [ST.DUNGEON, /哥布林王/]]) {
    const plan = talk('aila', { stage, captured: 2 });
    assert.equal(plan.after, null);
    assert.match(plan.lines[0], hint);
    assert.equal(plan.lines[1], '当前：已占据点 2/4。');
  }
  assert.match(talk('aila', { stage: ST.FINALE }).lines[1], /第 0 笔/);
});

test('optional lines append in story order without leaking into later calls', () => {
  assert.equal(talk('luna', { stage: ST.WAKE }).after, null);
  assert.equal(talk('luna').after, 'learnFire');
  const lesson = talk('luna', { fireLearned: true, rewriteUnlocked: true, epilogue: true });
  assert.equal(lesson.after, null);
  assert.match(lesson.lines[2], /像素改写/);
  assert.match(lesson.lines[2], /点画笔或按 F/);
  assert.doesNotMatch(lesson.lines[2], /按 L/);
  assert.match(lesson.lines[3], /老师让我/);
  assert.equal(talk('luna', { fireLearned: true }).lines.length, 2);
  const soup = talk('rosa', { firstPageFinalized: true, epilogue: true });
  assert.equal(soup.after, 'restore');
  assert.match(soup.lines[2], /昨晚我梦见/);
  assert.match(soup.lines[3], /多放了一撮盐/);
  for (const id of ['roland', 'vera', 'ranger', 'tom', 'pip', 'nico', 'bain']) {
    const base = talk(id);
    const ending = talk(id, { epilogue: true });
    assert.equal(ending.after, null);
    assert.deepEqual(ending.lines.slice(0, -1), base.lines);
  }
  assert.deepEqual(talk('unknown'), { kind: 'say', lines: ['……（对方朝你点了点头）'], after: null });
});

function scene(stage, coin = 20, commit = createSettlements().commit) {
  const events = [];
  const progress = createQuestFixture();
  Object.assign(progress.quest, { stage, kills: 2 });
  const session = {
    ...progress, ...createStoryFixture(), items: { coin }, equipment: { sword: false },
    heroPortrait: () => 'hero', gearStatusLine: () => '缺短剑', economy: () => ({ reserve: 20 }),
    side: 'idle', sideGoal: () => '', hasAdventurerOutfit: () => true,
    progression: createProgression(), capturedStrongholds: () => [],
    say: (name, portrait, lines, finish) => events.push({ name, portrait, lines, finish }),
    openShop: id => events.push(id),
    buySwordFromGeln: () => events.push('buy'),
    grantReward: reward => events.push(reward),
    inventory: { grant: reward => events.push(reward) },
    addToast() {}, burst() {}, audio: { play() {} }, saveNow: () => events.push('save'),
  };
  const { openNpcDialogue } = createTownDialogue(session, commit);
  return { session, events, open: id => openNpcDialogue({ id, name: 'NPC', portrait: 'face', x: 3, y: 4 }) };
}

test('application opens shops immediately, defers purchases and never buys on refusal', () => {
  const { open, events, session } = scene(ST.GEAR, 11);
  open('balo');
  open('lily');
  assert.deepEqual(events, ['balo', 'lily']);
  open('geln');
  assert.equal(events[2].finish, undefined);
  session.items.coin++;
  open('geln');
  assert.equal(events.length, 4);
  assert.equal(events[3].name, 'NPC');
  assert.equal(events[3].portrait, 'face');
  events[3].finish();
  assert.equal(events[4], 'buy');
});

test('Mira settles only after speech and uses the current balance for the top-up', () => {
  const { open, events, session } = scene(ST.WAKE, 0);
  open('mira');
  assert.equal(events.length, 1);
  assert.equal(session.quest.stage, ST.WAKE);
  events[0].finish();
  assert.equal(session.quest.stage, ST.GEAR);
  assert.deepEqual(events.slice(1), [{ coin: 20 }, 'save']);
  session.items.coin = 7;
  open('mira');
  assert.equal(events.length, 4);
  session.items.coin = 9;
  events[3].finish();
  assert.deepEqual(events.slice(4), [{ coin: 11 }, 'save']);
  session.quest.stage = ST.REPORT;
  open('mira');
  assert.equal(session.quest.kills, 2);
  events[6].finish();
  assert.deepEqual(session.quest, {
    stage: ST.CLEAR, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false,
  });
  assert.deepEqual(events.slice(7), [{ potion: 1 }, 'save']);
});

test('Mira offers the voluntary four-anchor patrol only in epilogue, ready reward is explicit', () => {
  const active = talk('mira', { stage: ST.EPILOGUE, epilogue: true, captured: 2 });
  assert.equal(active.after, null);
  assert.match(active.lines.join(''), /2\/4.*2 技能点/);
  assert.match(active.lines.join(''), /第二页.*星界传送门/);
  assert.equal(talk('mira', { stage: ST.FINALE, captured: 4 }).after, null);
  assert.equal(talk('mira', { stage: ST.EPILOGUE, epilogue: true, captured: 4 }).after, 'claimAnchorPatrol');
  assert.equal(talk('mira', { stage: ST.EPILOGUE, epilogue: true, captured: 4, anchorPatrolRewarded: true }).after, null);
});

test('patrol reward rechecks loss before dialogue settles, then commits two points and flag once', () => {
  const { open, events, session } = scene(ST.EPILOGUE);
  session.story.enterEpilogue();
  let owned = ['camp', 'gate', 'pond', 'ruins'];
  session.capturedStrongholds = () => owned;
  open('mira');
  const claim = events.at(-1).finish;
  owned = owned.slice(0, 3);
  claim();
  assert.equal(session.progression.read().skillPoints, 0);
  assert.equal(session.flags.anchorPatrolRewarded, false);
  assert.equal(events.filter(e => e === 'save').length, 0);
  owned = ['camp', 'gate', 'pond', 'ruins'];
  open('mira');
  const finish = events.at(-1).finish;
  finish();
  finish();
  assert.equal(session.progression.read().skillPoints, 2);
  assert.equal(session.flags.anchorPatrolRewarded, true);
  assert.equal(events.filter(e => e === 'save').length, 1);
  const save = defaultSave();
  save.flags = { ...session.flags };
  save.skillPoints = session.progression.read().skillPoints;
  const roundTrip = normalizeSave(JSON.parse(JSON.stringify(save)));
  assert.equal(roundTrip.flags.anchorPatrolRewarded, true);
  assert.equal(roundTrip.skillPoints, 2);
  const restored = scene(ST.EPILOGUE);
  restored.session.story.restore(roundTrip.flags);
  restored.session.capturedStrongholds = () => owned;
  restored.session.progression.restore({ ...restored.session.progression.read(), skillPoints: roundTrip.skillPoints });
  restored.open('mira');
  const oldOrder=restored.events.at(-1);
  assert.match(oldOrder.lines.join(''),/旧营地/);
  oldOrder.finish();
  oldOrder.finish();
  assert.equal(restored.session.quest.errands.mira_old_order,'inspect');
  assert.equal(restored.events.filter(e=>e==='save').length,1);
  restored.open('mira');
  assert.equal(restored.events.at(-1).finish, undefined);
  assert.equal(restored.session.progression.read().skillPoints, 2);
  delete save.flags.anchorPatrolRewarded;
  assert.equal(normalizeSave(save).flags.anchorPatrolRewarded, false);
});

test('patrol transaction refuses a full points balance and rolls both owners back on a failed settlement', () => {
  const full = scene(ST.EPILOGUE);
  full.session.story.enterEpilogue();
  full.session.capturedStrongholds = () => ['camp', 'gate', 'pond', 'ruins'];
  full.session.progression.grantPoints(998);
  full.open('mira');
  full.events.at(-1).finish();
  assert.equal(full.session.flags.anchorPatrolRewarded, false);
  assert.equal(full.session.progression.read().skillPoints, 998);
  assert.equal(full.events.filter(e => e === 'save').length, 0);
  const { commit } = createSettlements();
  const failure = scene(ST.EPILOGUE, 20, changes => commit([...changes, {
    valid: () => true, apply() { throw new Error('settlement failure'); }, rollback() {},
  }]));
  failure.session.story.enterEpilogue();
  failure.session.capturedStrongholds = () => ['camp', 'gate', 'pond', 'ruins'];
  failure.open('mira');
  assert.throws(() => failure.events.at(-1).finish(), /settlement failure/);
  assert.equal(failure.session.progression.read().skillPoints, 0);
  assert.equal(failure.session.flags.anchorPatrolRewarded, false);
  assert.equal(failure.events.filter(e => e === 'save').length, 0);
});

test('Pip remembers the old boat differently only after the actual pond outcome, with no new settlement', ()=>{
  const before=talk('pip',{side:'idle'}),light=talk('pip',{side:'lit'}),memory=talk('pip',{side:'engraved'});
  assert.doesNotMatch(before.lines.join(''),/旧渡船|小芦|碗热汤/);
  for(const state of ['shore','hunt','forge','light','stone'])assert.deepEqual(talk('pip',{side:state}),before);
  assert.deepEqual(light.lines.slice(0,before.lines.length),before.lines);assert.deepEqual(memory.lines.slice(0,before.lines.length),before.lines);
  assert.match(light.lines.join(''),/旧渡船.*叫不出她的名字.*碗热汤/);
  assert.doesNotMatch(light.lines.join(''),/小芦/);
  assert.match(memory.lines.join(''),/旧渡船.*小芦.*岸上还黑.*碗热汤/);
  assert.equal(light.after,null);assert.equal(memory.after,null);
});
