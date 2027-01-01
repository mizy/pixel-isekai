import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createDrops } = await load('loot');
const { createQuests, createQuestFixture } = await load('quests');
const { createStory, createStoryFixture, ST } = await load('story');
const { defaultSave, parseSaveJson } = await load('saves');
const { createStrongholds } = (
  await runnerImport(resolve('src/application/sessions/strongholds.ts'), { configFile: false })
).module;
const { createSettlements } = (await runnerImport(resolve('src/application/settlements/settle.ts'), { configFile: false })).module;
const { createTownDialogue } = (
  await runnerImport(resolve('src/application/sessions/townDialogue.ts'), { configFile: false })
).module;

function run() {
  const quests = createQuests();
  const story = createStory();
  return {
    quests, story,
    get quest() { return quests.read(); },
    get flags() { return story.read(); },
  };
}

test('runs isolate frozen snapshots, restore by value and reset every narrative field', () => {
  const a = run(), b = run();
  const save = defaultSave(0);
  assert.deepEqual(a.quest, save.quest);
  assert.deepEqual(a.flags, save.flags);
  const quest = a.quest, flags = a.flags;
  assert.throws(() => { quest.stage = ST.FINALE; }, TypeError);
  assert.throws(() => { flags.bossDefeated = true; }, TypeError);
  assert.throws(() => { a.quest = {}; }, TypeError);
  assert.throws(() => { a.flags = {}; }, TypeError);
  a.quests.usePortal();
  a.quests.gatherHerbs(2);
  a.quests.touchEdge();
  a.story.seeEnding();
  a.story.learnFire();
  assert.deepEqual(b.quest, quest);
  assert.deepEqual(b.flags, flags);
  assert.equal(a.quest.herbsPicked, 2);
  assert.equal(a.quest.edgeTouched, 1);
  assert.equal(a.quest.portalUsed, true);
  assert.equal(a.flags.firstPageFinalized && a.flags.endingSeen, true);
  a.quests.reset();
  a.story.reset();
  assert.deepEqual(a.quest, quest);
  assert.deepEqual(a.flags, flags);
});

test('Mira commits once per dialogue and clear rewards survive a save round trip without replay', () => {
  const session = run();
  const { quests, story } = session;
  const rewards = [];
  let finish;
  Object.assign(session, {
    say: (_name, _portrait, _lines, done) => { finish = done; },
    grantReward: reward => rewards.push(reward),
    gearStatusLine: () => '', economy: () => ({ reserve: 0 }),
    items: { coin: 20 }, equipment: { sword: true }, side: 'idle',
    addToast() {}, burst() {}, audio: { play() {} }, saveNow() {},
  });
  const { openNpcDialogue } = createTownDialogue(session, createSettlements().commit);
  openNpcDialogue({ id: 'mira' });
  assert.equal(session.quest.stage, ST.WAKE);
  assert.equal(quests.startClear(), false);
  finish();
  finish();
  assert.deepEqual(rewards, [{ coin: 20 }]);
  const facts = { sword: true, outfit: true, fireLearned: false, captured: 0, bossDefeated: false };
  assert.deepEqual(quests.reconcile(facts), []);
  story.learnFire();
  assert.deepEqual(quests.reconcile({ ...facts, fireLearned: session.flags.fireLearned }), [ST.REPORT]);
  openNpcDialogue({ id: 'mira' });
  finish();
  finish();
  assert.deepEqual(rewards, [{ coin: 20 }, { potion: 1 }]);
  assert.equal(quests.defeat('normal', true), null);
  assert.equal(quests.defeat('summon', false), null);
  assert.equal(session.quest.kills, 0);
  assert.equal(session.quest.totalKills, 2);
  assert.deepEqual(quests.defeat('guard', false), { kills: 1, reward: null });
  assert.deepEqual(quests.defeat('normal', false), { kills: 2, reward: null });
  assert.equal(quests.settleClear(),null);
  assert.deepEqual(quests.defeat('normal', false), { kills: 3, reward:null });
  assert.equal(quests.defeat('normal',false),null);
  assert.equal(session.quest.stage,ST.CLEAR);
  const pending=parseSaveJson(JSON.stringify({...defaultSave(0),quest:session.quest,flags:session.flags}),0);
  assert.equal(pending.ok,true);
  quests.restore(pending.data.quest);
  openNpcDialogue({id:'mira'});
  assert.deepEqual(rewards,[{coin:20},{potion:1}]);
  finish();
  finish();
  assert.deepEqual(rewards,[{coin:20},{potion:1},{coin:20,ink:10}]);
  assert.equal(quests.settleClear(),null);
  const saved = { ...defaultSave(0), quest: session.quest, flags: session.flags };
  const parsed = parseSaveJson(JSON.stringify(saved), 0);
  assert.equal(parsed.ok, true);
  const loaded = run();
  loaded.quests.restore(parsed.data.quest);
  loaded.story.restore(parsed.data.flags);
  parsed.data.quest.stage = ST.CLEAR;
  parsed.data.flags.fireLearned = false;
  assert.equal(loaded.flags.fireLearned, true);
  assert.equal(loaded.quest.stage, ST.DUNGEON_DOOR);
  assert.equal(loaded.quests.defeat('guard', false), null);
  assert.equal(loaded.quest.kills, 3);
  assert.equal(loaded.quests.investigateDoor(), true);
  assert.equal(loaded.quests.investigateDoor(), false);
});

