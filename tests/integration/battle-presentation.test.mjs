import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import { animation, assets, FAKE_ASSETS } from './visual-fixtures.mjs';
const read = async (name) => (await runnerImport(resolve(name), { configFile: false })).module;
const { contactSurface, strikeFeedback } = await read('src/data/index.ts');
const { cameraImpulse, createCamera } = await read('src/graphics/index.ts');
const { createBattleActions } = await read('src/combat/index.ts');
const { battleCues } = await read('tools/replay/sound.mjs');

test('主角和薇拉共享手掌、镜像挂点和实际剑尖，动作结束后没有残留', (t) => {
  const old = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }) };
  t.after(() => {
    if (old) globalThis.document = old;
    else delete globalThis.document;
  });
  const sheet = { width: 384, height: 384, complete: true };
  const skins = [assets.bindHero(sheet)];
  skins[10] = assets.bindResidentSkin({ naturalWidth: 720, naturalHeight: 144 }, 10);
  const actors = { ...FAKE_ASSETS.actors, hero: sheet, skill: sheet, skins };
  for (const cell of [0, 10])
    for (const dir of ['left', 'right', 'down', 'up'])
      for (const stage of [0, 1, 2]) {
        const rig = (strike) =>
          animation.sampleActorRig(
            actors,
            cell,
            { dir, strike, stage, weapon: 'iron_sword', stride: 0, time: 0, phase: 0, moving: false },
            { x: 100, y: 120 },
            0.85,
          ).live;
        const live = rig(0),
          blade = live.layers.find((v) => v.name === 'near-blade');
        assert.deepEqual([blade.x, blade.y], [live.nearHand.x, live.nearHand.y]);
        const path = animation.bladePath(live);
        assert.equal(path.length, 4);
        assert.deepEqual(path.at(-1), live.tip);
        assert.ok(path.every((v) => Number.isFinite(v.x + v.y)));
        assert.deepEqual(animation.bladePath(rig(1)), []);
        assert.notDeepEqual(rig(-0.4).joints.hips, live.joints.hips);
      }
});

test('真实接触才停顿，原有停顿抵扣，三种强度都按时收招', () => {
  for (const stage of [0, 1, 2]) {
    const hold = strikeFeedback(stage).hold;
    const sample = (age, hit, credit = 0) =>
      animation.sampleStrike(0.1 + age, 0.1, 0.45, stage, hit, false, credit).strike;
    assert.equal(sample(hold * 0.8, true), 0);
    assert.ok(sample(hold * 0.8, false) > 0);
    assert.ok(sample(hold * 0.8, true, hold) > 0);
    assert.ok(Math.abs(sample(0.35, true) - 1) < 1e-8);
  }
  assert.ok(strikeFeedback(2, true).hold > strikeFeedback(2).hold);
});

test('狼类预备、落地及受击共享脚底，王的受击更稳，方向冲击取最强且按时结束', () => {
  const wolf = { kind: 'forest_wolf', attackT: 0, castT: 0, hurtT: 0 };
  const king = { ...wolf, wolfKing: true };
  assert.deepEqual(contactSurface(wolf), { material: 'fur', massive: false });
  assert.deepEqual(contactSurface(king), { material: 'fur', massive: true });
  assert.deepEqual(animation.wolfMotion(wolf), { width: 1, height: 1 });
  for (const extra of [{ attackT: 0.05 }, { castT: 0.4 }])
    assert.ok(animation.wolfMotion({ ...wolf, ...extra }).height < 1);
  assert.ok(
    animation.wolfMotion({ ...king, hurtT: 0.12 }).height > animation.wolfMotion({ ...wolf, hurtT: 0.12 }).height,
  );
  const camera = createCamera();
  camera.shake(2, 0.12, Math.PI / 2);
  camera.shake(0.5, 0.3, 0);
  assert.equal(camera.offset(0).y, 2);
  assert.equal(cameraImpulse(0, 40, 0.1, 0).x, 3);
  camera.advance(0.12);
  assert.deepEqual(camera.offset(0), { x: 0, y: 0 });
});

test('挥空只有风声，跨帧群攻保留最强命中，反向跳转和重复采样静音', () => {
  const cues = battleCues({
    hz: 60,
    roster: [{ weapon: 'iron_sword' }, { kind: 'forest_wolf', wolfKing: true }, { kind: 'slime' }],
    events: [
      { tick: 2, kind: 'swing', actor: 0, value: 2 },
      { tick: 13, kind: 'crit', actor: 0, target: 1 },
      { tick: 13, kind: 'hit', actor: 0, target: 2 },
    ],
  });
  const log = [],
    record = (v) => log.push(v);
  cues(0, 2, record);
  cues(2, 2, record);
  cues(2, 1, record);
  assert.deepEqual(
    log.map((v) => v.kind),
    ['swing'],
  );
  cues(10, 15, record);
  assert.equal(log.length, 2);
  assert.deepEqual(log[1], { kind: 'contact', material: 'fur', massive: true, heavy: true, critical: true });
});

test('动作事实只保留首次接触的快照，下一次挥击、重置和销毁都会清除', () => {
  const actions = createBattleActions();
  actions.beginSwing();
  actions.stop(0.036, 0);
  actions.hit(0.1, true, Math.PI);
  const first = actions.swingContact;
  assert.deepEqual(first, { elapsed: 0.1, critical: true, angle: Math.PI, freeze: actions.freeze });
  assert.ok(Object.isFrozen(first));
  actions.resume(1);
  actions.hit(0.11, false, 0);
  assert.equal(actions.swingContact, first);
  assert.ok(first.freeze > 0);
  actions.beginSwing();
  assert.equal(actions.swingContact, null);
  actions.hit(0.15);
  assert.equal(actions.swingContactAt, 0.15);
  actions.reset();
  assert.equal(actions.swingContact, null);
  actions.hit(0.13);
  actions.dispose();
  actions.hit(0.25);
  assert.equal(actions.swingContact, null);
});
