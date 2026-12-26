import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animation, scenes, snapshotOf, queryOf, FAKE_ASSETS } from './visual-fixtures.mjs';

const sheet = () => ({ width: 384, height: 384, complete: true });
const actors = { ...FAKE_ASSETS.actors, hero: sheet(), royal: sheet(), skill: sheet(), royalSkill: sheet() };
const assets = { ...FAKE_ASSETS, actors };
const pose = Object.freeze({ dir: 'right', time: 0, phase: 0, stride: 0.25, moving: true });
const origin = { x: 100, y: 110 };
const scale = scenes.WORLD_ACTOR_SCALE;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

function recorder() {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (_, key) => (...args) => calls.push([key, ...args]),
  });
  return { ctx, calls };
}

function mockCanvas(t, ctx) {
  const saved = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  });
}

function scene(sceneId, current, cell = 0, art = assets) {
  const source = queryOf(snapshotOf([], { sceneId }), {
    dungeon: { data: { width: 500, height: 500, staticCanvas: {} } },
  });
  return scenes.buildWorldSceneInput({ ...source, heroPose: () => current, heroCell: () => cell }, art);
}

test('attack contact, cast and jump select the original cells without resetting gait', () => {
  const { sampleHeroAttack, sampleAction, sampleHeroCast } = animation;
  close(sampleHeroCast(0, 0.2, 0.4), 0.35);
  close(sampleHeroCast(0, 0, 0.4), sampleHeroCast(0.26));
  close(sampleHeroCast(0.13), 0.85);
  assert.equal(sampleHeroCast(0), 0);
  const before = sampleHeroAttack(0.1, 0.2, 0.6);
  close(before.attack, -1);
  assert.equal(sampleAction({ ...pose, ...before }).frame, 13);
  const hit = sampleHeroAttack(0.2, 0.2, 0.6);
  assert.deepEqual(hit, { attack: 0, strike: 0 });
  assert.equal(sampleAction({ ...pose, ...hit }).frame, 14);
  close(sampleHeroAttack(0.3, 0.2, 0.6).attack, 1);
  assert.equal(sampleAction({ ...pose, strike: 0.6, dir: 'up', cast: 0.5 }).frame, 7);
  assert.equal(sampleAction({ ...pose, jump: 1, strike: 0 }).frame, 15);
  assert.equal(sampleAction({ ...pose, jump: 1, dash: true }).frame, 14);
  assert.equal(sampleAction({ ...pose, cast: 1 }).frame, 11);
  assert.equal(sampleAction({ ...pose, stride: -0.75, dir: 'left' }).step, 2);
  assert.equal(sampleAction({ ...pose, stride: 1.25, dir: 'down' }).step, 2);
  assert.equal(sampleAction({ ...pose, cast: NaN, stride: NaN }).frame, 8);
  assert.ok(Number.isFinite(sampleHeroAttack(0, 0, 0).attack));
});

test('hand, hip, head and sword follow the procedural pose without a second body', (t) => {
  const p = { ...pose, attack: 1, sword: '#ab1234', jump: 0.5 };
  const rig = animation.sampleSkeleton(p);
  assert.equal(rig.near.hand.x, 8);
  assert.equal(rig.near.hand.y, rig.chest.y - 3);
  assert.equal(rig.weapon.x, rig.near.hand.x);
  assert.equal(rig.weapon.y, rig.near.hand.y);
  assert.equal(rig.legs[0].hip.y, rig.pelvis.y);
  assert.equal(rig.head.y - rig.chest.y, -46);
  const art = recorder();
  mockCanvas(t, art.ctx);
  const { ctx, calls } = recorder();
  animation.drawActor(ctx, 0, 0, 0, { ...p, sheets: { ...actors, hero: null, skill: null } });
  const sword = calls.findIndex(([name, angle]) => name === 'rotate' && angle === rig.weapon.angle);
  assert.deepEqual(calls[sword - 1], ['translate', rig.weapon.x, rig.weapon.y]);
  const images = calls.filter(([name]) => name === 'drawImage');
  assert.equal(images.length, 1);
  assert.deepEqual(images[0].slice(2), [-24, -46]);
});

test('atlas pivot, rotation and mirror agree for body, local hand and missing anchor', () => {
  const sample = (dir) => animation.sampleActorRig(actors, 0, { ...pose, dir, attack: 1 }, origin, scale);
  const right = sample('right'), left = sample('left');
  assert.equal(right.frame.sx, left.frame.sx);
  assert.equal(right.frame.sy, 192);
  close(right.body.x, 100 + 3 * scale);
  close(right.body.y, 110 - 1.4 * scale);
  close(right.body.rotation, 0.124);
  close(left.body.rotation, -right.body.rotation);
  const hand = { x: 72, y: 70 };
  const r = animation.frameAttachment(right.body, hand, 'far');
  const l = animation.frameAttachment(left.body, hand);
  close(r.x, right.body.x + 45 * scale / 4 * (Math.cos(0.124) + Math.sin(0.124)));
  close(r.x + l.x, 200);
  close(r.y, l.y);
  assert.equal(r.layer, 'far');
  assert.equal(l.layer, 'near');
  const missing = animation.frameAttachment(left.body);
  assert.ok(missing.fallback);
  assert.deepEqual(animation.frameAttachment(left.body, { x: NaN, y: -2 }), missing);
  assert.ok(missing.y < left.body.y);
});

