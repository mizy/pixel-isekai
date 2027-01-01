import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyCommands, createProject } from '../../tools/skeleton/studio/project.mjs';
import { rigFiles } from '../../tools/skeleton/studio/rig-files.mjs';
import { load } from './load.mjs';

const { loadActorRigs, loadActorClips } = await load('assets');
const { ACTOR_ATLAS: atlas } = await load('data');
const cell = atlas.castCells;
const base = Object.freeze({
  sheet: Object.freeze({ width: 720, height: 156 }),
  shadow: Object.freeze({ u: 0, v: 144 }),
  front: Object.freeze({}),
});
const skins = Object.freeze([undefined, undefined, base]);
const noImage = async () => assert.fail('unexpected PNG request');

function source(patch = {}) {
  const project = createProject();
  const bones = project.bones.map(({ label, ...bone }) => bone);
  bones.push({
    ...bones[0],
    id: '羽毛',
    parent: 'head',
    views: { up: { hidden: true }, right: { pivotY: 2, order: 'front' } },
  });
  const key = { bone: '羽毛', frame: 1, x: -2, y: 3, angle: 12 };
  const clips = project.clips.map(({ name, ...motion }) => motion);
  clips.push({ ...clips[0], id: '挥手', keys: [key, { ...key, view: 'right', angle: 90 }] });
  return {
    version: 1,
    actorId: 'guest',
    cell,
    baseCell: 2,
    resident: true,
    weapon: project.weapon,
    bones,
    clips,
    ...patch,
  };
}

function custom() {
  const rig = source({ image: 'actors/guest/parts.png' });
  rig.bones.at(-1).image = { x: 8, y: 4, width: 192, height: 64 };
  return rig;
}

test('plain skin is shared, bones and named motions are isolated immutable snapshots', async () => {
  const input = source();
  const library = await loadActorRigs([input], skins, noImage);
  const actor = library.find(cell);
  const motion = actor.motion('挥手');
  assert.deepEqual(Object.keys(library).sort(), ['find', 'residentCell']);
  assert.equal(library.residentCell('guest'), cell);
  assert.equal(actor.skin, base);
  assert.equal(actor.actorId, input.actorId);
  assert.equal(actor.weapon, input.weapon);
  assert.equal(actor.motion('missing'), undefined);
  assert.deepEqual(motion, input.clips.at(-1));
  assert.deepEqual(actor.bones, input.bones);
  input.clips.at(-1).keys[1].angle = 4;
  input.clips.at(-1).fps = 44;
  input.bones.at(-1).views.right.pivotY = 7;
  assert.equal(motion.keys[1].angle, 90);
  assert.equal(motion.fps, 12);
  assert.equal(actor.bones.at(-1).views.right.pivotY, 2);
  for (const item of [
    library,
    actor,
    actor.bones,
    actor.bones.at(-1),
    actor.bones.at(-1).views,
    actor.bones.at(-1).views.right,
    motion,
    motion.keys,
    ...motion.keys,
  ])
    assert.ok(Object.isFrozen(item));
  const other = await loadActorRigs([source({ resident: false, cell: 0 })], skins, noImage);
  assert.equal(other.find(cell), undefined);
  assert.equal(other.residentCell('guest'), undefined);
  assert.equal(other.find(0).skin, base);
  assert.equal(library.find(0), undefined);
});

test('one canvas appends the whole PNG and offsets the intact three-view strip once', async (t) => {
  const calls = [];
  const context = { drawImage: (...args) => calls.push(args) };
  const canvas = { getContext: (kind) => (kind === '2d' ? context : null) };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else delete globalThis.document;
  });
  let created = 0;
  globalThis.document = {
    createElement(kind) {
      assert.equal(kind, 'canvas');
      created++;
      return canvas;
    },
  };
  const input = custom();
  const png = { naturalWidth: 200, naturalHeight: 68 };
  const pending = loadActorRigs([input], skins, async (path) => {
    assert.equal(path, input.image);
    return png;
  });
  input.clips.at(-1).keys[0].x = 100;
  const actor = (await pending).find(cell);
  assert.equal(actor.motion('挥手').keys[0].x, -2);
  assert.equal(created, 1);
  assert.equal(actor.skin.sheet, canvas);
  assert.equal(actor.skin.shadow, base.shadow);
  assert.equal(actor.skin.front, base.front);
  assert.deepEqual([canvas.width, canvas.height], [720, 224]);
  assert.deepEqual(calls, [
    [base.sheet, 0, 0],
    [png, 0, 156],
  ]);
  const region = actor.bones.at(-1).image;
  assert.deepEqual(region, { x: 8, y: 160, width: 192, height: 64 });
  assert.equal(input.bones.at(-1).image.y, 4);
  assert.ok(Object.isFrozen(region));
  assert.ok(Object.isFrozen(actor.skin));
  input.bones.at(-1).image.width = 1;
  assert.equal(region.width, 192);
});

