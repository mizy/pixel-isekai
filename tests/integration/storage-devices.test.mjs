import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';

const load = async (file) =>
  (await runnerImport(resolve('src', file, 'index.ts'), { configFile: false })).module;
const { webDevices } = await load('platform');
const { createSlotStore, defaultSave } = await load('saves');
const { AudioEngine } = await load('audio');

function storage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

test('slots and preferences are scoped to the injected host and survive reopening', () => {
  const a = webDevices({ localStorage: storage() });
  const b = webDevices({ localStorage: storage() });
  const slots = createSlotStore(a.storage);
  assert.equal(slots.writeSlot(1, defaultSave()), true);
  assert.equal(createSlotStore(a.storage).latestSlot().slot, 1);
  assert.equal(createSlotStore(b.storage).latestSlot(), null);
  AudioEngine(a).toggle();
  assert.equal(AudioEngine(a).isEnabled, false);
  assert.equal(AudioEngine(b).isEnabled, true);
  slots.deleteSlot(1);
  assert.equal(slots.readSlot(1), null);
});

test('denied access and exhausted quota do not fabricate a save or prevent session audio changes', () => {
  const deny = () => {
    throw new Error('denied');
  };
  for (const host of [
    {
      get localStorage() {
        return deny();
      },
    },
    { localStorage: { getItem: deny, setItem: deny, removeItem: deny } },
  ]) {
    const devices = webDevices(host);
    const slots = createSlotStore(devices.storage);
    assert.equal(slots.writeSlot(0, defaultSave()), false);
    assert.equal(slots.readSlot(0), null);
    assert.doesNotThrow(() => slots.deleteSlot(0));
    const audio = AudioEngine(devices);
    audio.unlock();
    assert.equal(audio.toggle(), false);
    assert.equal(audio.isEnabled, false);
    audio.dispose();
  }
});
