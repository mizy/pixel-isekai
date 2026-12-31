import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
const { Input, touchActions } = (await runnerImport(resolve('src/input/index.ts'), { configFile: false }))
  .module;

test('touch action mapping follows slot order, menu, panel and story context', () => {
  const keys = ['u', 'l', 'k'];
  assert.deepEqual(touchActions('jump', 'play', 0, keys), ['r']);
  assert.deepEqual(touchActions('jump', 'panel', 0, keys), []);
  assert.deepEqual(touchActions('brush', 'play', 0, keys), ['f']);
  assert.deepEqual(touchActions('potion', 'play', 0, keys), ['h']);
  assert.deepEqual(touchActions('brush', 'panel', 0, keys), []);
  assert.deepEqual(touchActions('brush', 'dead', 0, keys), []);
  assert.deepEqual(touchActions('skill1', 'play', 0, keys), ['u']);
  assert.deepEqual(touchActions('skill3', 'prologue', 0, keys), ['e']);
  assert.deepEqual(touchActions('skill3', 'slots', 0, keys), []);
  assert.deepEqual(touchActions('skill2', 'anchor', 0, keys), ['4']);
  assert.deepEqual(touchActions('attack', 'panel', 0, keys), ['r']);
  assert.deepEqual(touchActions('attack', 'panel', 1, keys), ['enter']);
  assert.deepEqual(touchActions('interact', 'ending', 0, keys), ['enter']);
});
test('pointer rebinding cancels old presses and disposal detaches both devices', (t) => {
  const old = globalThis.window;
  globalThis.window = new EventTarget();
  t.after(() => (old === undefined ? delete globalThis.window : (globalThis.window = old)));
  const canvas = () =>
    Object.assign(new EventTarget(), {
      getBoundingClientRect: () => ({ left: 10, top: 25, width: 640, height: 400 }),
    });
  const press = (c) =>
    c.dispatchEvent(Object.assign(new Event('pointerdown'), { clientX: 330, clientY: 125 }));
  const key = () =>
    window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: ' ' }));
  const a = canvas(),
    b = canvas(),
    input = Input();
  input.attach(a, 480, 270);
  input.setPanelOffset(15);
  press(a);
  input.rebindPointerTarget(b);
  press(a);
  assert.equal(input.takeClick(), null);
  press(b);
  assert.deepEqual(input.takeClick(), { x: 240, y: 60 });
  press(b);
  input.setPanelOffset(0,80);
  assert.equal(input.takeClick(),null);
  b.dispatchEvent(Object.assign(new Event('pointerdown'), {clientX: 90, clientY:225}));
  assert.deepEqual(input.takeClick(), { x:0, y:135 });
  b.dispatchEvent(Object.assign(new Event('pointerdown'), {clientX: 50, clientY:225}));
  assert.deepEqual(input.takeClick(), { x:-40, y:135 });
  assert.equal(input.takeClick(), null);
  assert.equal(key(), false);
  assert.equal(input.wasPressed('space'), true);
  press(b);
  window.dispatchEvent(new Event('blur'));
  assert.equal(input.takeClick(), null);
  assert.equal(input.isDown('space'), false);
  input.dispose();
  press(b);
  assert.equal(input.takeClick(), null);
  assert.equal(key(), true);
  assert.equal(input.isDown('space'), false);
});

test('simulation accepts edges once, carries held input, rejects prior focus and buffers hit stop', async () => {
  const load = async (file) =>
    (await runnerImport(resolve('src/application', file + '.ts'), { configFile: false })).module;
  const { createSession } = await load('sessions/session');
  const { playerStep } = await load('simulation-steps/player');
  const runtime = createSession(22, 256);
  const input = Input(runtime.enqueue);
  const seen = [];
  const step = playerStep(input, () => {
    seen.push([input.wasPressed('j'), input.isDown('j')]);
    if (seen.length !== 1) input.endFrame();
  });
  input.pressVirtual('j');
  assert.equal(input.wasPressed('j'), false);
  runtime.advance(3 / 60, step);
  assert.deepEqual(seen, [
    [true, true],
    [true, true],
    [false, true],
  ]);
  input.releaseVirtual('j');
  input.pressVirtual('j');
  input.cancel();
  runtime.advance(1 / 60, step);
  assert.deepEqual(seen.at(-1), [false, false]);
  input.pressVirtual('j');
  input.releaseVirtual('j');
  runtime.advance(1 / 60, step);
  assert.deepEqual(seen.at(-1), [true, false]);
  runtime.dispose();
});

