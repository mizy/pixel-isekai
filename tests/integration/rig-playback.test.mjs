import assert from 'node:assert/strict';
import { test } from 'node:test';
import { animation, assets, FAKE_ASSETS } from './visual-fixtures.mjs';
import { applyCommands, createProject } from '../../tools/skeleton/studio/project.mjs';
import { rigFiles } from '../../tools/skeleton/studio/rig-files.mjs';

const pos = { x: 140, y: 84 };
const standing = { time: 0, phase: 0, moving: false, dir: 'right', stride: 0 };
function request(id, seconds = 0) {
  return { customClip: { id, seconds } };
}
async function sample(t, cell = 16, baked = []) {
  const old = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }),
  };
  t.after(() => {
    if (old) globalThis.document = old;
    else delete globalThis.document;
  });
  const hero = { width: 384, height: 384, complete: true };
  const skins = [assets.bindHero(hero)];
  const p = applyCommands(createProject(), [
    { op: 'target', actorId: 'sentinel', cell },
    { op: 'addClip', id: 'salute', name: '致意', base: 'idle', fps: 10, frames: 10, loop: true },
    { op: 'setKey', clip: 'salute', bone: 'near-sleeve', frame: 0, angle: -10 },
    { op: 'setKey', clip: 'salute', bone: 'near-sleeve', frame: 5, angle: -90 },
    { op: 'setKey', clip: 'salute', bone: 'near-sleeve', frame: 5, angle: 20, view: 'up' },
    { op: 'setView', id: 'scarf', view: 'up', hidden: true },
  ]);
  const files = await rigFiles(null, p);
  const source = JSON.parse(Buffer.from(files[0].base64, 'base64').toString('utf8'));
  const clips = await assets.loadActorClips(
    baked.map((key) => {
      const action = 'custom:' + key;
      const hand = { x: 55, y: 75 };
      const manifest = ['down', 'right', 'up'].map((dir, i) => ({
        actorId: source.actorId,
        action,
        frameId: [source.actorId, dir, action, 0].join('/'),
        index: 0,
        dir,
        durationMs: 100,
        loop: true,
        x: 0,
        y: 96 * i,
        width: 96,
        height: 96,
        foot: { x: 48, y: 94 },
        nearHand: hand,
        farHand: hand,
        cast: hand,
      }));
      return { cell, actorId: source.actorId, image: key + '.png', manifest, resident: key === 'idle' };
    }),
    async (image) => ({ naturalWidth: 96, naturalHeight: 288, image }),
  );
  const rigs = await assets.loadActorRigs(
    [source],
    skins,
    async () => assert.fail('unexpected image'),
    clips,
  );
  const sheets = { ...FAKE_ASSETS.actors, hero, skill: hero, skins, clips, rigs };
  return (fields) => animation.sampleActorRig(sheets, cell, { ...standing, ...fields }, pos, 1);
}

test('live curves interpolate between actual keys, preserve mirrored pivots, clamp and loop', async (t) => {
  const run = await sample(t);
  const take = (seconds, dir = 'right') => run({ ...request('salute', seconds), dir }).live;
  const angle = (rig) => rig.layers.find((layer) => layer.name === 'near-sleeve').rotation;
  assert.deepEqual(take(-1), take(0));
  assert.deepEqual(take(1), take(0));
  assert.notEqual(angle(take(0.05)), angle(take(0)));
  assert.notEqual(angle(take(0.05)), angle(take(0.1)));
  for (const t of [0, 0.05, 0.5, 0.95]) {
    const a = take(t),
      b = take(t, 'left');
    for (const key of ['nearHand', 'farHand', 'cast', 'tip', 'head', 'nearFoot']) {
      assert.ok(Math.abs(a[key].x + b[key].x - 2 * pos.x) < 1e-7, key);
      assert.ok(Math.abs(a[key].y - b[key].y) < 1e-7, key);
    }
    assert.ok(!take(t, 'up').layers.some((l) => l.name === 'scarf'));
  }
  assert.deepEqual(run(request('jump', 3)).live, run(request('jump', 1)).live);
  assert.deepEqual(run(request('salute', Infinity)).live, run({}).live);
  assert.deepEqual(run(request('missing')).live, run({}).live);
});

