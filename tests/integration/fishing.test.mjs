import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createFishingCast, FISHING_WAIT, FISHING_WINDOW, FISHING_END } = await load('world');
const { fishingIntent } = await load('ui');
const { POI_BY_ID, POIS } = await load('data');
const { createExploration } = (await runnerImport(resolve('src/application/sessions/exploration.ts'), { configFile: false })).module;
const { freezesWorld } = (await runnerImport(resolve('src/application/sessions/menuEnvironment.ts'), { configFile: false })).module;

test('cast timing uses simulation seconds, clear readiness and an exclusive end', () => {
  const cast = createFishingCast();
  assert.deepEqual(cast.read(), {phase: 'waiting', progress: 0, biteAt: FISHING_WAIT / FISHING_END});
  assert.ok(Object.isFrozen(cast.read()));
  cast.advance(NaN); cast.advance(-1); cast.advance(Infinity);
  assert.equal(cast.read().progress, 0);
  cast.advance(FISHING_WAIT - 0.01);
  assert.equal(cast.read().phase, 'waiting');
  cast.advance(0.02);
  assert.equal(cast.read().phase, 'bite');
  assert.equal(cast.reel(), true);
  assert.equal(cast.reel(), false);
  cast.advance(10);
  assert.equal(cast.read().phase, 'caught');
  const missed = createFishingCast();
  missed.advance(FISHING_END);
  assert.equal(missed.read().phase, 'late');
  assert.equal(missed.reel(), false);
  const early = createFishingCast();
  assert.equal(early.reel(), false);
  assert.equal(early.read().phase, 'early');
  early.advance(FISHING_WINDOW);
  assert.equal(early.read().phase, 'early');
  assert.equal(createFishingCast().read().phase, 'waiting');
});

function scene(found = {}) {
  let clock = 25;
  let key = null, clicked = null, finish = null;
  const rewards = [], toasts = [];
  let saveCount = 0, stopped = 0;
  const session = {
    mode: 'play', poiFound: structuredClone(found),
    absTime: () => clock, pressed: (k) => k === key,
    input: {takeClick() { const p = clicked; clicked = null; return p; }},
    motion: {stop() { stopped++; }},
    heroPortrait: () => 0, audio: {play() {}}, addToast: (s) => toasts.push(s),
    addFloater() {}, burst() {}, saveNow() { saveCount++; },
    grantReward(reward) { rewards.push({...reward}); return JSON.stringify(reward); },
    say(name, portrait, lines, done) { session.mode = 'dialogue'; finish = done; },
  };
  Object.assign(session, createExploration(session));
  return {
    session, rewards, toasts, saves: () => saveCount, stopped: () => stopped,
    clock(value) { clock = value; },
    closeDialogue() { session.mode = 'play'; const done = finish; finish = null; done?.(); },
    tick(dt, press = null, click = null) {
      key = press; clicked = click; session.updateFishing(dt); key = null;
    },
  };
}

