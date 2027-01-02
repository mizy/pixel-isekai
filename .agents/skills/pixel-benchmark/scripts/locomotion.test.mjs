import assert from 'node:assert/strict';
import test from 'node:test';
import { auditLocomotion } from './locomotion.mjs';
import { compileLocomotion } from '../../pixel-character-factory/scripts/standard/locomotion.mjs';

test('共用关节不允许随衣服改动作或调换遮挡顺序', () => {
  const parts = [{ id: 'head' }, { id: 'body' }, { id: 'scarf' }];
  const row = i => [i, 50, 60, 0, 1, 1, 10, 10, 1];
  const bake = frame => compileLocomotion(parts, {
    civil: { 'up-run': [[row(1), row(0)]] },
    male: { 'up-run': [frame] },
  }, {});
  const result = bake([row(2), row(1), row(0)]);
  assert.equal(result.male.skins.length, 2);
  assert.throws(() => bake([row(0), row(1)]), /depth/);
  const moved = row(1);
  moved[1]++;
  assert.throws(() => bake([moved, row(0)]), /body/);
  assert.throws(() => auditLocomotion({ locomotion: result, clips: { 'up-run': [] } }, {}, [{id:'male'}]), /重复发布/);
});
