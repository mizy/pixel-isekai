import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
const load = async (file) => (await runnerImport(resolve('src', file + '.ts'), { configFile: false })).module;
const { AudioEngine } = await load('audio/index');
const { createMusicSchedule } = await load('audio/music/schedule');

test('each audio context has a separate transport and does not replay missed steps', () => {
  const first = createMusicSchedule(),
    other = createMusicSchedule();
  const ctx = { currentTime: 1, state: 'running' };
  const times = [];
  const note = (_a, _b, _c, _d, t) => times.push(t);
  first.setMusic(true, ctx);
  other.updateMusic(ctx, null, note);
  assert.equal(times.length, 0);
  first.updateMusic(ctx, null, note);
  assert.ok(times.length > 0);
  times.length = 0;
  ctx.currentTime += 300;
  first.updateMusic(ctx, null, note);
  assert.ok(times.every((t) => t >= ctx.currentTime));
  first.setMusic(false, ctx);
  times.length = 0;
  ctx.currentTime += 1;
  first.updateMusic(ctx, null, note);
  assert.equal(times.length, 0);
});

test('background effects are discarded and disposal prevents accidental unlock', async (t) => {
  const previous = globalThis.window;
  t.after(() => (previous === undefined ? delete globalThis.window : (globalThis.window = previous)));
  let opened = 0,
    closed = 0;
  const gains = [];
  globalThis.window = {
    AudioContext: function () {
      opened++;
      return {
        state: 'running',
        sampleRate: 80,
        currentTime: 2,
        createGain: () => ({ gain: { setTargetAtTime: (gain) => gains.push(gain) }, connect() {} }),
        createBuffer: () => ({ getChannelData: () => new Float32Array(40) }),
        close: async () => {
          closed++;
        },
      };
    },
  };
  const { webDevices } = await load('platform/index');
  const audio = AudioEngine(webDevices());
  audio.unlock();
  audio.setHidden(true);
  audio.play('hit');
  audio.setHidden(false);
  audio.updateMusic();
  assert.deepEqual(gains, [0, 0.9]);
  audio.dispose();
  audio.dispose();
  audio.unlock();
  assert.equal(opened, 1);
  assert.equal(closed, 1);
});
