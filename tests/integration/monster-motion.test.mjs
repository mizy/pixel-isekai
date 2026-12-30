import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import { animation, FAKE_ASSETS, monster, queryOf, scenes, snapshotOf } from './visual-fixtures.mjs';

const { FIELD_BOSSES, WILD, WOLF_POUNCE } = (
  await runnerImport(resolve('src/data/index.ts'), { configFile: false })
).module;
const { monsterMotion, paintMonsterAction, sampleMonsterAtlas } = animation;
const options = { time: 0, camX: 7, camY: 11 };
function record(m, sheets = null, night = 0) {
  const calls = [];
  const ctx = { globalAlpha: 1 };
  for (const op of ['translate', 'rotate', 'scale', 'drawImage', 'fillRect', 'save', 'restore'])
    ctx[op] = (...args) => calls.push([op, ...args]);
  paintMonsterAction(ctx, sheets, m, { ...options, night });
  return calls;
}

test('蓄力接发力不跳姿势，锁定动作优先受击，落点仍在第 9 列', () => {
  const profiles = [
    ...Object.entries(WILD).map(([kind, p]) => [kind, p]),
    ...Object.entries(FIELD_BOSSES).map(([boss, p]) => [p.kind, p, boss]),
    ['forest_wolf', WOLF_POUNCE],
  ];
  for (const [kind, spec, boss] of profiles) {
    const pose = (over) => monsterMotion(kind, 'left', monster(1, kind, over), boss);
    assert.equal(pose({}), undefined);
    const last = pose({ castT: 1e-6 }),
      first = pose({ attackT: 0.4 });
    assert.ok(Math.abs(first.height - last.height) < 1e-4 && Math.abs(first.rotation - last.rotation) < 1e-4);
    assert.deepEqual(pose({ attackT: 0.1, hurtT: 0.12 }), pose({ attackT: 0.1 }));
    for (const [castT, attackT, col] of [
      [spec.windup, 0, 10],
      [0, 0.4, 6],
      [0, 7 / 60, 8],
      [0, 0.1, 9],
    ]) {
      const state = monster(1, kind, { attackT, castT, hurtT: 0.12 });
      assert.equal(sampleMonsterAtlas(kind, state, 0, boss).column, col, boss || kind);
    }
  }
});

test('石像蓄力、下砸与收势反向摆动，WebGPU 与回放同轴，覆盖层不重复画身体', () => {
  for (const dir of ['left', 'right']) {
    const make = (over) => Object.freeze(monster(9, 'goblin', { dir, fieldBoss: 'stone_guardian', ...over }));
    const load = make({ castT: 0.25 }),
      slam = make({ attackT: 0.1 });
    const sprite = (m) =>
      scenes
        .buildWorldSceneInput(queryOf(snapshotOf([m])), FAKE_ASSETS)
        .sprites.find((s) => s.id === 'monster:9');
    const hit = sprite(slam);
    assert.ok(hit.rotation * sprite(load).rotation < 0);
    assert.deepEqual([hit.x, hit.y, hit.sortY, hit.anchorY], [slam.x, slam.y, slam.y, 28 / 32]);
    const calls = record(slam, FAKE_ASSETS.sprites);
    assert.deepEqual(
      calls.find(([op]) => op === 'rotate'),
      ['rotate', hit.rotation],
    );
    assert.deepEqual(
      calls.find(([op]) => op === 'scale'),
      ['scale', hit.stretch.width, hit.stretch.height],
    );
    assert.equal(calls.filter(([op]) => op === 'drawImage').length, 1);
    assert.equal(record(slam).filter(([op]) => op === 'drawImage').length, 0);
    assert.equal(record(slam).filter(([op]) => op === 'fillRect').length, 16);
    assert.equal(record(load).filter(([op]) => op === 'fillRect').length, 12);
    assert.deepEqual(record(make({})), []);
    assert.equal(sprite(make({})).stretch, undefined);
  }
});

test('普通近身立即发力，远程释放前无火花，冲刺不留静止残影', () => {
  const draws = (kind, attackT) => record(monster(1, kind, { attackT })).some(([op]) => op === 'fillRect');
  assert.ok(draws('goblin', 0.4));
  assert.equal(draws('goblin', 0.1), false);
  assert.equal(draws('ruin_acolyte', 7 / 60), false);
  assert.ok(draws('ruin_acolyte', 0.1));
  for (const kind of ['lantern_wisp', 'ruin_acolyte', 'broken_mask']) {
    const fire = wildReaction => record(monster(1, kind, { attackT: 0.1, wildReaction }));
    assert.deepEqual(fire('held_shot'), []);
    assert.ok(fire('emitted').some(([op]) => op === 'fillRect'));
  }
  assert.equal(draws('cave_bat', 0.2), false);
  assert.ok(record(monster(1, 'cave_bat', { attackT: 0.2, targetX: 180 })).length);
});

test('击飞高度与 WebGPU 一致，日夜、闪光与上下镜头只换算一次', () => {
  for (const night of [0, 1])
    for (const flashT of [0, 0.1]) {
      const m = monster(4, 'goblin', { launchT: 0.275, flashT });
      const sprite = snapshotOf([m]).actors.find((a) => a.id === 'monster:4');
      const draw = record(m, FAKE_ASSETS.sprites, night).find(([op]) => op === 'drawImage');
      assert.equal(draw[7] + 28 + options.camY, sprite.y);
      assert.equal(m.y - sprite.y, 18);
    }
});

test('哥布林王下挥中间姿势烘焙可复现，近战与重砸在命中帧落锤', () => {
  const sample = (state) => animation.sampleMonsterFrame('goblin_king', state, 0);
  const pose = (state) => animation.kingAction(monster(1, 'goblin_king', state));
  const keys = new Set();
  for (const bossTelegraph of [0.105, 0.07, 0.05, 0.03, 0.01]) {
    const frame = sample(pose({ bossTelegraph, bossMove:'slam' }));
    assert.equal(frame.column, 7);
    assert.equal(sample(animation.monsterFrameBake(frame)).key, frame.key);
    keys.add(frame.key);
  }
  assert.equal(keys.size, 5);
  assert.equal(sample(pose({ attackT:0.4 })).column, 8);
  assert.equal(sample(pose({ bossSlamT:0.25 })).column, 8);
  assert.equal(sample(pose({ bossSlamT:0.1 })).column, 9);
});
