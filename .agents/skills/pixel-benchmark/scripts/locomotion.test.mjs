import assert from 'node:assert/strict';
import test from 'node:test';
import { auditLocomotion } from './locomotion.mjs';
import { compileLocomotion } from '../../pixel-character-factory/scripts/standard/locomotion.mjs';

test('共用关节不允许随衣服改动作或调换遮挡顺序', () => {
  const parts = [{ id: 'head' }, { id: 'body' }, { id: 'scarf' }];
  const row = (i) => [i, 50, 60, 0, 1, 1, 10, 10, 1];
  const bake = (frame) =>
    compileLocomotion(
      parts,
      {
        civil: { 'up-run': [[row(1), row(0)]] },
        male: { 'up-run': [frame] },
      },
      {},
    );
  const result = bake([row(2), row(1), row(0)]);
  assert.equal(result.male.skins.length, 2);
  assert.throws(() => bake([row(0), row(1)]), /depth/);
  const moved = row(1);
  moved[1]++;
  assert.throws(() => bake([moved, row(0)]), /body/);
  assert.throws(
    () => auditLocomotion({ locomotion: result, clips: { 'up-run': [] } }, {}, [{ id: 'male' }]),
    /重复发布/,
  );
});

test('五体型的步态保留区别，女性走路收臂、跑步展开，换装沿用同体型摆幅', async () => {
  const { readFileSync } = await import('node:fs');
  const { locomotion } = JSON.parse(readFileSync('src/assets/atlases/production.json'));
  function span(body, action, bone, axis) {
    const { bones, motions } = locomotion[body];
    const values = motions['right-' + action].map(
      (frame) => frame.find((row) => bones[row[0]] === bone)[axis],
    );
    return Math.max(...values) - Math.min(...values);
  }
  const walk = (id) => span(id, 'walk', 'nearArm', 3);
  for (const id of ['female', 'tall']) {
    assert(walk(id) < walk('male'));
    assert(walk(id) < span(id, 'run', 'nearArm', 3));
    assert(span(id, 'walk', 'body', 2) < span('male', 'walk', 'body', 2));
  }
  assert(walk('tall') < walk('female'));
  assert(walk('sturdy') < walk('male'));
  assert(walk('child') > walk('male'));
});