test('cancelling a held attack or joystick rejects stale repeats, even with a reused pointer id', async t => {
  const { mountTouchControls } = (await runnerImport(resolve('src/input/index.ts'), { configFile: false })).module;
  const oldWindow = globalThis.window, oldDocument = globalThis.document;
  const timers = [], elements = [], events = [];
  const timer = fn => timers.push(fn);
  globalThis.window = Object.assign(new EventTarget(), {
    setTimeout: timer, setInterval: timer, clearInterval() {}, clearTimeout() {},
  });
  globalThis.document = {
    createElement() {
      const element = Object.assign(new EventTarget(), {
        style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {}, toggle() {} },
        dataset: {}, appendChild() {}, remove() {}, append(...children) { this.children=children; },
        setAttribute(key,value) { this[key]=value; }, getAttribute(key) { return this[key]; },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
      });
      elements.push(element);
      return element;
    },
  };
  t.after(() => {
    if (oldWindow) globalThis.window = oldWindow;
    else delete globalThis.window;
    if (oldDocument) globalThis.document = oldDocument;
    else delete globalThis.document;
  });
  const { CONTROL_ICONS } = (await runnerImport(resolve('src/data/index.ts'), { configFile: false })).module;
  let opened=0;
  const controls = mountTouchControls({
    onObjective: () => opened++,
    onDown: id => events.push('+' + id), onUp: id => events.push('-' + id),
    onAxis: x => events.push(x),
  }, CONTROL_ICONS);
  const joy = elements.find(e => e.id === 'joystick');
  const button = elements.find(e => e.dataset.act === 'attack');
  function send(target, type = 'pointerdown') {
    target.dispatchEvent(Object.assign(new Event(type), { pointerId: 4, clientX: 100, clientY: 50 }));
  }
  const skill = {label:'技能',icon:1,cd:0,cdMax:1,locked:false,ready:true};
  const tracker=elements.find(e=>e.id==='quest-tracker');
  const objective={title:'第一章',lines:['前往公会'],progress:'未完成'};
  controls.update({objective,canInteract:false,attackLocked:true,potions:1,brush:skill,skills:[skill,skill,skill]});
  assert.equal(tracker.hidden,false);
  assert.deepEqual(tracker.children.map(c=>c.textContent),['第一章']);
  tracker.onclick();
  assert.equal(tracker.getAttribute('aria-haspopup'),'dialog');
  assert.equal(opened,1);
  assert.deepEqual(events,[]);
  const refresh = canInteract => controls.update({
    canInteract, attackLocked:true, potions:1, brush:skill, skills:[skill,skill,skill],
  });
  assert.equal(elements.filter(e => e.dataset.act === 'interact').length, 0);
  refresh(true);
  assert.equal(tracker.hidden,true);
  assert.equal(button.dataset.act,'interact');
  send(button);
  refresh(false);
  send(button,'pointerup');
  assert.deepEqual(events,['+interact','-interact']);
  events.length=0;
  send(button);
  refresh(true);
  controls.cancel();
  assert.deepEqual(events,['+attack','-attack']);
  refresh(false);
  events.length=0;
  send(joy);
  send(button);
  send(button); // no second edge while held
  assert.deepEqual(events, [1, '+attack']);
  assert.equal(timers.length, 0); // repeats belong to simulation steps
  controls.cancel();
  assert.deepEqual(events, [1, '+attack', '-attack', 0]);
  events.length = 0;
  send(button, 'pointerup');
  send(joy, 'pointermove');
  assert.deepEqual(events, []);
  send(button);
  assert.deepEqual(events, ['+attack']);
  controls.destroy();
  controls.destroy();
  send(button, 'pointercancel');
  send(button);
  assert.deepEqual(events, ['+attack', '-attack']);
  assert.equal(timers.length, 0);

  const input = Input();
  input.attach(elements[0], 480, 270);
  const key = repeat => window.dispatchEvent(Object.assign(new Event('keydown'), { key: 'j', repeat }));
  key(false);
  assert.ok(input.isDown('j'));
  input.cancel();
  key(true);
  assert.equal(input.isDown('j'), false);
  key(false);
  assert.ok(input.isDown('j'));
  input.dispose();
});

test('取消长按交互会丢弃排队按下事件，同时保留另一个手指的移动和出招', () => {
  const queue = [];
  const input = Input(event => queue.push(event));
  const interaction = touchActions('interact', 'play', 0, ['u', 'l', 'k']);
  const start = input.cancelEpoch('e');
  input.pressVirtual(...interaction);
  input.pressVirtual('u');
  input.setAxis(1, 0);
  input.cancelVirtual(...interaction);
  assert.notEqual(input.cancelEpoch('e'), start);
  for (const event of queue.splice(0)) input.acceptPress(event);
  assert.equal(input.isDown('e'), false);
  assert.equal(input.wasPressed('e'), false);
  assert.equal(input.wasPressed('enter'), false);
  assert.equal(input.wasPressed('u'), true);
  assert.equal(input.isDown('u'), true);
  assert.equal(input.axis().x, 1);
  input.pressVirtual(...interaction);
  for (const event of queue) input.acceptPress(event);
  assert.equal(input.wasPressed('e'), true);
});
