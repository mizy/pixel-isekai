import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
import { setup } from './run-fixture.mjs';

const { presentationFor } = (await runnerImport(resolve('src/application/sessions/presentation.ts'),
  { configFile: false })).module;
const { defaultSave } = await load('saves');

function install(t, key, value) {
  const old = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, key, old);
    else Reflect.deleteProperty(globalThis, key);
  });
}

test('a retired flight cannot clear, append, filter, finish or close a later flight', async t => {
  const { game: g } = setup(t).current();
  g.mode = 'play';
  g.monsters = [];
  const target = g.debugSpawnMonster('goblin', 0, 8, 200);
  g.castFireball();
  const old = g.flight, first = old.read();
  g.resetScene();
  g.resetScene();
  const events = [];
  g.onFireHit(e => events.push([e.damage, e.element]));
  g.castFireball();
  const fresh = g.projectiles;
  await Promise.resolve();
  assert.notEqual(g.flight, old);
  old.append(...first);
  old.retain(() => assert.fail('retired filter'));
  assert.equal(old.finish(fresh, []), false);
  old.clear();
  old.dispose();
  assert.deepEqual(old.read(), []);
  assert.equal(g.projectiles, fresh);
  assert.equal(fresh.length, 1);
  g.updateProjectiles(1 / 60);
  g.updateProjectiles(1 / 60);
  assert.deepEqual(events, [[7, 'fire']]);
  assert.equal(target.hp, 193);
});

test('return, exit and save are bound both on retrieval and at tick commit', async t => {
  install(t, 'document', { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) });
  const runs = setup(t);
  const { game: g, runtime } = runs.current();
  g.activeSlot = 0;
  g.enterDungeon();
  const { exitDungeon, leaveDungeon, debugExitDungeon, resetScene, backToTitle, saveNow } = g;
  const where = () => [g.activeSceneId(), g.sceneGeneration(), g.player.x, g.player.y];
  let before;
  runtime.advance(1 / 60, () => {
    g.exitDungeon(false);
    g.backToTitle();
    g.saveNow();
    g.leaveDungeon();
    g.enterDungeon();
    before = where();
  });
  assert.equal(before[0], 'dungeon');
  assert.deepEqual(where(), before);
  assert.equal(runs.writes.length, 2);
  await Promise.resolve();
  exitDungeon(false);
  debugExitDungeon();
  leaveDungeon();
  resetScene();
  backToTitle();
  assert.equal(saveNow(), false);
  assert.deepEqual(where(), before);
  assert.equal(runs.writes.length, 2);
  runtime.advance(1 / 60, () => g.exitDungeon(false));
  assert.equal(g.activeSceneId(), 'world');
  assert.equal(runs.writes.length, 3);
  g.backToTitle();
  assert.equal(g.mode, 'title');
});

test('painters only receive render and arrival projections, while input can still skip and replay', t => {
  const runs = setup(t);
  runs.current().game.startNewGame(0);
  const { game: g, runtime } = runs.current();
  const a = presentationFor(g), b = presentationFor(g), held = a.prologue;
  assert.notEqual(held, g.prologue);
  assert.deepEqual(Reflect.ownKeys(held).sort(), ['arrival','render']);
  assert.equal(held.arrival,null);
  assert.equal(Reflect.set(held,'arrival',{}),false);
  assert.ok(Object.isFrozen(held));
  for (const [key, value] of Object.entries({ phase: 'transition', transDur: 0, transSkipped: true, render: null })) {
    assert.equal(Reflect.set(held, key, value), false);
  }
  assert.equal(b.prologue.startTransition, undefined);
  const step = () => runtime.advance(1 / 60, (_, dt) => g.update(dt));
  for (let i = 0; i < 100; i++) step();
  assert.deepEqual([g.mode, g.prologueSeen, runs.writes.length], ['prologue', false, 1]);
  g.input.wasPressed = k => k === 's';
  step();
  assert.equal(g.prologue.phase, 'recap');
  g.input.wasPressed = () => false;
  for (let i = 0; i < 330 && g.mode === 'prologue'; i++) step();
  assert.deepEqual([g.mode, g.prologueSeen, runs.writes.length], ['play', true, 2]);
  assert.equal(b.prologue, null);
  g.startNewGame(1);
  assert.equal(Reflect.set(held, 'finished', true), false);
  assert.equal(runs.current().game.prologueSeen, false);
  assert.equal(runs.saves.get(1).prologueSeen, false);
});

test('入画投影不能修改演出进度或把镜头改动传给另一绘制器',t=>{
  const runs=setup(t);
  runs.current().game.startNewGame(0);
  const {game:g,runtime}=runs.current();
  const a=presentationFor(g),b=presentationFor(g);
  g.prologue.startTransition(false);
  for(let step=0;step<180&&!g.prologue.arrival;step++)
    runtime.advance(1/60,(_,dt)=>g.update(dt));
  const view=a.prologue.arrival;
  assert.deepEqual(Reflect.ownKeys(view).sort(),['camera','effects','stroke']);
  assert.equal(typeof view.effects,'function');
  assert.equal(g.prologue.arrival.state.checkpoint,'fall');
  const x=b.prologue.arrival.camera.x;
  Reflect.set(view.camera,'x',x+100);
  assert.equal(b.prologue.arrival.camera.x,x);
  assert.equal(runs.saves.get(0).arrival,'fall');
  assert.equal(g.prologueSeen,false);
});

