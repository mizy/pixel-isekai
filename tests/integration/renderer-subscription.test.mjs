import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
const { FireHitSubscription } = (
  await runnerImport(resolve('src/graphics/webgpu/subscription.ts'), { configFile: false })
).module;

test('late callbacks cannot cross renderer scopes even if the source rejects cleanup', () => {
  const listeners = [],
    hits = [];
  const broken = {
    onFireHit(fn) {
      listeners.push(fn);
      return () => {
        throw Error('closed');
      };
    },
  };
  const subscription = FireHitSubscription((e) => hits.push(e));
  subscription.bind(broken);
  subscription.bind(broken);
  assert.equal(listeners.length, 1);
  listeners[0](1);
  subscription.reset();
  listeners[0](2);
  listeners[1](3);
  let removed;
  subscription.bind({
    onFireHit(fn) {
      listeners.push(fn);
    },
    offFireHit(fn) {
      removed = fn;
    },
  });
  listeners[1](4);
  listeners[2](5);
  subscription.dispose();
  subscription.dispose();
  subscription.bind(broken);
  listeners[2](6);
  assert.equal(removed, listeners[2]);
  assert.deepEqual(hits, [1, 3, 5]);
  assert.equal(listeners.length, 3);
});

test('synchronous subscription disposal releases its pending registration exactly once', () => {
  let callbacks = 0,
    releases = 0;
  const subscription = FireHitSubscription(() => {
    callbacks++;
    subscription.dispose();
  });
  subscription.bind({
    onFireHit(fn) {
      fn({});
      fn({});
      return () => releases++;
    },
  });
  subscription.reset();
  subscription.dispose();
  assert.equal(callbacks, 1);
  assert.equal(releases, 1);
});