test('two anchors unlock dungeon directly, silent restore does not repeat feedback or boss rewards', () => {
  const session = run();
  const { quests, story } = session;
  const effects = [];
  let captured = 1;
  Object.assign(session, {
    capturedStrongholds: () => Array(captured), equipment: { sword: false },
    addToast: text => effects.push(text), audio: { play: key => effects.push(key) },
  });
  const { reconcileProgress } = createStrongholds(session);
  assert.equal(quests.acceptAnchors(), false);
  quests.restore({ ...session.quest, stage: ST.AILA });
  assert.equal(quests.acceptAnchors(), true);
  reconcileProgress();
  assert.equal(session.quest.stage, ST.ANCHORS);
  assert.equal(quests.enterEpilogue(), null);
  assert.deepEqual(effects, []);
  captured = 2;
  reconcileProgress();
  assert.equal(session.quest.stage, ST.DUNGEON);
  assert.match(effects[0], /地牢封印/);
  assert.equal(story.defeatBoss(), true);
  const loaded = createStory();
  loaded.restore(session.flags);
  assert.equal(loaded.defeatBoss(), false);
  quests.restore({ ...session.quest, stage: ST.ANCHORS });
  reconcileProgress(true);
  reconcileProgress();
  assert.equal(effects.length, 2);
  assert.equal(session.quest.stage, ST.FINALE);
  assert.equal(quests.enterEpilogue().stage, ST.EPILOGUE);
});

test('first sightings require a kill and are consumed only once per run', () => {
  const story = createStory();
  assert.equal(story.recordRespawn(), false);
  assert.equal(story.read().firstRespawnSeen, false);
  for (const command of [story.recordKill, story.recordRespawn, story.recordDeath]) {
    assert.equal(command(), true);
    assert.equal(command(), false);
  }
  story.reset();
  assert.equal(story.recordRespawn(), false);
});

test('only separate debug fixtures expose writable fields, including invalid inputs', () => {
  const { quest, quests } = createQuestFixture();
  const { flags, story } = createStoryFixture();
  quest.stage = ST.CLEAR;
  quest.kills = NaN;
  flags.firstKill = -8;
  assert.equal(quests.defeat('normal', false).reward, null);
  assert.ok(Number.isNaN(quests.read().kills));
  assert.equal(story.read().firstKill, -8);
  story.learnFire();
  assert.equal(flags.fireLearned, true);
  quests.reset();
  story.reset();
  assert.deepEqual(quest, createQuests().read());
  assert.deepEqual(flags, createStory().read());
  assert.equal('quest' in quests, false);
  assert.equal('flags' in story, false);
});

test('loot adapter saves a pending claim without paying and ignores rejected defeats', async () => {
  const { createInjuryAndLoot } = (
    await runnerImport(resolve('src/application/sessions/injuryAndLoot.ts'), { configFile: false })
  ).module;
  const session = run();
  session.quests.restore({ ...session.quest, stage: ST.CLEAR, kills: 2 });
  const effects = [];
  Object.assign(session, {
    entities: { defeatMonster: monster => !monster.dead },
    inDungeon: false, drops: createDrops(), get pickups() { return this.drops.read(); }, rng: { loot: () => 0.5, dropPhase: () => 0.5, effects: () => 0.5 },
    burst() {}, addFloater() {}, gainExp() {}, addInk() {}, addToast() {}, audio: { play() {} },
    grantReward: reward => effects.push(reward),
    saveNow: () => effects.push([session.quest.stage, session.quest.kills, session.flags.firstKill]),
  });
  const { killMonster } = createInjuryAndLoot(session);
  const slime = { kind: 'slime', x: 8, y: 9, exp: 1 };
  killMonster({ ...slime, dead: true });
  assert.equal(session.quest.totalKills, 0);
  assert.equal(session.flags.firstKill, false);
  killMonster(slime);
  killMonster({ ...slime, role: 'guard' });
  assert.deepEqual(effects, [[ST.CLEAR, 3, true]]);
  assert.equal(session.quest.totalKills, 2);
});