test('automatic actions follow stride, hit and defense phases, clearing overlays after cancellation', async (t) => {
  const run = await sample(t);
  const walk = run({ moving: true, stride: 0.125 });
  assert.equal(walk.frame.motion.clip.id, 'walk');
  assert.equal(walk.frame.motion.frame, 1.5);
  assert.equal(run({ moving: true, sprint: true }).frame.motion.clip.id, 'run');
  const slash = run({ stage: 2, strike: 0, weapon: 'gale_dualblade', flash: true });
  assert.equal(slash.frame.motion.clip.id, 'strike3');
  assert.equal(slash.frame.motion.frame, 5);
  assert.equal(slash.live.echoes.length, 3);
  assert.ok(slash.live.tip && slash.live.flash);
  assert.equal(slash.live.layers.filter((l) => l.name.endsWith('-blade')).length, 2);
  const cast = run({ cast: 0.75 });
  assert.equal(cast.live.tip, undefined);
  assert.ok(!cast.live.layers.some((l) => l.name.endsWith('-blade')));
  assert.equal(cast.live.echoes.length, 0);
  assert.equal(run({ dash: true }).frame.motion.clip.id, 'dash');
  for (const kind of ['dodge', 'guard']) {
    const defense = run({ defense: { kind, progress: 0.5 }, strike: 0 });
    assert.equal(defense.frame.motion.clip.id, kind);
    assert.equal(defense.frame.motion.frame, 5.5);
    assert.equal(defense.live.echoes.length, 0);
  }
  assert.equal(run({}).live.trail, 0);
  assert.equal(run({}).live.flash, false);
});

test('an exact atlas wins, an idle fallback cannot mask new skeletal actions or real walking', async (t) => {
  const mixed = await sample(t, 16, ['idle', 'cast']);
  assert.equal(mixed({}).frame.sheet.image, 'idle.png');
  assert.equal(mixed(request('cast')).frame.sheet.image, 'cast.png');
  assert.equal(mixed(request('cast')).live, undefined);
  assert.equal(mixed(request('salute')).frame.motion.clip.id, 'salute');
  assert.equal(mixed({ moving: true }).frame.motion.clip.id, 'walk');
  assert.equal(mixed({ strike: 0 }).frame.motion.clip.id, 'strike1');
  const all = await sample(t, 16, ['idle', 'walk', 'salute']);
  assert.equal(all(request('salute')).frame.sheet.image, 'salute.png');
  assert.equal(all({ moving: true }).frame.sheet.image, 'walk.png');
});

test('adding a gesture to an established hero leaves ordinary movements to the original skin', async (t) => {
  const run = await sample(t, 0);
  assert.equal(run({}).frame.motion, undefined);
  assert.equal(run({ moving: true }).frame.motion, undefined);
  assert.equal(run(request('salute')).frame.motion.clip.id, 'salute');
  assert.equal(run(request('salute')).live.sheet, run({}).live.sheet);
});

test('a missing package in a fresh resource batch never samples outside the original cast sheet', () => {
  const sheet = FAKE_ASSETS.actors.cast;
  const batch = { cast: sheet, castBack: sheet, walk: sheet, walkBack: sheet };
  for (const dir of ['right', 'up', 'left', 'down']) {
    for (const moving of [false, true]) {
      const pose = { ...standing, dir, moving, ...request('missing') };
      assert.deepEqual(
        animation.sampleActorFrame(batch, 17, pose, 1),
        animation.sampleActorFrame(batch, assets.residentCell(null, {id: 'old', portrait: -1}), pose, 1),
      );
    }
  }
});
