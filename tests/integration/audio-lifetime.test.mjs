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

test('scene exit cancels pending tones and noise exactly once, without silencing a different context', () => {
  function engine() {
    const live = [], noop = () => {};
    const ramp = { setValueAtTime: noop, exponentialRampToValueAtTime: noop };
    function source() {
      const node = {
        connect: noop, start: noop, frequency: ramp, stops: 0, releases: 0,
        stop(at) { if (at === undefined) this.stops++; },
        disconnect() { this.releases++; },
      };
      live.push(node);
      return node;
    }
    const audio = AudioEngine({
      storage: () => null,
      openAudio: () => ({
        state: 'running', sampleRate: 80, currentTime: 1,
        createBuffer: () => ({ getChannelData: () => new Float32Array(40) }),
        createGain: () => ({ gain: { ...ramp }, connect: noop }),
        createBiquadFilter: () => ({ frequency: ramp, connect: noop }),
        createOscillator: source, createBufferSource: source, close: async () => {},
      }),
    });
    audio.unlock();
    audio.play('fireball');
    return { live, audio };
  }
  const a = engine(), b = engine();
  assert.equal(a.live.length, 2);
  const hit = { kind: 'contact', material: 'fur', massive: true, heavy: true, critical: false };
  const swing = { kind:'swing', family:'sword', stage:1, windup:.11 };
  a.audio.battle(swing);
  a.audio.battle(hit);
  const voices = a.live.length;
  assert.ok(voices > 5);
  for (let i = 0; i < 20; i++) a.audio.battle(hit);
  assert.equal(a.live.length, voices);
  a.audio.stopScene();
  a.audio.stopScene();
  assert.ok(a.live.every(n => n.stops === 1 && n.releases === 1 && !n.onended));
  assert.ok(b.live.every(n => n.stops === 0));
  b.live[0].onended();
  b.audio.dispose();
  assert.deepEqual(b.live.map(n => n.stops), [0, 1]);
  a.audio.battle(hit);
  assert.ok(a.live.length > voices, 'next scene starts with an independent cooldown');
  a.audio.dispose();
  const released = a.live.length;
  a.audio.battle(swing);
  assert.equal(a.live.length, released);
});
