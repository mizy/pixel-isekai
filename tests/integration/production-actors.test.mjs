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
  assert.equal(sample(2, {}).layers[0].name, 'mira');
  assert.equal(sample(0, {}).layers[0].name, 'hero');
  assert(!sample(0, {}, { ...sheets, production: undefined }).layers.some((l) => l.source));
  assert(!sample(2, { dir: 'up', weapon: 'iron_sword' }).layers.some((l) => l.source));
});
