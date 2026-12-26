import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animation, assets, scenes, queryOf, snapshotOf, FAKE_ASSETS } from './visual-fixtures.mjs';

const origin = { x: 100, y: 110 };
const pose = { dir: 'right', moving: false, stride: 0, phase: 0, time: 0 };
const scale = scenes.WORLD_ACTOR_SCALE;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);
function fixture(t) {
  const before = globalThis.document;
  const ctx = new Proxy({}, { get: () => () => {} });
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (before) globalThis.document = before;
    else delete globalThis.document;
  });
  const sheet = () => ({ width: 384, height: 384, complete: true });
  const hero = sheet(),
    royal = sheet();
  const actors = {
    ...FAKE_ASSETS.actors,
    hero,
    royal,
    skill: sheet(),
    royalSkill: sheet(),
    skins: [assets.bindHero(hero), assets.bindHero(royal)],
  };
  const rig = (p, cell = 0, at = origin) =>
    animation.sampleActorRig(actors, cell, { ...pose, ...p }, at, scale);
  return { actors, rig };
}

test('both outfits, all views and both backends share actual limb transforms and weapon pivots', (t) => {
  const { actors, rig } = fixture(t);
  for (const cell of [0, 1])
    for (const dir of ['up', 'down', 'left', 'right'])
      for (const sceneId of ['world', 'dungeon']) {
        const current = { ...pose, dir, weapon: 'gale_dualblade', strike: -0.2, attack: -0.6, stage: 1 };
        const sample = rig(current, cell);
        const { live } = sample;
        assert.equal(live.sheet, actors.skins[cell].sheet);
        const source = queryOf(snapshotOf([], { sceneId }), {
          dungeon: { data: { width: 500, height: 500, staticCanvas: {} } },
        });
        const scene = scenes.buildWorldSceneInput(
          { ...source, heroPose: () => current, heroCell: () => cell },
          { ...FAKE_ASSETS, actors },
        );
        assert.equal(scene.sprites.filter((s) => s.id.endsWith(':shadow')).length, 1);
        const parts = scene.sprites.filter((s) => s.id.includes(':body:'));
        assert.equal(parts.length, 14);
        assert.equal(new Set(parts.map((s) => s.id)).size, parts.length);
        for (const [i, bone] of live.layers.entries()) {
          const sprite = parts[i];
          assert.equal(sprite.texture.source, live.sheet);
          assert.equal(sprite.rotation, bone.rotation);
          assert.equal(sprite.mirrorX, dir === 'left');
          near(sprite.x, bone.x);
          near(sprite.y, bone.y);
          assert.ok(sprite.width > 0 && sprite.height > 0);
          if (bone.name.endsWith('blade')) {
            const hand = sample.attachment(bone.name.startsWith('near') ? 'nearHand' : 'farHand');
            near(sprite.x, hand.x);
            near(sprite.y, hand.y);
            assert.ok(!hand.fallback);
          }
        }
      }
});

test('cast point follows both palms, mirrors, and returns to unarmed idle on cancel', (t) => {
  const { rig } = fixture(t);
  for (const cast of [0.15, 0.5, 0.99]) {
    const left = rig({ cast, dir: 'left', weapon: 'iron_sword' });
    const right = rig({ cast, dir: 'right' });
    assert.ok(!left.live.layers.some((l) => l.name.includes('blade')));
    for (const axis of ['x', 'y']) {
      near(left.attachment('cast')[axis], (left.live.nearHand[axis] + left.live.farHand[axis]) / 2);
    }
    near(left.attachment('cast').x + right.attachment('cast').x, 200);
    near(left.attachment('cast').y, right.attachment('cast').y);
  }
  const idle = rig({}).live;
  assert.equal(idle.layers.length, 12);
  assert.notEqual(idle.cast.y, rig({ cast: 0.5 }).live.cast.y);
  assert.equal(idle.trail, 0);
  assert.equal(idle.flash, false);
});

test('support foot remains planted while moving by distance, stride loops without a seam', (t) => {
  const { rig } = fixture(t);
  for (const dir of ['left', 'right'])
    for (const sprint of [false, true]) {
      const walk = (stride) =>
        rig({ moving: true, dir, stride, sprint }, 0, {
          x: 100 + (dir === 'left' ? -1 : 1) * (sprint ? 32 : 26) * stride,
          y: 110,
        }).live;
      for (const phase of [0.125, 0.25, 0.375]) {
        near(walk(phase).nearFoot.x, walk(0).nearFoot.x);
        near(walk(phase).nearFoot.y, 110);
        assert.ok(walk(phase).farFoot.y < 110);
        near(walk(phase + 0.5).farFoot.x, walk(0.5).farFoot.x);
      }
      const frame = (stride) => rig({ moving: true, dir, stride, sprint }).live;
      assert.deepEqual(frame(0), frame(1));
    }
});

test('live skin is reused, transient layers end immediately and missing skin keeps atlas playback', (t) => {
  const { actors, rig } = fixture(t);
  for (const p of [{ dash: true }, { flash: true }, { jump: 0.5 }, { moving: true, stride: 0.3 }, {}]) {
    const live = rig(p).live;
    assert.equal(live.sheet, actors.skins[0].sheet);
    const passes = [];
    animation.visitSkin(live, (_, pass) => passes.push(pass));
    assert.equal(passes.includes('trail'), !!p.dash);
    assert.equal(passes.includes('flash'), !!p.flash);
    assert.equal(passes.filter((k) => k === 'body').length, 12);
  }
  const fallback = animation.sampleActorRig(
    { ...actors, skins: undefined },
    0,
    { ...pose, cast: 0.5 },
    origin,
    scale,
  );
  assert.ok(!fallback.live);
  assert.equal(fallback.frame.sheet, actors.skill);
  assert.equal(assets.bindHero({ width: 0, height: 0 }), undefined);
});
