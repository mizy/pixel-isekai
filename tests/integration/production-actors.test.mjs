import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { load } from '../../tools/workbench/frames.mjs';

test('生产角色四向剑柄跟随手部或替换拳，未覆盖的角色动作仍使用原绑定', async () => {
  const { bindHero, actorProduction } = await load('assets');
  const { sampleActorRig } = await load('animation');
  const image = await loadImage('public/assets/web/dawn-hero.webp');
  const production = await loadImage('public/assets/actors/production.webp');
  const original = globalThis.document;
  let skin;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    skin = bindHero(image);
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
  const sheets = {
    hero: image,
    skill: image,
    cast: image,
    walk: image,
    production,
    skins: [skin, skin, skin],
  };
  for (const { variants } of actorProduction.parts)
    for (const [x, y, w, h] of variants)
      assert(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= production.width && y + h <= production.height);
  const pose = { dir: 'down', time: 0, phase: 0, stride: 0, moving: true };
  const sample = (id, p, assets = sheets) =>
    sampleActorRig(assets, id, { ...pose, ...p }, { x: 0, y: 0 }, 1).live;
  for (const dir of ['down', 'right', 'up', 'left'])
    for (let i = 0; i < 33; i++) {
      const rig = sample(0, { dir, weapon: 'iron_sword', strike: i / 16 - 1 });
      assert(rig.layers.some((l) => l.source === production));
      const blade = rig.layers.find((l) => l.name === 'near-blade');
      assert.equal(blade.x, rig.nearHand.x);
      assert.equal(blade.y, rig.nearHand.y);
    }
  for (const dir of ['right', 'up', 'left', 'down']) {
    const poses = new Set();
    for (const stage of [0, 1, 2]) {
      const strikeAt = (strike) => sample(0, { dir, stage, weapon: 'iron_sword', strike });
      const contact = strikeAt(0);
      if (dir === 'right' || dir === 'left') {
        const length = (rig) => Math.hypot(rig.tip.x - rig.nearHand.x, rig.tip.y - rig.nearHand.y);
        for (let i = -40; i <= 40; i++) {
          const rig = strikeAt(i / 40);
          assert(Math.abs(length(rig) - length(contact)) < 1e-5, `${dir} cut${stage} phase ${i / 40}`);
          assert(rig.tip.y <= 0);
          const blade = rig.layers.find((l) => l.name === 'near-blade');
          const reach = blade.part.tipLength * blade.scaleY;
          assert(Math.abs(rig.tip.x - blade.x - Math.sin(blade.rotation) * reach) < 1e-5);
          assert(Math.abs(rig.tip.y - blade.y + Math.cos(blade.rotation) * reach) < 1e-5);
          for (const edge of rig.echoes) {
            const past = strikeAt(edge.sampledStrike).layers.find((l) => l.name === 'near-blade');
            assert.equal(edge.scaleY, past.scaleY);
            assert(Math.abs(edge.rotation - past.rotation) < 1e-10);
          }
        }
      }
      poses.add(JSON.stringify(strikeAt(-0.5).nearHand));
      assert(!contact.layers.some((l) => l.name === 'fist'));
      assert.equal(contact.echoes.length, 3);
      for (const edge of contact.echoes) {
        const hand = strikeAt(edge.sampledStrike).nearHand;
        assert(Math.hypot(edge.x - hand.x, edge.y - hand.y) < 1e-5);
      }
      for (const [i, row] of actorProduction.clips[
        (dir === 'left' ? 'right' : dir) + '-cut' + stage
      ].entries()) {
        const tracks = actorProduction.clips[(dir === 'left' ? 'right' : dir) + '-cut' + stage];
        assert.deepEqual(
          row.map((r) => r[0]),
          tracks[0].map((r) => r[0]),
        );
        if (dir === 'right') {
          const [, , y, r] = row.find(([id]) => actorProduction.parts[id].id === 'farBoot');
          const a = (r * Math.PI) / 180;
          const floor = y + 174 * Math.cos(a) + Math.max(74 * Math.sin(a), -33 * Math.sin(a));
          assert(Math.abs(floor - 1319) < 0.01);
        }
        if (i === 20) assert.deepEqual(row, tracks[0]);
      }
      assert.equal(strikeAt(1).echoes.length, 0);
    }
    assert.equal(poses.size, 3);
  }
  const guard = (progress) =>
    sample(0, { dir: 'right', weapon: 'iron_sword', defense: { kind: 'guard', progress } });
  assert(guard(1).nearHand.y < guard(0).nearHand.y - 2);
  assert(sample(2, {}).layers.every(l=>!l.source));
  assert.equal(sampleActorRig({...sheets,skins:[]},2,pose,{x:0,y:0},1),null);
  assert(!Object.hasOwn(actorProduction.clips, 'mira-front'));
  assert(!actorProduction.parts.some(part => part.id === 'mira'));
  const front=sample(0,{}).layers.map(l=>l.name);
  assert(!front.includes('hero'));
  for(const bone of ['head','body','nearHand','farHand'])assert(front.includes(bone));
  assert(!sample(0, {}, { ...sheets, production: undefined }).layers.some((l) => l.source));
  assert(!sample(2, { dir: 'up', weapon: 'iron_sword' }).layers.some((l) => l.source));
});

