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
    assert.deepEqual(effects, ['music', 'save']);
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
    assert.deepEqual(effects.slice(2), ['music', 'toast', 'reset', 'save']);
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

test('gap ignores clicks and right button restores title audio only after a successful save', async () => {
  const { createTitleMenu } = (await runnerImport(resolve('src/application/sessions/titleMenu.ts'), { configFile: false })).module;
  const title = game();
  title.session.mode = 'title';
  createTitleMenu(title.session).unlockAudio();
  assert.deepEqual(title.effects.slice(-1), ['music']);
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
    assert.deepEqual(effects, ok ? ['save', 'leave', ...title.effects.slice(-1), 'menu'] : ['save']);
  }
});

test('first five days save by scene and reach registration without painting a bridge', () => {
  const {session, effects}=game();
  let pressed='',held='',painted=0;
  session.screenH=270;
  Object.assign(session.input,{
    wasPressed:k=>k===pressed,isDown:k=>k===held,axis:()=>({x:0,y:0,mag:0}),
  });
  session.pages={
    paint(id,anchors,pay,protect){
      assert.equal(id,'bridge');
      assert.equal(protect,true);
      assert.equal(pay(1),false);
      painted++;
    },
    drawn:()=>painted>0,
  };
  session.camera={move(){}};
  session.motion={relocate:p=>Object.assign(session.player,p)};
  session.npcs=[{id:'mira'}];
  session.openNpcDialogue=n=>effects.push(n.id);
  session.startNewGame(1);
  session.prologue.startTransition(false);
  session.updatePrologue(3);
  const state=session.prologue.arrival.state;
  assert.equal(state.checkpoint,'fall');
  assert.equal(state.creditFrame,0);
  session.updatePrologue(3.6);
  assert.match(session.prologue.arrival.caption().text,/车/);
  pressed='e';
  session.updatePrologue(.01);
  assert.equal(state.creditFrame,217);
  assert.equal(effects.at(-1),'save');
  pressed='';
  session.updatePrologue(.4);
  assert.match(session.prologue.arrival.caption().text,/还好/);
  assert.equal(effects.includes('mira'),false);
  held='escape';
  session.updatePrologue(1.1);
  assert.equal(painted,0);
  assert.equal(session.day,5);
  assert.equal(session.prologueMode,'watched');
  assert.equal(effects.at(-1),'mira');
  assert.equal(effects.includes('toast'),false);
});
