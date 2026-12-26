import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { bindWebPage } = await load('platform');
test('persisted pages resume once and a real close removes all listeners and pending resize', (t) => {
  const saved = [globalThis.window, globalThis.document];
  t.after(() => {
    for (const [i, key] of ['window', 'document'].entries()) {
      if (saved[i] === undefined) delete globalThis[key];
      else globalThis[key] = saved[i];
    }
  });
  const timeouts = new Set();
  globalThis.window = Object.assign(new EventTarget(), {
    visualViewport: new EventTarget(),
    setTimeout(fn) {
      timeouts.add(fn);
      return fn;
    },
    clearTimeout(fn) {
      timeouts.delete(fn);
    },
  });
  globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  const send = (name, persisted = false) =>
    window.dispatchEvent(Object.assign(new Event(name), { persisted }));
  const calls = [];
  const release = bindWebPage(
    {
      resize: () => calls.push('resize'),
      save: () => calls.push('save'),
      pause: (value) => calls.push(value),
      detach: () => calls.push('detach'),
      close: () => calls.push('close'),
      unlock: () => calls.push('unlock'),
    },
    true,
  );
  send('pagehide', true);
  send('pageshow', true);
  send('keydown');
  assert.deepEqual(calls, [true, 'detach', 'save', false, 'resize', 'unlock']);
  calls.length = 0;
  send('orientationchange');
  send('orientationchange');
  assert.equal(timeouts.size, 1);
  send('pagehide');
  assert.equal(timeouts.size, 0);
  release();
  send('pagehide');
  send('pageshow', true);
  send('pointerdown');
  window.visualViewport.dispatchEvent(new Event('resize'));
  document.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(calls, [true, 'detach', 'save', 'close']);
});
