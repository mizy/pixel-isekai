import { load } from '../integration/load.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCommands,
  createProject,
  describeCommands,
  validateProject,
} from '../../tools/skeleton/studio/project.mjs';
const { sampleRigKey: sampleKey } = await load('animation');

const key = (frame, x) => ({ bone: 'head', frame, x, y: -x, angle: x * 10 });
const tail = { op: 'addBone', id: 'tail', label: '尾', parent: 'hips' };
const bind = (image) => ({ op: 'bindImage', id: 'head', image });

test('defaults are independent, ordered and round trip without normalization', () => {
  const p = createProject();
  assert.equal(validateProject(p), p);
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
  assert.deepEqual([p.name, p.cell, p.dir, p.weapon], ['晨星剑士', 0, 'right', 'apprentice_sword']);
  assert.equal(p.bones.length, 16);
  assert.equal(p.bones.find((b) => b.id === 'far-blade').parent, 'far-glove');
  assert.deepEqual(
    p.clips.map((c) => c.id),
    ['strike1', 'strike2', 'strike3', 'idle', 'walk', 'run', 'cast', 'jump', 'dash', 'guard', 'dodge'],
  );
  assert.deepEqual([p.clips[0].frames, p.clips[0].fps], [12, 12]);
  p.clips[0].keys.push(key(0, 1));
  assert.deepEqual(createProject().clips[0].keys, []);
});

test('unordered sparse keys support clamping, fractional frames and both sides of the seam', () => {
  const clip = { frames: 12, loop: false, keys: [key(10, 10), { ...key(6, 99), bone: 'hips' }, key(2, 2)] };
  const original = structuredClone(clip.keys);
  assert.deepEqual(sampleKey(clip, 'head', 0), { x: 2, y: -2, angle: 20 });
  assert.deepEqual(sampleKey(clip, 'head', 5.5), { x: 5.5, y: -5.5, angle: 55 });
  assert.equal(sampleKey(clip, 'head', 20).x, 10);
  clip.loop = true;
  assert.deepEqual(
    [-1, 0, 1, 2, 10, 11, 12].map((t) => sampleKey(clip, 'head', t).x),
    [8, 6, 4, 2, 10, 8, 6],
  );
  assert.equal(sampleKey(clip, 'hips', 1).x, 99);
  assert.deepEqual(sampleKey(clip, 'coat', 5), { x: 0, y: 0, angle: 0 });
  assert.deepEqual(clip.keys, original);
});

test('published example executes as JSON, edits bindings and removes keys and custom objects', () => {
  const { examples } = JSON.parse(JSON.stringify(describeCommands()));
  const p = createProject();
  const edited = applyCommands(p, examples.slice(0, 7));
  assert.equal(edited.bones.at(-1).angle, 12);
  assert.match(edited.bones.at(-1).image, /^data:image\/png/);
  assert.equal(edited.clips.at(-1).fps, 16);
  assert.equal(sampleKey(edited.clips.at(-1), 'tail', 0).angle, 15);
  const cleared = applyCommands(edited, [examples[7]]);
  assert.deepEqual(cleared.clips.at(-1).keys, []);
  assert.equal(edited.clips.at(-1).keys.length, 1);
  assert.deepEqual(applyCommands(p, examples), {
    ...createProject(),
    name: '星',
    cell: 1,
    dir: 'left',
    weapon: 'none',
  });
  assert.deepEqual(p, createProject());
});

test('replacement clears omitted components, deleting a leaf prunes every clip', () => {
  const address = { op: 'setKey', clip: 'idle', bone: 'tail', frame: 1 };
  const p = applyCommands(createProject(), [
    tail,
    { ...address, angle: 30 },
    { ...address, x: 3 },
    { ...address, clip: 'walk' },
  ]);
  assert.deepEqual(p.clips.find((c) => c.id === 'idle').keys, [
    { bone: 'tail', frame: 1, x: 3, y: 0, angle: 0 },
  ]);
  assert.deepEqual(applyCommands(p, [{ op: 'removeBone', id: 'tail' }]), createProject());
});

test('invalid structural edits fail atomically', () => {
  const p = createProject();
  for (const op of [
    tail,
    { op: 'removeBone', id: 'head' },
    { op: 'updateBone', id: 'tail', parent: 'tail' },
    { op: 'updateBone', id: 'head', parent: 'root' },
    { op: 'updateClip', id: 'idle', frames: 65 },
    { op: 'setKey', clip: 'idle', bone: 'missing', frame: 0 },
    { op: 'removeKey', clip: 'idle', bone: 'head', frame: 0 },
    { op: 'character', dir: 'north' },
    { op: 'character', cell: 16 },
    { op: 'character', cell: 3.5 },
    JSON.parse('{"op":"character","__proto__":{"polluted":true}}'),
    { op: 'constructor' },
    { ...tail, id: '__proto__' },
    { ...tail, id: '../bad' },
  ])
    assert.throws(() => applyCommands(p, [tail, op]), /ops\[1\]/);
  assert.throws(
    () => applyCommands(p, [tail, { ...tail, id: 'tip', parent: 'tail' }, { op: 'removeBone', id: 'tail' }]),
    /子骨骼/,
  );
  assert.deepEqual(p, createProject());
  assert.equal({}.polluted, undefined);
});

test('raw editor JSON cannot bypass validation', () => {
  for (const mutate of [
    (p) => {
      p.version = 2;
    },
    (p) => {
      p.weapon = 'bow';
    },
    (p) => {
      p.bones[0].x = Infinity;
    },
    (p) => p.bones.pop(),
    (p) => p.bones.reverse(),
    (p) => p.clips.push(p.clips[0]),
    (p) => {
      p.clips[0].fps = 0;
    },
    (p) => {
      p.clips[0].base = 'fly';
    },
    (p) => p.clips[0].keys.push(key(12, 1)),
    (p) => p.clips[0].keys.push(key(1, 2), key(1, 4)),
    (p) => {
      p.bones[0].path = 'file.png';
    },
  ]) {
    const p = createProject();
    mutate(p);
    assert.throws(() => validateProject(p));
  }
});

test('only bounded inline PNG/WebP bindings, null unbinds', () => {
  const webp = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
  const p = applyCommands(createProject(), [bind(webp)]);
  assert.equal(p.bones.find((b) => b.id === 'head').image, webp);
  assert.deepEqual(applyCommands(p, [bind(null)]), createProject());
  for (const image of [
    'file:///tmp/x.png',
    'https://example.org/x.png',
    'data:image/svg+xml;base64,AAAA',
    'data:image/png;base64,!!!!',
    'data:image/png;base64,AAAA',
    webp.replace('webp', 'png'),
    webp.slice(0, -8),
    'data:image/png;base64,' + 'A'.repeat(1400000),
  ])
    assert.throws(() => applyCommands(p, [bind(image)]), /1 MiB/);
});

test('the destination actor never changes the source parts, invalid identities cannot escape a batch', () => {
  const base = createProject();
  const target = { op: 'target', cell: 17, actorId: 'guard-β' };
  const p = applyCommands(base, [target]);
  assert.equal(p.cell, 0);
  assert.deepEqual(p.target, { cell: 17, actorId: 'guard-β' });
  assert.equal(Object.hasOwn(base, 'target'), false);
  for (const patch of [
    { cell: -1 },
    { cell: 0.5 },
    { actorId: '../guest' },
    { actorId: '__proto__' },
    { actorId: '' },
  ]) {
    assert.throws(() => applyCommands(base, [target, { ...target, ...patch }]), /ops\[1\]/);
  }
  assert.throws(() => validateProject({ ...p, target: null }));
});