for (const failure of ['picker', 'reader', 'terrain', 'multiple']) {
  test(failure + ' cleanup faults cannot restore write, subscription or scheduling authority', async t => {
    const logs = t.mock.method(console, 'error', () => {});
    const runs = setup(t);
    const { game: g, runtime, releases } = runs.current();
    const events = [], source = g.combatEvents.events;
    const gate = Promise.withResolvers();
    let input, late;
    function fail(where) {
      if (failure === where || failure === 'multiple') throw Error(where);
    }
    install(t, 'document', {
      body: { appendChild() {} },
      createElement: () => input = { style: {}, files: [{}], click() {}, remove() { fail('picker'); } },
    });
    install(t, 'FileReader', function () {
      this.readyState = 1;
      this.readAsText = () => { late = this.onload; };
      this.abort = () => { runtime.scheduler.advance(9); fail('reader'); };
    });
    g.saveImport.start(() => events.push('import'));
    if (failure !== 'picker' && failure !== 'multiple') input.onchange();
    source.onHit(() => events.push('hit'));
    g.world.disposeTerrain = () => { releases.push('terrain'); fail('terrain'); };
    const task = runtime.scheduler.dispatch({
      deadline: 4, gpu: () => gate.promise, cpu: () => 9, commit: value => events.push(value),
      release() {
        events.push('release');
        source.onHit(() => events.push('reentrant'));
        events.push(g.importSaveText(JSON.stringify(defaultSave(0)), 0));
        fail('scheduler');
      },
    });
    assert.equal(g.resetRun(), true);
    assert.notEqual(runs.current().game, g);
    assert.equal(runs.activated.length, 1);
    assert.equal(logs.mock.callCount(), 1);
    assert.ok(logs.mock.calls[0].arguments[0] instanceof AggregateError);
    assert.deepEqual(releases, ['terrain', 'navigation']);
    assert.equal(runtime.arena.stats().used, 0);
    assert.equal(input.onchange, null);
    source.onHit(() => events.push('late'));
    late?.();
    gate.resolve(17);
    await new Promise(resolve => setImmediate(resolve));
    runtime.scheduler.advance(5);
    assert.equal(task.resolve(20), false);
    assert.equal(g.combatEvents.listenerCount(), 0);
    g.dispose();
    runtime.dispose();
    assert.deepEqual(events, ['release', false]);
    assert.equal(runs.writes.length, 0);
    assert.deepEqual(releases, ['terrain', 'navigation']);
    runs.current().runtime.advance(1 / 60, tick => assert.equal(tick, 1));
  });
}

test('v6/v7 files only reveal the final legal landing on load, never on import', t => {
  const spawn = { x: 800, y: 800 };
  for (const version of [6, 7]) for (const kind of ['missing', 'empty', 'visited']) {
    for (const blocked of [true, false]) {
      const runs = setup(t, { spawn, blocked: (x, y) => blocked && x === 24 && y === 24 });
      try {
        const data = defaultSave(1);
        data.version = version;
        data.player.x = data.player.y = 24;
        data.prologueSeen = true;
        const rows = data.explored.slice();
        if (kind === 'missing') delete data.explored;
        if (kind === 'visited') rows[15] = data.explored[15] = 128;
        const prior = runs.current().game;
        assert.equal(prior.importSaveText(JSON.stringify(data), 1), true);
        assert.deepEqual(JSON.parse(prior.debugExportText(1)).explored, rows);
        assert.equal(prior.importSaveText('{', 1), false);
        assert.deepEqual(JSON.parse(prior.debugExportText(1)).explored, rows);
        assert.equal(prior.loadSlot(1), true);
        const game = runs.current().game;
        const expected = rows.slice();
        if (blocked) expected.fill(0b11100, 2, 5);
        else expected.fill(0b11, 0, 2);
        assert.equal(game.player.x, blocked ? spawn.x : 24);
        assert.deepEqual(game.collectSave(1).explored, expected);
        assert.equal(game.saveNow(), true);
        assert.equal(game.loadSlot(1), true);
        const loaded = runs.current().game;
        loaded.updateExploration(1 / 60);
        assert.deepEqual(loaded.collectSave(1).explored, expected);
      } finally { runs.dispose(); }
    }
  }
});

test('failed scene effects never strand commands between two generations', t => {
  const errors = t.mock.method(console, 'error', () => {});
  const { game: g } = setup(t).current();
  const old = g.castFireball;
  g.mode = 'play';
  g.world.clearTerrain = () => { throw Error('prefetch cancellation'); };
  g.resetScene();
  old();
  assert.equal(g.projectiles.length, 0);
  g.castFireball();
  assert.equal(g.projectiles.length, 1);
  assert.equal(errors.mock.callCount(), 1);
});

test('disposing the game directly prevents a detached run from requesting a new one', t => {
  const runs = setup(t);
  const { game } = runs.current();
  const old = game.startNewGame;
  game.dispose();
  old(1);
  assert.equal(game.resetRun(), false);
  assert.equal(runs.created.length, 1);
  assert.equal(runs.writes.length, 0);
});

test('portrait prologue hits the visible crop before dismissing the intro or switching focus', async () => {
  const { PrologueScene } = await load('scenes');
  const scene = PrologueScene();
  const scale = 480 / 390;
  const height = 844 * scale;
  function step(key, x, y) {
    scene.update(1 / 60, {
      wasPressed: k => k === key,
      takeClick: () => x === undefined ? null : { x: x * scale, y: (y - 422) * scale + 135 },
    }, assert.fail, height);
  }
  for (let i = 0; i < 30; i++) step();
  step(null, 190, 350);
  assert.equal(scene.introT, 0);
  assert.equal(scene.dlg, null);
  assert.equal(scene.visited.window, false);
  step('d');
  assert.equal(scene.sel, 1);
  step(null, 230, 640);
  assert.ok(scene.visited.note && scene.dlg);

  const wide = PrologueScene();
  wide.update(0.3, { wasPressed: () => false, takeClick: () => ({ x: 430, y: 220 }) }, assert.fail);
  assert.ok(wide.visited.note && wide.dlg);
});
