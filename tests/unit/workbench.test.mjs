import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, resolveJob } from '../../tools/workbench/catalog.mjs';
import { film } from '../../tools/workbench/frames.mjs';
import { art } from '../../tools/workbench/art.mjs';
import { labs } from '../../tools/workbench/labs.mjs';
test('九个入口都有生成函数，参数与界面一致', () => {
  assert.equal(new Set(catalog.map((i) => i.id)).size, 9);
  for (const item of catalog) {
    assert.equal(typeof { ...art, ...labs }[item.id], 'function');
    assert.equal(item.labels.length, item.values.length);
    assert.equal(resolveJob(item.id).value, item.values[0]);
    assert.throws(() => resolveJob(item.id, '../'), /未知/);
  }
  assert.throws(() => resolveJob('unknown'), /未知/);
});
test('空帧与伪动画都不能通过', () => {
  assert.throws(() => film(1, 20, () => {}), /空帧/);
  assert.throws(() => film(2, 20, (c) => c.fillRect(0, 0, 10, 10)), /静止/);
});
test('两种剑都能完整入镜', async () => {
  for (const v of resolveJob('weapon').values) assert.equal((await art.weapon(v)).tips.length, 48);
});
import { actions, clip } from '../../tools/art/hero-four/motion.mjs';
test('高清主角动作轨迹按 25 fps 闭环，单次动作回待机', () => {
  assert.equal(resolveJob('actor', 'hero-four').value, 'hero-four');
  for (const id in actions)
    for (const dir of ['down', 'up', 'right']) {
      if (id === 'walk' && dir === 'down') continue;
      const { duration, tracks } = clip(id, dir);
      for (const [name, keys] of Object.entries(tracks)) {
        assert.equal(keys.length, 1 + duration / 40);
        assert(keys.every(([at, v], i) => at === i * 40 && Number.isFinite(v)));
        assert(Math.abs(keys[0][1] - keys.at(-1)[1]) < 0.001, id + ' ' + name);
      }
    }
});
import { inspectTracks } from '../../tools/art/hero-four/quality.mjs';
test('四向动作禁止刚性缩放、丢帧和姿势重叠', () => {
  for (const dir of ['down', 'right', 'up']) {
    const clips = Object.fromEntries(
      Object.keys(actions)
        .filter((id) => dir !== 'down' || id !== 'walk')
        .map((id) => [id, clip(id, dir)]),
    );
    inspectTracks(dir, clips);
  }
  const punch = clip('attack', 'down');
  punch.tracks['nearHand.scaleX'][5][1] = 1.52;
  assert.throws(() => inspectTracks('down', { attack: punch }), /stretched/);
  punch.tracks['nearHand.scaleX'][5][1] = 1;
  punch.tracks['fist.visible'][2][1] = 1;
  assert.throws(() => inspectTracks('down', { attack: punch }), /overlap/);
  const jump = clip('jump', 'right');
  jump.tracks['hip.y'].pop();
  assert.throws(() => inspectTracks('right', { jump }), /missing/);
});

import { library } from '../../tools/art/hero-four/library.mjs';
test('动作库提供实际骨架和关键帧，保留冻结的正面步行绑定', () => {
  const data = library();
  assert.equal(data.motions.length, 13);
  assert(!JSON.stringify(data).includes('data:image'));
  for (const { id, directions } of data.motions) {
    assert.equal(directions.left.mirrorX, true);
    for (const { rig } of Object.values(directions)) {
      const input = data.rigs[rig];
      assert(Object.keys(input.rig.bones).length > 0);
      assert(Object.keys(input.clips[id].tracks).length > 0);
      assert.equal(input.clips[id].duration, actions[id][1] * 40);
    }
  }
  assert.equal(data.motions.find((x) => x.id === 'walk').directions.down.rig, 'frontWalk');
});
import { playStrike } from '../../tools/workbench/ensemble.mjs';
import { batch, activate } from '../../tools/workbench/batch.mjs';
test('命中只触发一次，挥空和同帧取消不产生残留', () => {
  assert.equal(playStrike().at(-1).hits, 1);
  for (const opts of [{ contact: false }, { cancel: 12 }, { cancel: 0 }]) {
    const frames = playStrike(opts);
    assert(frames.every((f) => !f.flash && !f.hits));
    assert.equal(frames.at(-1).phase, 'clear');
  }
});
test('批次拒绝倒置依赖，失败阻断下游，禁止激活残缺版本', async () => {
  await assert.rejects(batch([{ id: 'arena', requires: ['skill'] }]), /dependency/);
  const d = await batch([{ id: 'actor' }, { id: 'dress', requires: ['actor'] }], async () => {
    throw Error('expected');
  });
  assert.equal(d.complete, false);
  assert(d.jobs[1].blocked);
  assert.throws(() => activate(d.id), /Incomplete/);
});