test('主角两套装束和 14 位居民共享单手剑重心、支撑脚和接触节奏', async () => {
  const { bindHero, bindResidentLibrary } = await load('assets');
  const { sampleActorRig } = await load('animation');
  const hero = await loadImage('public/assets/web/dawn-hero.webp');
  const production = await loadImage('public/assets/actors/production.webp');
  const skins = [];
  const original = globalThis.document;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    skins.push(bindHero(hero), bindHero(hero));
    skins.push(...bindResidentLibrary(skins[0]).slice(2,16));
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
  const sheets = { hero, royal: hero, skill: hero, royalSkill: hero, cast: hero, production, skins };
  for (const [cell, skin] of skins.entries()) {
    assert(skin);
    for (const dir of ['right', 'down', 'left', 'up']) {
      const sample = (stage, strike, weapon = 'iron_sword') =>
        sampleActorRig(sheets, cell, { dir, stage, strike, weapon, moving: false, time: 0, phase: 0, stride: 0 },
          { x: 0, y: 0 }, 1).live;
      for (const stage of [0, 1, 2]) {
        const rest = sample(stage, -1);
        const hit = sample(stage, 0);
        const load = sample(stage, -0.5);
        assert.deepEqual(sample(stage, 1).nearHand, rest.nearHand);
        assert.deepEqual(sample(stage, 0, 'apprentice_sword').nearHand, hit.nearHand);
        assert.notDeepEqual(sample(stage, 0, 'gale_dualblade').nearHand, hit.nearHand);
        assert.notDeepEqual(load.joints.hips, hit.joints.hips);
        for (const rig of [load, hit, sample(stage, 0.2)]) {
          assert.deepEqual(rig.farFoot, rest.farFoot);
          const blade = rig.layers.find((l) => l.name === 'near-blade');
          assert.equal(blade.x, rig.nearHand.x);
          assert.equal(blade.y, rig.nearHand.y);
          assert(rig.tip.y <= 0, cell + ' ' + dir + ' ' + stage);
        }
        if (dir === 'right') {
          assert(load.joints.hips.x < rest.joints.hips.x);
          assert(hit.joints.hips.x > rest.joints.hips.x);
          assert(load.nearFoot.y < hit.nearFoot.y);
          const torso = (rig) => rig.layers.find((l) => l.name === (cell < 2 ? 'body' : 'torso')).rotation;
          assert(Math.abs(torso(load) - torso(sample(stage, 0.2))) > 0.3);
        }
      }
    }
  }
});

test('八向移动、空挥和命中共享视角，镜像保留连续瞄准和握点', async () => {
  const { bindHero } = await load('assets');
  const { sampleActorRig, battlePose } = await load('animation');
  const hero = await loadImage('public/assets/web/dawn-hero.webp');
  const production = await loadImage('public/assets/actors/production.webp');
  const original = globalThis.document;
  let skin;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    skin = bindHero(hero);
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
  const sheets = { hero, skill: hero, production, skins: [skin] };
  const p = { dir: 'down', phase: 0, animT: 0.25, moving: true, attackT: 0, attackElapsed: 0,
    attackDur: 0.5, attackHitAt: 0.2, attackStage: 0, flashT: 0, hurtT: 0, castT: 0 };
  const cues = { time: 0, weapon: 'iron_sword', sprint: false };
  const sample = (frame, extra = {}) =>
    sampleActorRig(sheets, 0, battlePose({ ...p, ...frame }, { ...cues, ...extra }), { x: 0, y: 0 }, 1).live;
  const view = rig => {
    const head = rig.layers.find(l => l.name === 'head');
    return [head.part.x, head.part.y, Math.sign(head.scaleX)].join('/');
  };
  const views = new Set();
  for (let i = 0; i < 8; i++) {
    const heading = i * Math.PI / 4;
    const expected = view(sample({ heading }));
    views.add(expected);
    assert.equal(view(sample({ heading, moving: false })), expected);
    assert.equal(view(sample({ heading: 0, attackT: 0.5 }, { aimAngle: heading })), expected);
    for (const attackStage of [0, 1, 2]) {
      for (const angle of [heading, heading + 0.31, heading - 0.31]) {
        const frame = { attackT: 0.3, attackStage, attackElapsed: 0.2, heading: angle };
        const rig = sample(frame);
        assert.equal(view(rig), expected);
        const hit = sample({ ...frame, heading: 0 }, { hit: { elapsed: 0.2, angle, critical: false, freeze: 0 } });
        assert.equal(view(hit), expected);
        const blade = hit.layers.find(l => l.name === 'near-blade');
        assert.equal(blade.x, hit.nearHand.x);
        assert.equal(blade.y, hit.nearHand.y);
        assert(hit.tip.y <= 0);
        const a = Math.atan2(hit.tip.y - blade.y, hit.tip.x - blade.x);
        assert(Math.cos(angle - a) > 0.999999);
        assert.deepEqual(rig.tip, hit.tip);
      }
    }
  }
  assert.equal(views.size, 8);
  assert.equal(view(sample({ heading: NaN })), view(sample({})));
  assert.equal(view(sample({ heading: 0, attackT: 0 }, { hit: { angle: Math.PI / 4 } })), view(sample({ heading: 0 })));
});