test('Canvas and world/dungeon use one body, mirrored ground cast and current outfit only', (t) => {
  const baked = recorder();
  mockCanvas(t, baked.ctx);
  const castFrame = animation.createCastFrames();
  const current = { ...pose, dir: 'left', cast: 0.523, castFrame };
  const { ctx, calls } = recorder();
  animation.drawActor(ctx, 1, 90, 85, { ...current, sheets: actors }, scale);
  assert.equal(calls.filter(([name]) => name === 'drawImage').length, 1);
  const image = calls.find(([name]) => name === 'drawImage');
  assert.deepEqual(image.slice(1, 6), [actors.royalSkill, 192, 192, 96, 96]);
  const [ring, body] = scene('world', current, 1).sprites;
  assert.equal(body.texture.source, image[1]);
  assert.ok(ring.sortY < body.sortY);
  assert.deepEqual([ring.x, ring.y, ring.mirrorX], [100, 110, true]);
  assert.deepEqual(calls.filter(([name]) => name === 'translate'), [
    ['translate', ring.x - 10, ring.y - 25], ['translate', body.x - 10, body.y - 25],
  ]);
  assert.ok(calls.some(([name, angle]) => name === 'rotate' && angle === body.rotation));
  const arcs = (list) => list.filter(([name]) => name === 'arc');
  assert.equal(arcs(calls).length, 6);
  close(arcs(calls)[0][3], 12 + 9 * 33 / 64);
  assert.deepEqual(arcs(calls), arcs(baked.calls));
  const dungeon = scene('dungeon', current);
  assert.equal(dungeon.sprites[0].texture.source, ring.texture.source);
  assert.equal(dungeon.sprites[1].texture.source, actors.skill);
  assert.equal(arcs(baked.calls).length, 6);
  assert.notEqual(animation.createCastFrames()(0.523), ring.texture.source);
  const returned = scene('world', { ...pose, castFrame }, 1);
  assert.equal(returned.sprites.length, 1);
  assert.equal(returned.sprites[0].texture.source, actors.royal);
  assert.equal(returned.sprites[0].mirrorX, false);
});

test('missing combat art uses standing outfit, missing base requests Canvas fallback', () => {
  const p = { ...pose, cast: 0.4, castFrame: () => null };
  const art = { ...assets, actors: { ...actors, royalSkill: { width: 0, height: 0 } } };
  const fallback = scene('dungeon', p, 1, art);
  assert.equal(fallback.sprites.length, 1);
  assert.equal(fallback.sprites[0].texture.source, actors.royal);
  assert.equal(fallback.sprites[0].texture.frame.x, 0);
  const frontOnly = { width: 96, height: 96 };
  const partial = scene('world', p, 1, { ...art, actors: { ...art.actors, royal: frontOnly } });
  assert.equal(partial.sprites[0].texture.source, frontOnly);
  assert.equal(partial.sprites[0].texture.frame.y, 0);
  assert.equal(scene('world', p, 0, { ...assets, actors: { ...actors, skill: null, hero: null } }), null);
});

test('only matching local pixels inside the mask and outside the fixed head may replace art', () => {
  const definition = {
    frameId: 'royal/side/13',
    protectedHead: { x: 20, y: 0, width: 55, height: 45 },
    masks: { nearArm: { x: 60, y: 40, width: 30, height: 30 } },
  };
  const patch = {
    frameId: definition.frameId, part: 'nearArm', sourceId: 'arm',
    region: { x: 60, y: 45, width: 8, height: 10 },
  };
  const select = (change) => animation.resolveReplacement(definition, { ...patch, ...change }, id => id === 'arm');
  const selected = select({});
  assert.deepEqual(selected, patch);
  assert.ok(Object.isFrozen(selected.region));
  for (const change of [
    { part: 'head' }, { part: 'legs' }, { sourceId: 'missing' }, { frameId: 'hero/side/13' },
    { region: { ...patch.region, y: 44 } }, { region: { ...patch.region, width: 31 } },
    { region: { ...patch.region, x: 60.5 } },
  ]) assert.equal(select(change), null);
  assert.equal(animation.resolveReplacement(undefined, patch, () => true), null);
});

test('both dawn outfits lift their spell between the palms and mirror together', () => {
  for(const id of [0,1]){
    for(const [index,y] of [61,54,36,54].entries()){
      const cast=(index+0.5)/4;
      const rig=dir=>animation.sampleActorRig(actors,id,{...pose,dir,cast},origin,scale);
      const right=rig('right'), left=rig('left');
      const spell=right.attachment('cast');
      assert.equal(spell.fallback,false);
      assert.equal(right.frame.anchors.cast.y,y);
      close(spell.x,(right.attachment('nearHand').x+right.attachment('farHand').x)/2);
      close(spell.x+left.attachment('cast').x,origin.x*2);
    }
  }
  const missing=animation.sampleActorRig({...actors,skill:null},0,{...pose,cast:0.7},origin,scale);
  assert.ok(missing.attachment('cast').fallback);
});