test('missing base and failed PNG leave no owner or redirect and preserve other actors', async () => {
  const requests = [];
  const missing = { ...custom(), cell: cell + 1, actorId: 'missing', baseCell: 6 };
  const valid = source({ cell: cell + 2, actorId: 'valid' });
  const library = await loadActorRigs([missing, custom(), valid], skins, async (path) => {
    requests.push(path);
    return null;
  });
  assert.deepEqual(requests, ['actors/guest/parts.png']);
  for (const input of [missing, custom()]) {
    assert.equal(library.find(input.cell), undefined);
    assert.equal(library.residentCell(input.actorId), undefined);
  }
  assert.equal(library.find(valid.cell).skin, base);
  assert.equal(library.residentCell('valid'), valid.cell);
});

test('real baked idle and live rig coexist only with matching resident and cell ownership', async () => {
  const input = source();
  const { actorId } = input;
  const action = 'custom:idle';
  const hand = { x: 20, y: 30 };
  const manifest = ['down', 'right', 'up'].map((dir, row) => ({
    actorId,
    action,
    dir,
    index: 0,
    frameId: [actorId, dir, action, 0].join('/'),
    durationMs: 80,
    loop: true,
    x: 0,
    y: row * atlas.cell,
    width: atlas.cell,
    height: atlas.cell,
    foot: { x: atlas.cell / 2, y: atlas.foot },
    nearHand: hand,
    farHand: hand,
    cast: hand,
  }));
  const clips = await loadActorClips(
    [{ actorId, cell, resident: true, image: 'idle.png', manifest }],
    async () => ({ naturalWidth: atlas.cell, naturalHeight: atlas.cell * 3 }),
  );
  const library = await loadActorRigs([input], skins, noImage, clips);
  assert.equal(library.residentCell(actorId), clips.residentCell(actorId));
  assert.equal(library.find(cell).actorId, clips.owner(cell));
  await assert.rejects(loadActorRigs([source({ actorId: 'other' })], skins, noImage, clips), /actor cell/);
  await assert.rejects(loadActorRigs([source({ cell: cell + 1 })], skins, noImage, clips), /resident ID/);
});

test('the entire batch is checked before loading even when a missing image would skip registration', async () => {
  for (const next of [source({ actorId: 'other' }), source({ cell: cell + 1 })]) {
    await assert.rejects(loadActorRigs([custom(), next], [], noImage), /duplicate/);
  }
  const invalid = source();
  invalid.bones.pop();
  await assert.rejects(loadActorRigs([custom(), invalid], skins, noImage), /key bone/);
});

test('strict runtime fields, topology, views, motion ranges and references reject malformed data', async () => {
  const edits = [
    (s) => {
      s.version = 2;
    },
    (s) => {
      s.cell = cell - 1;
    },
    (s) => {
      s.cell = Number.MAX_SAFE_INTEGER + 1;
    },
    (s) => {
      s.actorId = 'a/b';
    },
    (s) => {
      s.baseCell = 16;
    },
    (s) => {
      s.resident = 1;
    },
    (s) => {
      s.weapon = 'axe';
    },
    (s) => {
      s.bones[0].label = 'root';
    },
    (s) => {
      s.bones[0].parent = 'hips';
    },
    (s) => {
      s.bones[2].parent = 'root';
    },
    (s) => {
      s.bones.splice(4, 1);
    },
    (s) => {
      s.bones.unshift(s.bones.pop());
    },
    (s) => {
      s.bones.push(s.bones[0]);
    },
    (s) => {
      s.bones[1].pivotY = NaN;
    },
    (s) => {
      s.bones.at(-1).views.left = {};
    },
    (s) => {
      s.bones.at(-1).views.up.hidden = 0;
    },
    (s) => {
      s.bones.at(-1).views.right.angle = Infinity;
    },
    (s) => {
      s.bones.at(-1).views.right.order = 'top';
    },
    (s) => {
      s.bones[0].image = { x: 0, y: 0, width: 1, height: 1 };
    },
    (s) => {
      s.clips.find((c) => c.id === 'idle').base = 'run';
    },
    (s) => {
      s.clips.find((c) => c.id === 'idle').id = 'wait';
    },
    (s) => {
      s.clips = [];
      s.resident = false;
    },
    (s) => {
      s.clips.push(s.clips[0]);
    },
    (s) => {
      s.clips[0].id = 'constructor';
    },
    (s) => {
      s.clips[0].name = '斜斩';
    },
    (s) => {
      s.clips[0].base = 'fly';
    },
    (s) => {
      s.clips[0].fps = 61;
    },
    (s) => {
      s.clips[0].fps = 0;
    },
    (s) => {
      s.clips[0].frames = 1;
    },
    (s) => {
      s.clips[0].frames = 65;
    },
    (s) => {
      s.clips[0].loop = 1;
    },
    (s) => {
      s.clips.at(-1).keys[1].view = 'left';
    },
    (s) => {
      delete s.clips.at(-1).keys[1].view;
    },
    (s) => {
      s.clips.at(-1).keys[0].bone = 'missing';
    },
    (s) => {
      s.clips.at(-1).keys[0].frame = 12;
    },
    (s) => {
      s.clips.at(-1).keys[0].x = Infinity;
    },
    (s) => {
      delete s.bones[0];
    },
    (s) => Object.defineProperty(s, 'cell', { get: () => cell }),
  ];
  for (const edit of edits) {
    const input = source();
    edit(input);
    await assert.rejects(loadActorRigs([input], skins, noImage), /Invalid actor rig/, String(edit));
  }
});

