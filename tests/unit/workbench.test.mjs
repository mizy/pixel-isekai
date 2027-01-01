import {serveCreatures} from '../creature-assets.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { asset, catalog, resolveJob } from '../../tools/workbench/catalog.mjs';
import { checkSamples, load } from '../../tools/workbench/frames.mjs';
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
  assert.throws(() => checkSamples(1, 20, () => {}), /空帧/);
  assert.throws(() => checkSamples(2, 20, (c) => c.fillRect(0, 0, 10, 10)), /静止/);
});
test('两种剑都能完整入镜', async () => {
  for (const v of resolveJob('weapon').values) assert.equal((await art.weapon(v)).tips.length, 48);
});
import { actions, clip } from '../../tools/art/hero-four/motion.mjs';
test('高清主角动作轨迹按 25 fps 闭环，单次动作回待机', () => {
  assert.equal(resolveJob('actor', 'hero-four').value, 'hero-four');
  for (const id in actions)
    for (const dir of ['down', 'up', 'right', 'se', 'ne']) {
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
test('八向动作禁止刚性缩放、丢帧和姿势重叠', () => {
  for (const dir of ['down', 'right', 'up', 'se', 'ne']) {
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
    assert.equal(Object.keys(directions).length, 8);
    assert.deepEqual(directions.sw, { rig: 'se', mirrorX: true });
    assert.deepEqual(directions.nw, { rig: 'ne', mirrorX: true });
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
import { sourceFile } from '../../tools/workbench/studio-server.mjs';
test('工作台只读取实时资产和配方，不加载旧预览帧', () => {
  assert(sourceFile('/assets/actors/production.webp'));
  assert.equal(sourceFile('/source/run-example/output.json'), undefined);
  assert.equal(sourceFile('/source/run-example/idle/0-0.webp'), undefined);
  assert.equal(sourceFile('/assets/ai/env/props/../input.png'), undefined);
  const checked = checkSamples(2, 25, (c, i) => c.fillRect(i, 0, 20, 10));
  assert.deepEqual(checked, { samples: 2, fps: 25 });
});

test('角色库按身份合并步态、武器和动作版本，区分米拉和两类怪物', () => {
  const rows = resolveJob('actor').values.map((value) => asset({ id: 'actor', value }));
  assert.equal(new Set(rows.map((r) => r.key)).size, 4);
  assert.equal(new Set(rows.filter((r) => r.key === 'hero').map((r) => r.group)).size, 4);
  assert.equal(asset({ id: 'actor', value: 'stride' }).key, 'hero');
  assert.equal(asset({ id: 'weapon', value: 'iron_sword' }).key, 'iron_sword');
});

test('正式怪物目录按身份加载，纹理缺失或尺寸不符时不借用其他角色', async t=>{
  serveCreatures(t);
  const { creatureIds, loadCreatureSheets, creatureSkin } = await load('assets');
  assert(Object.isFrozen(creatureIds));
  assert(creatureIds.includes('bristle_boar') && creatureIds.includes('stone_guardian'));
  const paths = [];
  const loadOne = (id, size) =>
    loadCreatureSheets('/assets/', async (path) => {
      paths.push(path);
      return size ? { naturalWidth: size, naturalHeight: size } : null;
    }, id);
  const sheets = await loadOne('bristle_boar', 8192);
  assert.equal(paths.length, 1);
  assert(sourceFile(paths[0]));
  assert.equal(creatureSkin(sheets, 'bristle_boar').kind, 'bristle_boar');
  assert.equal(creatureSkin(sheets, 'stone_guardian'), undefined);
  for (const size of [0, 1]) {
    assert.equal(creatureSkin(await loadOne('stone_guardian', size), 'stone_guardian'), undefined);
  }
  await loadOne('unknown', 8192);
  assert.equal(paths.length, 3);
  assert.equal(sourceFile('/assets/monsters/rigs/../missing.png'), undefined);
});
