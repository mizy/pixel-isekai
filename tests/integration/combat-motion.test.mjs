import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animation, assets, FAKE_ASSETS, scenes } from './visual-fixtures.mjs';

const feet = { x: 100, y: 130 };
const pose = { dir: 'right', time: 0, stride: 0.1, phase: 0, moving: false, weapon: 'iron_sword' };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b);
function setup(t) {
  const original = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }),
  };
  t.after(() => {
    if (original) globalThis.document = original;
    else delete globalThis.document;
  });
  const sheet = { width: 384, height: 384, complete: true };
  const skins = [assets.bindHero(sheet), assets.bindHero(sheet)];
  for (const id of [2, 6]) skins[id] = assets.bindResidentSkin({ naturalWidth: 720, naturalHeight: 144 }, id);
  const actors = { ...FAKE_ASSETS.actors, hero: sheet, royal: sheet, skill: sheet, royalSkill: sheet, skins };
  return (id, fields) =>
    animation.sampleActorRig(actors, id, { ...pose, ...fields }, feet, scenes.WORLD_ACTOR_SCALE);
}

test('three strike tracks cross contact in the requested direction for every outfit and resident', (t) => {
  const rig = setup(t);
  for (const cell of [0, 1, 2, 6])
    for (const [dir, x, y] of [
      ['left', -1, 0],
      ['right', 1, 0],
      ['up', 0, -1],
      ['down', 0, 1],
    ]) {
      for (const stage of [0, 1, 2]) {
        const sample = (strike) => rig(cell, { strike, dir, stage }).live;
        const current = sample(0);
        const blade = current.layers.find((b) => b.name === 'near-blade');
        close(blade.x, current.nearHand.x);
        close(blade.y, current.nearHand.y);
        close(current.tip.x - blade.x, x * blade.scaleY * blade.part.tipLength);
        close(current.tip.y - blade.y, y * blade.scaleY * blade.part.tipLength);
        assert.equal(current.echoes.length, 3);
        assert.equal(sample(1).echoes.length, 0);
        for (let i = -20; i <= 20; i++) {
          const frame = sample(i / 20);
          assert.ok(frame.tip.y <= feet.y, 'blade under terrain');
          for (const bone of frame.layers) assert.ok(Number.isFinite(bone.rotation) && bone.scaleY > 0);
        }
        const initial = rig(cell, { dir }).live;
        for (const phase of [-1, 1]) {
          close(sample(phase).tip.x, initial.tip.x);
          close(sample(phase).tip.y, initial.tip.y);
        }
      }
    }
});

test('first cuts down, second rises, third loads deeper and follows through', (t) => {
  const rig = setup(t);
  for (const cell of [0, 2, 6]) {
    const swing = (stage, strike) => rig(cell, { stage, strike }).live;
    assert.ok(swing(0, -0.12).tip.y < swing(0, 0.12).tip.y);
    assert.ok(swing(1, -0.12).tip.y > swing(1, 0.12).tip.y);
    assert.ok(swing(2, -0.31).joints.hips.y < swing(0, -0.31).joints.hips.y);
    assert.ok(swing(2, 0.3).joints.hips.y > swing(0, 0.3).joints.hips.y);
  }
});

test('guard and dodge pose inputs are reversible, isolated from attack and never change gameplay position', (t) => {
  const rig = setup(t);
  for (const cell of [0, 2, 6]) {
    const initial = rig(cell, {}).live;
    const defend = (kind, progress) => rig(cell, { strike: 0, defense: { kind, progress } }).live;
    const guard = defend('guard', 1);
    assert.ok(guard.tip.y < guard.nearHand.y);
    assert.deepEqual(guard.echoes, []);
    assert.ok(defend('dodge', 0.5).head.x < initial.head.x);
    for (const frame of [defend('dodge', 1), defend('guard', 0), rig(cell, {}).live]) {
      close(frame.tip.x, initial.tip.x);
      close(frame.tip.y, initial.tip.y);
    }
  }
  assert.deepEqual(feet, { x: 100, y: 130 });
  assert.equal(rig(3, { strike: 0 }).live, undefined);
  assert.equal(rig(2, { weapon: undefined, moving: true }).live, undefined);
});

test('spear thrusts share live rig and contact clock while retaining straight tip and sweep distinction', t => {
  const rig = setup(t);
  for (const [dir, x, y] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
    const thrust = phase => rig(0, { weapon: 'traveler_spear', dir, stage: 0, strike: phase }).live;
    const second = phase => rig(0, { weapon: 'traveler_spear', dir, stage: 1, strike: phase }).live;
    const first = thrust(0), contact2 = second(0);
    for (const frame of [first, contact2]) {
      const blade = frame.layers.find(b => b.name === 'near-blade');
      assert.equal(blade.part.x, 720);
      close(frame.tip.x - blade.x, x * blade.scaleY * blade.part.tipLength);
      close(frame.tip.y - blade.y, y * blade.scaleY * blade.part.tipLength);
      assert.ok(frame.tip.y <= feet.y);
    }
    for (const phase of [-1, -0.5, 0, 0.2, 0.6, 1]) {
      const frame = thrust(phase);
      assert.ok(frame.tip.y <= feet.y);
      assert.ok(frame.layers.every(b => Number.isFinite(b.rotation) && b.scaleY > 0));
    }
  }
  const jabAfter = rig(0, { weapon: 'traveler_spear', dir: 'right', stage: 0, strike: 0.2 }).live;
  const sweepAfter = rig(0, { weapon: 'traveler_spear', dir: 'right', stage: 2, strike: 0.2 }).live;
  assert.notEqual(jabAfter.layers.find(b => b.name === 'near-blade').rotation, sweepAfter.layers.find(b => b.name === 'near-blade').rotation);
});

test('踢石时支撑脚不滑，左右腿朝向镜像，收脚回到原站姿', t=>{
  const rig=setup(t);
  for(const dir of ['right','left','up','down']) {
    const sample=kick=>rig(0,{dir,kick}).live;
    const rest=sample(undefined), start=sample(0), end=sample(1);
    assert.deepEqual(start.farFoot,rest.farFoot);
    assert.deepEqual(end.nearFoot,rest.nearFoot);
    assert.ok(start.nearFoot.y<rest.nearFoot.y);
    if(dir==='left'||dir==='right')
      assert.ok((start.nearFoot.x-rest.nearFoot.x)*(dir==='right'?1:-1)>0);
  }
});
