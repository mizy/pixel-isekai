import test from 'node:test';
import assert from 'node:assert/strict';
import { createProject } from '../../tools/skeleton/studio/project.mjs';
import { buildRagdoll, simulateRagdoll } from '../../tools/skeleton/studio/physics.mjs';

function fixture() {
  const project = createProject();
  project.bones.push({ id: 'ribbon', parent: 'head' });
  const joints = {
    head: { x: 64, y: 20 }, chest: { x: 64, y: 39 }, hips: { x: 64, y: 64 },
    tip: { x: 131, y: 2 },
  };
  for (const side of ['near', 'far']) {
    for (const [name, dx, y] of [
      ['Shoulder', 10, 38], ['Elbow', 17, 52], ['Hand', 23.5, 61],
      ['Hip', 6, 65], ['Knee', 10, 84], ['Foot', 12, 103],
    ]) joints[side + name] = { x: 64 + (side === 'near' ? dx : -dx), y };
  }
  const angles = { 'near-sleeve': 175, 'near-glove': -170 };
  const bones = project.bones.map(({ id, parent }) => ({
    id, x: 1, y: 2, angle: angles[id] ?? 0, parentAngle: angles[parent] ?? 0,
  }));
  const canvas = {};
  canvas.self = canvas;
  return { project, sample: { joints, bones, canvas } };
}

test('exports solved joints, physical hierarchy and hand sockets without renderer state', () => {
  const { project, sample } = fixture();
  const rig = buildRagdoll(project, sample);
  assert.deepEqual(JSON.parse(JSON.stringify(rig)), rig);
  assert.equal(rig.bones.length, 11);
  assert.equal(rig.joints.tip, undefined);
  const seen = new Set();
  for (const b of rig.bones) {
    assert.ok(b.id === 'hips' ? b.parent === null : seen.has(b.parent));
    seen.add(b.id);
    assert.ok(b.mass > 0 && b.capsule.radius > 0);
    assert.ok(b.limits.min < b.localAngle && b.localAngle < b.limits.max);
    for (const name of [b.anchor, b.capsule.from, b.capsule.to]) {
      assert.deepEqual(rig.joints[name], sample.joints[name]);
    }
  }
  for (const id of ['coat', 'scarf', 'ribbon', 'near-blade', 'far-blade', 'root']) {
    assert.ok(!seen.has(id));
  }
  const glove = rig.bones.find(b => b.id === 'near-glove');
  assert.equal(glove.parent, 'near-sleeve');
  assert.equal(glove.localAngle, 15);
  assert.equal(glove.capsule.from, 'nearElbow');
  assert.equal(glove.capsule.to, 'nearHand');
  sample.joints.nearHand.x = 0;
  assert.equal(rig.joints.nearHand.x, 87.5);
  assert.deepEqual(rig.sockets, [
    { bone: 'near-glove', joint: 'nearHand', x: 87.5, y: 61, angle: -170 },
    { bone: 'far-glove', joint: 'farHand', x: 40.5, y: 61, angle: 0 },
  ]);
});

test('rejects missing or corrupt physical pose data', () => {
  const { project, sample } = fixture();
  assert.throws(() => buildRagdoll(project, { ...sample, bones: [] }), /hips/);
  sample.joints.nearHand.y = Infinity;
  assert.throws(() => buildRagdoll(project, sample), /nearHand/);
  delete sample.joints.head;
  assert.throws(() => buildRagdoll(project, sample), /head/);
});

test('fixed steps fall to the floor, preserving links and the original JSON', () => {
  const { project, sample } = fixture();
  const json = JSON.stringify(buildRagdoll(project, sample));
  const rig = JSON.parse(json);
  const start = simulateRagdoll(rig, 0);
  assert.deepEqual(start, simulateRagdoll(rig, 0.01));
  const head = rig.bones.findIndex(b => b.id === 'head');
  assert.deepEqual(start[head], { x1: 64, y1: 39, x2: 64, y2: 20 });
  const fallen = simulateRagdoll(rig, 3);
  assert.deepEqual(fallen, simulateRagdoll(rig, 3));
  assert.equal(JSON.stringify(rig), json);
  assert.ok(fallen[head].y2 > 90);
  assert.ok(fallen.some(s => s.y1 === 112 || s.y2 === 112));
  const length = s => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
  for (const [i, s] of fallen.entries()) {
    assert.ok([s.x1, s.x2].every(x => x >= 0 && x <= 128));
    assert.ok([s.y1, s.y2].every(y => y >= 0 && y <= 112));
    assert.ok(Math.abs(length(s) - length(start[i])) < 1, rig.bones[i].id);
  }
  for (const time of [-1, NaN, Infinity]) {
    assert.throws(() => simulateRagdoll(rig, time), RangeError);
  }
});

test('coincident projected joints and off-frame poses stay finite and bounded', () => {
  const { project, sample } = fixture();
  project.weapon = 'none';
  delete sample.joints.tip;
  sample.joints.nearHip = sample.joints.farHip = sample.joints.hips;
  sample.joints.nearHand = sample.joints.nearElbow;
  for (const p of new Set(Object.values(sample.joints))) p.x -= 55;
  const rig = buildRagdoll(project, sample);
  assert.ok(rig.joints.farHand.x < 0);
  assert.equal(rig.sockets.length, 2);
  for (const time of [0, 0.5, 2]) {
    for (const { x1, y1, x2, y2 } of simulateRagdoll(rig, time)) {
      assert.ok([x1, x2].every(x => x >= 0 && x <= 128));
      assert.ok([y1, y2].every(y => y >= 0 && y <= 112));
    }
  }
});
