import { load as loadUiDomain } from './load.mjs';
const { createMenuFocus } = await loadUiDomain('ui');
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { createStoryFixture } = await load('story');
const { createQuestFixture } = await load('quests');

const { ST, advanceToEpilogue, decideEnding } = await load('story');
const { createWorldClock } = await load('world');
const { W } = await load('data');
const { ENDING_UI } = await load('ui');
const { createStoryTransitions } = (
  await runnerImport(resolve('src/application/sessions/storyTransitions.ts'), { configFile: false })
).module;

function game(keys = [], click = null, saveOK = true) {
  const effects = [];
  const progress = createQuestFixture();
  progress.quest.stage = ST.FINALE;
  const focus = createMenuFocus();
  const session = {
    mode: 'ending',
    focus,
    get endingSel() { return focus.read('ending'); },
    get titleSel() { return focus.read('title'); },
    ...progress,
    ...createStoryFixture(),
    worldClock: createWorldClock(),
    get day() { return this.worldClock.day(); },
    get hours() { return this.worldClock.hours(); },
    pressed: (key) => keys.includes(key),
    input: { takeClick: () => click },
    audio: {
      unlock() {},
      setMusic: (on) => effects.push(on ? 'music' : 'silent'),
      play: (name) => effects.push(name),
    },
    resetRun() {},
    saveNow() {
      effects.push('save');
      return saveOK;
    },
    clockLabel: () => '20:00',
    addToast: () => effects.push('toast'),
    leaveDungeon: () => effects.push('leave'),
    world: { tileKindAt: () => 'grass', circleBlocked: () => false },
    player: { x: 0, y: 0 },
  };
  Object.assign(session, createStoryTransitions(session));
  return { session, effects };
}

test('new runs reset progress and commit skipped or watched at the same world time', () => {
  for (const skipped of [true, false]) {
    const { session, effects } = game();
    session.prologueSeen = true;
    session.prologueMode = 'watched';
    session.startNewGame(2);
    assert.equal(session.activeSlot, 2);
    assert.equal(session.mode, 'prologue');
    assert.equal(session.prologueSeen, false);
    assert.equal(session.prologueMode, 'none');
    assert.ok(session.prologue);
    assert.deepEqual(effects, ['silent', 'save']);
    session.prologue = {
      update(dt, input, finish) {
        assert.equal(dt, 0.1);
        assert.equal(input, session.input);
        finish(skipped);
      },
    };
    session.updatePrologue(0.1);
    assert.equal(session.prologue, null);
    assert.equal(session.prologueSeen, true);
    assert.equal(session.prologueMode, skipped ? 'skipped' : 'watched');
    assert.deepEqual([session.mode, session.day, session.hours], ['play', 1, 20]);
    assert.deepEqual(effects.slice(2), ['music', 'toast', 'toast', 'toast', 'reset', 'save']);
  }
});

test('only finale and replay allow epilogue, rejected confirmation has no effects', () => {
  for (const stage of [-1, ...Object.values(ST), 11]) {
    if (stage === ST.FINALE || stage === ST.EPILOGUE) {
      assert.deepEqual(advanceToEpilogue(stage), { mode: 'play', stage: ST.EPILOGUE, epilogue: true });
      continue;
    }
    assert.equal(advanceToEpilogue(stage), null);
    const { session, effects } = game(['enter']);
    session.quest.stage = stage;
    session.updateEnding();
    assert.equal(session.mode, 'ending');
    assert.equal(session.flags.epilogue, false);
    assert.equal(session.quest.stage, stage);
    assert.deepEqual(effects, []);
  }
});

test('toggle precedes confirm, cancel overrides confirm, click overrides cancel without moving focus', () => {
  const input = { toggle: true, confirm: true, cancel: false, clicked: null };
  assert.deepEqual(decideEnding(0, input), { selection: 1, action: 'title' });
  assert.deepEqual(decideEnding(1, input), { selection: 0, action: 'epilogue' });
  assert.equal(decideEnding(1, { ...input, cancel: true }).action, 'title');
  const { btnW, btnGap, btnY, btnH } = ENDING_UI;
  const { session, effects } = game(['d', 'escape'], { x: W / 2 - btnGap / 2 - btnW, y: btnY + btnH });
  session.updateEnding();
  assert.equal(session.endingSel, 1);
  assert.equal(session.mode, 'play');
  assert.equal(session.quest.stage, ST.EPILOGUE);
  assert.equal(session.flags.epilogue, true);
  assert.deepEqual(effects, ['menu', 'quest', 'toast', 'toast', 'toast', 'save']);
});

test('gap ignores clicks and right button returns to title only after a successful save', () => {
  const { btnGap, btnY } = ENDING_UI;
  const gap = game([], { x: W / 2, y: btnY });
  gap.session.updateEnding();
  assert.deepEqual(gap.effects, []);
  for (const ok of [false, true]) {
    const { session, effects } = game(['enter'], { x: W / 2 + btnGap / 2, y: btnY }, ok);
    session.inDungeon = true;
    session.pauseConfirm = 'title';
    session.updateEnding();
    assert.equal(session.mode, ok ? 'title' : 'ending');
    assert.equal(session.pauseConfirm, ok ? null : 'title');
    assert.equal(session.flags.epilogue, false);
    assert.deepEqual(effects, ok ? ['save', 'leave', 'silent', 'menu'] : ['save']);
  }
});
