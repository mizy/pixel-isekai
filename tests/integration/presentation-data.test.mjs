import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const data = await load('data');
const { ST } = await load('story');
const { planTownDialogue } = await load('dialogue');
const { sampleAction, sampleActorRig, sampleActorFrame, frameAttachment } = await load('animation');
const effects = await load('effects');

test('presentation tables, nested rows and formatted dialogue cannot be overwritten', () => {
  const { TOWN_DIALOGUE: text, ACTION_SAMPLING, ACTOR_ATLAS, MONSTER_FRAMES } = data;
  for (const value of [
    text, text.miraWelcome, text.miraClear(2), ACTION_SAMPLING, ACTION_SAMPLING.walk,
    ACTOR_ATLAS, ACTOR_ATLAS.strikeStart, ACTOR_ATLAS.chest, MONSTER_FRAMES,
    MONSTER_FRAMES.kingTiming, data.FIREFLIES, data.FIREFLIES.gold, data.FIREFLIES.mint,
    data.IMPACT_SPARKS, data.PROJECTILE_TRAIL,
  ]) {
    assert.ok(Object.isFrozen(value));
    assert.throws(() => { value[Object.keys(value)[0]] = null; }, TypeError);
  }
});

test('town content references keep stage, progress, optional lines and fallback separate', () => {
  const facts = Object.freeze({ stage: ST.DUNGEON, captured: 2 });
  const plan = planTownDialogue('aila', facts);
  assert.deepEqual(plan.lines, [
    data.TOWN_DIALOGUE.ailaDungeon,
    `当前：已占据点 2/${data.STRONGHOLDS.length}。`,
  ]);
  assert.equal(plan.after, null);
  const base = planTownDialogue('rosa', facts);
  const end = planTownDialogue('rosa', { ...facts, firstPageFinalized: true, epilogue: true });
  assert.deepEqual(end.lines, [...base.lines, data.TOWN_DIALOGUE.rosaDone, data.TOWN_DIALOGUE.rosaEpilogue]);
  assert.deepEqual(planTownDialogue('rosa', facts), base);
  assert.deepEqual(planTownDialogue('constructor', facts), {
    kind: 'say', lines: ['……（对方朝你点了点头）'], after: null,
  });
});

const pose = Object.freeze({ dir: 'left', moving: true, stride: -0.125, time: 0, phase: 0 });
const hero = { width: 384, height: 384 };
const sheets = { hero, skill: { width: 384, height: 384 }, skins: [,,{ sheet: hero }] };

test('each gait step and strike direction resolves inside its intended atlas row', () => {
  const { ACTOR_ATLAS: atlas, ACTION_SAMPLING: sampling } = data;
  assert.equal(sampling.walk.length, atlas.walkColumns);
  for (const [dir, row, strikeStart] of [
    ['down', 0, 0], ['up', 1, 4], ['left', 2, 12], ['right', 2, 12],
  ]) {
    for (const [step, col] of [0, 1, 1, 2, 0, 3, 3, 2].entries()) {
      const input = { ...pose, dir, stride: step / 8 };
      const sample = sampleActorFrame(sheets, 0, input, 1);
      assert.deepEqual([sample.sx, sample.sy], [col * 96, row * 96]);
      assert.equal(sample.sheet, hero);
    }
    for (const [col, strike] of [-1, -0.53, 0, 0.52].entries()) {
      const action = sampleAction({ ...pose, dir, strike });
      assert.equal(action.frame, strikeStart + col);
      assert.equal(action.skill, row !== 2);
      assert.equal(action.mirror, dir === 'left');
    }
  }
});

test('atlas references retain action precedence, directional rows and negative stride wrap', () => {
  for (const [extra, action, frame] of [
    [{ dash: true, jump: 0, strike: 0, cast: 1 }, 'dash', 14],
    [{ jump: 1, strike: 0, cast: 1 }, 'jump', 15],
    [{ strike: 0, cast: 1 }, 'strike', 14],
    [{ strike: NaN, cast: 1 }, 'cast', 11],
    [{ cast: NaN }, 'walk', 10],
  ]) {
    const input = { ...pose, ...extra };
    const selected = sampleAction(input);
    assert.deepEqual([selected.action, selected.frame, selected.mirror], [action, frame, true]);
    const sample = sampleActorFrame(sheets, 0, input, 1);
    assert.equal(sample.sheet, ['strike', 'walk'].includes(action) ? hero : sheets.skill);
    assert.deepEqual([sample.sx, sample.sy], [(frame % 4) * 96, Math.floor(frame / 4) * 96]);
  }
  const back = sampleActorFrame(sheets, 2, { ...pose, dir: 'up' }, 1);
  assert.equal(back.sheet, sheets.skins[2].sheet);
  assert.equal(sampleActorFrame(sheets, 3, pose, 1).sheet, undefined);
  assert.deepEqual([back.sx, back.sy], [0, 0]);
});

test('missing skill region falls back to outfit, missing body rejects rig, invalid anchor uses chest', () => {
  const input = { ...pose, cast: 0.5 };
  const origin = { x: 0, y: 0 };
  const rig = sampleActorRig({ hero, skill: { width: 96, height: 96 } }, 0, input, origin, 1);
  assert.equal(rig.frame.sheet, hero);
  assert.deepEqual([rig.frame.sx, rig.frame.sy, rig.body.mirror], [0, 192, true]);
  const chest = frameAttachment(rig.body, data.ACTOR_ATLAS.chest);
  assert.equal(chest.fallback, false);
  assert.deepEqual(frameAttachment(rig.body, { x: 96, y: 0 }), { ...chest, fallback: true });
  assert.equal(sampleActorRig({}, 0, input, origin, 1), null);
});

test('night threshold, palette, pixel snapping and final-page counts hold on Canvas', () => {
  const pixels = [];
  const ctx = {
    save() {}, restore() {},
    fillRect(...rect) { pixels.push([this.fillStyle, ...rect]); },
  };
  const view = Object.freeze({ night: 0.12, time: 0, viewW: 101, viewH: 50 });
  effects.paintNightFireflies(ctx, view);
  assert.equal(pixels.length, 0);
  effects.paintNightFireflies(ctx, { ...view, night: 1 });
  assert.equal(pixels.length, 34);
  assert.deepEqual(pixels[0], ['rgba(255,240,160,0.30)', 51, 50, 2, 2]);
  assert.match(pixels[1][0], /^rgba\(150,245,215,/);
  assert.equal(effects.fireflyCount({ night: 1, firstPageFinalized: true }), 44);
});

test('device failure propagates to the fallback owner with both configured shaders', async () => {
  const sources = [];
  const failure = new Error('device lost');
  const device = {
    limits: { maxComputeWorkgroupSizeX: 256, maxComputeInvocationsPerWorkgroup: 256 },
    createShaderModule({ code }) { sources.push(code); return {}; },
    async createComputePipelineAsync() { throw failure; },
  };
  for (const create of [effects.createSparkKernel, effects.createFireflyKernel]) {
    await assert.rejects(create(device, []), (error) => error === failure);
  }
  assert.ok(sources[0].includes(`origins[i/${data.IMPACT_SPARKS.perImpact}u]`));
  assert.ok(sources[1].includes('vec3f(255.,240.,160.)'));
  assert.ok(sources[1].includes('vec3f(150.,245.,215.)'));
  for (const source of sources) assert.doesNotMatch(source, /undefined|NaN|\$\{/);
});