test('invalid paths, oversized or fractional regions and out-of-sheet pixels fail before drawing', async () => {
  for (const image of [
    '../file.png',
    '/file.png',
    'file.jpg',
    'https://host/file.png',
    'data:image/png;base64,a',
  ]) {
    await assert.rejects(loadActorRigs([source({ image })], skins, noImage), /PNG path/);
  }
  for (const patch of [{ width: 2049 }, { height: 2049 }, { x: -1 }, { y: 0.5 }, { width: 0 }]) {
    const input = custom();
    Object.assign(input.bones.at(-1).image, patch);
    await assert.rejects(loadActorRigs([input], skins, noImage), /region/);
  }
  for (const [naturalWidth, naturalHeight] of [
    [199, 68],
    [200, 67],
    [4097, 68],
    [200, 4097],
    [200, 3941],
    [0, 68],
  ]) {
    await assert.rejects(
      loadActorRigs([custom()], skins, async () => ({ naturalWidth, naturalHeight })),
      /outside PNG|dimensions|exceeds 4096/,
    );
  }
});

for (const [actorId, cell] of [['mira', 2], ['rosa', 6]]) {
  test(actorId + ' can add a gesture to the published walk cell without claiming a new resident', async () => {
    const { readFile } = await import('node:fs/promises');
    const {readResidentSources}=await import('../../scripts/ai-art/bake-residents.mjs');
    const {bakeResident}=await import('../../tools/skeleton/resident-walk.mjs');
    const {manifest}=bakeResident(cell,readResidentSources());
    const walk = { actorId: manifest[0].actorId, cell, image: 'fixture/' + cell + '.png', manifest };
    const clips = await loadActorClips([walk], async () => ({ naturalWidth: 768, naturalHeight: 288 }));
    const project = applyCommands(createProject(), [
      { op: 'character', cell, weapon: 'none' },
      { op: 'target', actorId, cell },
      { op: 'addClip', id: 'beacon', name: '挥手', base: 'guard', frames: 10, fps: 10, loop: true },
      { op: 'setKey', clip: 'beacon', frame: 5, bone: 'near-glove', angle: 35 },
    ]);
    const [file] = await rigFiles(null, project);
    const rig = JSON.parse(Buffer.from(file.base64, 'base64').toString());
    const bases = [];
    bases[cell] = base;
    const rigs = await loadActorRigs([rig], bases, noImage, clips);
    assert.equal(rigs.find(cell).motion('beacon').keys[0].angle, 35);
    assert.ok(clips.find(cell, 'walk'));
    assert.equal(rigs.residentCell(actorId), undefined);
    await assert.rejects(loadActorRigs([{ ...rig, actorId: 'guest' }], bases, noImage, clips), /Conflicting actor cell/);
  });
}

test('the complete default town cast loads through the workshop validator and uses the authored arm', async () => {
  const { townRigs } = await load('assets');
  const library = await loadActorRigs(townRigs, Array(cell).fill(base), noImage);
  const {createWorldQuery}=await load('world');
  assert.deepEqual(new Set(townRigs.map(r=>r.actorId)),new Set(createWorldQuery().npcSpawns.map(r=>r.id)));
  for (const {cell:i} of townRigs) {
    const actor = library.find(i);
    const gesture = actor.motion('greet');
    assert.equal(gesture.loop, false);
    assert.equal(actor.motion('walk'), undefined);
    assert.equal(gesture.keys[0].angle, 0);
    assert.equal(gesture.keys.at(-1).angle, 0);
    assert.ok(gesture.keys.some(key => key.bone === 'near-sleeve' && key.angle < -30));
    assert.equal(actor.bones.find(b => b.id === 'near-glove').parent, 'near-sleeve');
  }
});