test('all three real fishing spots require a successful pull before original reward and cooldown', () => {
  const ids = POIS.filter(p => p.kind === 'fishing').map(p => p.id);
  assert.equal(ids.length, 3);
  for (const id of ids) {
    assert.ok(Object.keys(POI_BY_ID[id].oneTimeReward).every(key => !(key in POI_BY_ID[id].repeatReward)));
    const f = scene();
    f.session.handlePoi(id);
    assert.equal(f.session.mode, 'dialogue');
    f.closeDialogue();
    assert.equal(f.session.mode, 'fishing');
    assert.equal(f.stopped(), 1);
    assert.equal(f.session.fishingView().name, POI_BY_ID[id].name);
    assert.equal(f.session.fishingView().first, true);
    f.session.resolvePoi(POI_BY_ID[id]); // Generic dialogue settlement cannot skip the minigame.
    assert.deepEqual(f.rewards, []);
    f.tick(0, 'e');
    assert.equal(f.session.fishingView().phase, 'early');
    assert.equal(f.session.poiFound[id].opened, false);
    f.tick(0, 'e');
    assert.equal(f.session.fishingView().phase, 'waiting');
    f.tick(FISHING_END);
    assert.equal(f.session.fishingView().phase, 'late');
    f.tick(0, 'enter');
    f.tick(FISHING_WAIT + 0.1);
    assert.equal(f.session.fishingView().phase, 'bite');
    assert.equal(f.saves(), 0);
    f.tick(0, 'e');
    assert.equal(f.session.mode, 'play');
    assert.equal(f.session.fishingView(), null);
    assert.deepEqual(f.rewards, [{coin: 2, herb: 1}]);
    assert.deepEqual(f.session.poiFound[id], {found: true, opened: true, usedAbs: 27});
    assert.equal(f.saves(), 1);
    f.tick(1, 'e');
    assert.equal(f.saves(), 1);
    f.session.handlePoi(id);
    assert.equal(f.session.mode, 'dialogue');
    f.closeDialogue();
    assert.equal(f.session.mode, 'play');
    assert.equal(f.rewards.length, 1);
    f.clock(27);
    f.session.handlePoi(id);
    assert.equal(f.session.mode, 'fishing'); // No repeated introduction.
    assert.equal(f.session.fishingView().first, false);
    f.tick(FISHING_WAIT + 0.1);
    f.tick(0, null, {x: 170, y: 210});
    assert.deepEqual(f.rewards, [{coin: 2, herb: 1}, {herb: 1}]);
    assert.equal(f.session.poiFound[id].usedAbs, 29);
    assert.equal(f.saves(), 2);
  }
});

test('leave is free, does not settle and saved POI state restores without an active attempt', () => {
  const f = scene();
  const id = 'fishing_river';
  f.session.handlePoi(id);
  f.closeDialogue();
  f.tick(FISHING_WAIT + 0.1);
  f.tick(0, 'escape');
  assert.equal(f.session.mode, 'play');
  assert.equal(f.session.fishingView(), null);
  assert.deepEqual(f.session.poiFound[id], {found: true, opened: false, usedAbs: -999});
  assert.equal(f.saves(), 0);
  f.session.handlePoi(id);
  f.closeDialogue();
  f.tick(FISHING_WAIT + 0.1);
  f.tick(0, 'e');
  const restored = scene(f.session.poiFound);
  assert.equal(restored.session.fishingView(), null);
  restored.session.handlePoi(id);
  assert.equal(restored.session.mode, 'dialogue');
  restored.closeDialogue();
  assert.deepEqual(restored.rewards, []);
  assert.equal(restored.session.mode, 'play');
});

test('fishing touch controls share real hit zones, cancel takes priority, world is frozen', () => {
  assert.equal(fishingIntent(() => false, {x: 170, y: 210}), 'reel');
  assert.equal(fishingIntent(() => false, {x: 348, y: 210}), 'leave');
  assert.equal(fishingIntent(() => false, {x: 240, y: 100}), null);
  assert.equal(fishingIntent(k => k === 'escape' || k === 'e', {x: 170, y: 210}), 'leave');
  assert.equal(freezesWorld('fishing'), true);
});

test('each fishing location keeps its own legacy cooldown and a catch does not unlock a duplicate', () => {
  const f = scene();
  f.session.handlePoi('fishing_river');
  f.closeDialogue();
  f.tick(FISHING_WAIT + 0.1);
  f.tick(0, 'e');
  f.session.handlePoi('fishing_lake');
  f.closeDialogue();
  assert.equal(f.session.fishingView().name, POI_BY_ID.fishing_lake.name);
  f.tick(0, 'escape');
  assert.equal(f.session.poiFound.fishing_river.usedAbs, 27);
  assert.equal(f.session.poiFound.fishing_lake.usedAbs, -999);
  assert.deepEqual(f.rewards, [{coin: 2, herb: 1}]);
});
