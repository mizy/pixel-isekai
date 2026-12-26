import { load } from '../integration/load.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createProject, validateProject, applyCommands } from '../../tools/skeleton/studio/project.mjs';
const {
  sampleRigKey: sampleKey,
  rigView: canonicalView,
  rigBinding: viewBinding,
  rigDrawOrder: drawOrder,
} = await load('animation');

const set = { op: 'setView', id: 'head', view: 'right' };
const add = { op: 'setKey', clip: 'strike1', bone: 'head', frame: 3 };
test('facing adjustments stay local, compose with later base edits and clear independently', () => {
  const base = createProject();
  const p = applyCommands(base, [
    { ...set, pivotX: -3, y: 4, angle: 15, order: 'front', hidden: true },
    { ...set, angle: 11 },
    { op: 'updateBone', id: 'head', pivotX: 20, y: 2, angle: -4 },
    { ...set, view: 'up', angle: 20 },
  ]);
  const head = p.bones.find((b) => b.id === 'head');
  for (const dir of ['left', 'right']) {
    const b = viewBinding(head, dir);
    assert.deepEqual([b.pivotX, b.y, b.angle, b.order, b.hidden], [17, 6, 7, 'front', true]);
  }
  assert.equal(viewBinding(head, 'down').angle, -4);
  assert.equal(viewBinding(head, 'up').angle, 16);
  const restored = applyCommands(p, [{ ...set, op: 'clearView' }]).bones.find((b) => b.id === 'head');
  assert.equal(viewBinding(restored, 'right').angle, -4);
  assert.equal(viewBinding(restored, 'up').angle, 16);
  assert.deepEqual(base, createProject());
});
test('independent key layers interpolate, mirror and delete by view', () => {
  const p = applyCommands(createProject(), [
    { ...add, x: 3 },
    { ...add, view: 'right', x: 5 },
    { ...add, view: 'right', frame: 7, x: 9 },
    { ...add, view: 'up', x: 23 },
  ]);
  const clip = p.clips[0];
  assert.equal(sampleKey(clip, 'head', 5).x, 3);
  assert.equal(sampleKey(clip, 'head', 5, canonicalView('left')).x, 7);
  assert.equal(sampleKey(clip, 'head', 5, 'down').x, 0);
  assert.equal(sampleKey(clip, 'head', 5, 'up').x, 23);
  const removed = applyCommands(p, [{ ...add, op: 'removeKey', view: 'right' }]).clips[0];
  assert.equal(sampleKey(removed, 'head', 3, 'right').x, 9);
  assert.equal(sampleKey(removed, 'head', 3).x, 3);
  assert.throws(() => applyCommands(p, [{ ...add, op: 'removeKey', view: 'down' }]));
});
test('unknown, out-of-schema and malformed overrides cannot be imported or executed', () => {
  for (const patch of [
    { view: 'left', angle: 1 },
    { hidden: 1 },
    { pivotX: '1' },
    { x: NaN },
    { order: 'other' },
    { parent: 'hips' },
    {},
  ]) {
    assert.throws(() => applyCommands(createProject(), [{ ...set, ...patch }]));
  }
  for (const views of [
    { right: { order: 'other' } },
    { up: { x: Infinity } },
    { left: {} },
    { right: { image: 'external' } },
    null,
  ]) {
    const p = createProject();
    p.bones[3].views = views;
    assert.throws(() => validateProject(p));
  }
  assert.throws(() => applyCommands(createProject(), [{ ...add, view: 'left' }]));
  assert.throws(() => applyCommands(createProject(), [{ op: 'updateBone', id: 'head', order: 'none' }]));
});
test('the hand occludes its own grip, attached hats follow the head, explicit planes win', () => {
  const solved = new Map();
  for (const [id, parent] of [
    ['root', null],
    ['near-glove', 'root'],
    ['lamp', 'near-glove'],
    ['head', 'root'],
    ['cap', 'head'],
  ]) {
    solved.set(id, { definition: { id, parent, image: id === 'root' ? null : 'png' } });
  }
  const layers = ['near-glove', 'head'].map((name) => ({ name }));
  assert.deepEqual(drawOrder(layers, solved), ['lamp', 'near-glove', 'head', 'cap']);
  assert.deepEqual(drawOrder([...layers].reverse(), solved), ['head', 'cap', 'lamp', 'near-glove']);
  solved.get('lamp').definition.order = 'front';
  solved.get('cap').definition.order = 'back';
  assert.deepEqual(drawOrder(layers, solved), ['cap', 'near-glove', 'head', 'lamp']);
});
