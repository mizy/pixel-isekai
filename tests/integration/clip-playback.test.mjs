import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bakeRig } from '../../scripts/ai-art/actor-bake.mjs';
import { exampleRig } from '../../tools/art/rig-example.mjs';
import { load } from './load.mjs';

const { loadActorClips } = await load('assets');
const { sampleActorRig, frameAttachment } = await load('animation');
const { rig, clip, images } = exampleRig();
const { manifest, sheet } = bakeRig(rig, clip, images);
const asset = { naturalWidth: sheet.w, naturalHeight: sheet.h };
const src = { cell: 0, actorId: rig.actorId, image: 'atlas.png', manifest };
const pose = { moving: true, dir: 'left', time: 0, phase: 0, stride: 0, hurt: 0.8 };
const origin = { x: 40, y: 60 };

test('baked sheet and attachments share the sampled frame, pivot and reflection', async () => {
  const rows = structuredClone(manifest);
  const clips = await loadActorClips([{ ...src, manifest: rows }], async () => asset);
  rows[8].cast.x = 0;
  const sampled = sampleActorRig({ clips }, 0, pose, origin, 2);
  assert.deepEqual([sampled.frame.sheet, sampled.frame.sx, sampled.frame.sy], [asset, 0, 96]);
  assert.equal(sampled.body.mirror, true);
  assert.notEqual(sampled.body.rotation, 0);
  assert.deepEqual(sampled.attachment('cast'), frameAttachment(sampled.body, manifest[8].cast));
  assert.equal(sampled.attachment('farHand').layer, 'far');
  assert.equal(sampled.attachment('nearHand').fallback, false);
  const back = sampleActorRig({ clips }, 0, { ...pose, dir: 'up', stride: 0.5 }, origin, 1);
  assert.equal(back.frame.sy, 192);
  assert.notEqual(back.frame.sx, 0);
  const legacy = sampleActorRig({ clips, hero: asset }, 0, { ...pose, moving: false }, origin, 1);
  assert.equal(legacy.attachment('cast').fallback, true);
});

test('invalid identities, rectangles, pivots and cross-actor bindings cannot publish a clip', async () => {
  for (const patch of [
    { frameId: 'wrong' },
    { actorId: 'other' },
    { foot: { x: 0, y: 0 } },
    { x: 1 },
    { durationMs: 0 },
    { nearHand: { x: 1.5, y: 2 } },
  ]) {
    const rows = structuredClone(manifest);
    Object.assign(rows[1], patch);
    await assert.rejects(loadActorClips([{ ...src, manifest: rows }], async () => asset));
  }
  await assert.rejects(loadActorClips([src, src], async () => asset));
  assert.equal((await loadActorClips([src], async () => null)).find(0, 'walk'), undefined);
});

test('scene retains the original burst after particle arena reuse and disposal', async () => {
  const { createParticleCloud } = await load('effects');
  const { createCpuArena } = await load('memory');
  const pool = createParticleCloud(createCpuArena(64), 2);
  assert.equal(pool.snapshot(), undefined);
  pool.spawn({ x: 1, y: 2, size: 3, gravity: 0, vx: 0, vy: 0, color: '#ffe', life: 1, maxLife: 2 });
  const frame = pool.snapshot();
  pool.clear();
  pool.spawn({ x: 5, y: 6, size: 7, gravity: 0, vx: 0, vy: 0, color: '#123', life: 1, maxLife: 1 });
  pool.dispose();
  const points = [];
  frame.visit((...args) => points.push(args));
  assert.deepEqual(points, [[1, 2, 3, '#ffe', 0.5]]);
});

test('live skeleton and atlas expose the same attachment query in world coordinates', async () => {
  const { sampleActorAttachment, sampleSkeleton } = await load('animation');
  const bones = sampleSkeleton(pose);
  const far = sampleActorAttachment(null, 0, pose, origin, 2, 'farHand');
  assert.deepEqual(far, {
    x: origin.x - bones.far.hand.x,
    y: origin.y + bones.far.hand.y,
    layer: 'far',
    fallback: false,
  });
  const clips = await loadActorClips([src], async () => asset);
  const sampled = sampleActorRig({ clips }, 0, pose, origin, 2);
  assert.deepEqual(sampleActorAttachment({ clips }, 0, pose, origin, 2, 'cast'), sampled.attachment('cast'));
});

