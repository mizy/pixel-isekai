import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const { SAVE_VERSION, defaultSave, normalizeSave, parseSaveJson } = await load('saves');

test('v1 stage and pre-expansion spawn migration occur exactly once', () => {
  const stages = [0, 3, 4, 5, 6, 8, 8, 9, 10];
  for (const [old, stage] of stages.entries()) {
    const source = { version: 1, quest: { stage: old }, player: { x: 1, y: 1 }, savedAt: 100 };
    const migrated = normalizeSave(source, 2);
    assert.equal(migrated.quest.stage, stage);
    assert.equal(migrated.flags.fireLearned, true);
    assert.equal(migrated.equipment.sword, true);
    assert.equal(migrated.player.x, defaultSave(2).player.x);
    assert.equal(migrated.version, SAVE_VERSION);
    assert.equal(migrated.slot, 2);
    assert.deepEqual(normalizeSave(migrated, 2), migrated);
    assert.equal(source.quest.stage, old);
  }
});
test('all current and historical versions validate without storage or DOM', () => {
  for (let version = 2; version <= SAVE_VERSION; version++) {
    const result = parseSaveJson(
      JSON.stringify({ version, player: { x: 94, y: 109 }, items: { coin: -1 } }),
      1,
    );
    assert.equal(result.ok, true);
    assert.equal(result.data.items.coin, 0);
    assert.equal(result.data.player.y, version === 2 ? defaultSave(1).player.y : 109);
    assert.equal(result.data.flags.fireLearned, false);
  }
  for (const text of [
    '{',
    'null',
    '[]',
    '{}',
    '{"version":0}',
    '{"version":2.5}',
    JSON.stringify({ version: SAVE_VERSION + 1 }),
  ]) {
    assert.equal(parseSaveJson(text, 1).ok, false);
  }
});

test('五日演出只在未完成的新开场恢复，旧断桥检查点不受影响', () => {
  const base = { ...defaultSave(0), prologueMode: 'none', prologueSeen: false, arrival: 'fall' };
  const resume = normalizeSave({ ...base, creditFrame: 5363.25 }, 0);
  assert.equal(resume.creditFrame, 5363.25);
  assert.deepEqual(normalizeSave(resume, 0), resume);
  for (const creditFrame of [undefined, NaN, -1, Infinity, '22']) {
    assert.equal(normalizeSave({ ...base, creditFrame }, 0).creditFrame, undefined);
  }
  const legacy = normalizeSave({ ...resume, arrival: 'bridge' }, 0);
  assert.equal(legacy.arrival, 'bridge');
  assert.equal(legacy.creditFrame, undefined);
  assert.equal(normalizeSave({ ...resume, prologueSeen: true }, 0).creditFrame, undefined);
});