function customSource(id, framing, hand) {
  const action = 'custom:' + id;
  return {
    ...src,
    framing,
    manifest: manifest.map((row) => ({
      ...row,
      action,
      frameId: [row.actorId, row.dir, action, row.index].join('/'),
      nearHand: hand,
      farHand: hand,
      cast: hand,
    })),
  };
}

test('named actions undo atlas fitting once for body and hand, including a mirrored hero', async () => {
  const idle = customSource('standing', undefined, { x: 60, y: 54 });
  const leap = customSource('leap', { scale: 0.5, baseline: 90 }, { x: 54, y: 70 });
  const clips = await loadActorClips([idle, leap], async () => asset);
  leap.framing.scale = 1;
  for (const dir of ['right', 'left', 'up', 'down']) {
    const rig = (id) =>
      sampleActorRig({ clips }, 0, { ...pose, dir, customClip: { id, seconds: 0.2 } }, origin, 1);
    const a = rig('standing'),
      b = rig('leap');
    assert.equal(b.body.size, a.body.size * 2);
    assert.equal(b.body.y - (4 * b.body.size) / 96, origin.y);
    assert.deepEqual(b.attachment('nearHand'), a.attachment('nearHand'));
    assert.deepEqual(b.attachment('cast'), a.attachment('cast'));
    assert.deepEqual(a.root, b.root);
  }
});

test('invalid named action layouts cannot poison the runtime projection', async () => {
  const hand = { x: 30, y: 40 };
  for (const framing of [
    null,
    {},
    { scale: 0, baseline: 94 },
    { scale: NaN, baseline: 94 },
    { scale: 1.1, baseline: 94 },
    { scale: 1, baseline: -1 },
    { scale: 1, baseline: 95 },
  ]) {
    await assert.rejects(
      loadActorClips([customSource('leap', framing, hand)], async () => asset),
      /framing/,
    );
  }
  for (const id of ['', 'other/name', 'x y']) {
    await assert.rejects(
      loadActorClips([customSource(id, undefined, hand)], async () => asset),
      /Invalid actor clip/,
    );
  }
});

test('NPC registration requires a distinct slot and a loaded, explicit idle clip', async () => {
  const { residentCell } = await load('assets');
  const hand = { x: 24, y: 36 };
  const source = { ...customSource('idle', undefined, hand), cell: 17, resident: true };
  const npc = { id: source.actorId, portrait: 8 };
  const read = async () => asset;
  const clips = await loadActorClips([source], read);
  assert.equal(residentCell({ clips }, npc), 17);
  assert.equal(residentCell({ clips }, { ...npc, id: 'other' }), 2);
  assert.equal(residentCell({ clips: await loadActorClips([source], async () => null) }, npc), 2);
  assert.equal(residentCell({ clips: await loadActorClips([{ ...source, resident: false }], read) }, npc), 2);
  assert.equal(sampleActorRig({ clips }, 17, pose, origin, 1).frame.sheet, asset);
  await assert.rejects(loadActorClips([{ ...source, cell: 2 }], read));
  await assert.rejects(loadActorClips([source, { ...source, cell: 18 }], read), /Duplicate resident/);
  const mixed = { ...customSource('walk', undefined, hand), cell: 17, actorId: 'wrong' };
  mixed.manifest = mixed.manifest.map((row) => ({
    ...row,
    actorId: mixed.actorId,
    frameId: [mixed.actorId, row.dir, row.action, row.index].join('/'),
  }));
  await assert.rejects(loadActorClips([source, mixed], read), /Conflicting actor cell/);
  await assert.rejects(loadActorClips([{ ...mixed, resident: true }], read));
});
