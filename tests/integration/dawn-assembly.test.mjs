import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { load } from '../../tools/workbench/frames.mjs';
const read = (path) => JSON.parse(readFileSync('public/assets/' + path));
const image = (path) => loadImage('public/assets/' + path);

test('原装八向与精调工程逐层一致，换发、换衣、换靴只替换相关槽位', async () => {
  const { bindHero, loadAssembly, withRecipe } = await load('assets');
  const { sampleActorRig } = await load('animation');
  const hero = await image('web/dawn-hero.webp'),
    production = await image('actors/production.webp');
  const assembly = await loadAssembly(image, read);
  const previous = globalThis.document;
  let skin;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    skin = bindHero(hero);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  const sheets = { hero, production, skins: [skin], skill: hero };
  const sample = (pose, lib) => sampleActorRig({ ...sheets, assembly: lib }, 0, pose, { x: 0, y: 0 }, 3).live;
  const recipe = assembly.cells[0];
  const basic = withRecipe(assembly, 0, { ...recipe, slots: {} });
  const back = sample({ dir: 'up', moving: true, sprint: true, time: 0, phase: 0, stride: 0 }, basic);
  const hip = (name) => back.layers.find((l) => l.name === name).x;
  assert(hip('far') > hip('near'), '背面素体的双腿应使用各自的髋部支点');
  for (const [i, dir] of ['down', 'right', 'right', 'right', 'up', 'left', 'left', 'left'].entries()) {
    const base = { dir, aimAngle: ((2 - i) * Math.PI) / 4, time: 0, phase: 0, stride: 0, moving: false };
    for (let j = 0; j < 14; j++) {
      const t = j / 14;
      for (const p of [
        { moving: true, sprint: true, stride: t },
        { weapon: 'iron_sword', strike: 2 * t - 1, stage: j % 3 },
        { jump: t },
        {},
      ]) {
        const pose = { ...base, ...p, time: t };
        const ref = sample(pose),
          actual = sample(pose, assembly);
        assert.deepEqual(actual.layers, ref.layers);
        assert.deepEqual(actual.tip, ref.tip);
      }
    }
    for (const [slot, key, bone, unchanged] of [
      ['hair', 'navy', 'head', 'body'],
      ['coat', 'shirt-violet', 'body', 'head'],
      ['shoes', 'none', dir === 'down' || dir === 'up' ? 'near' : 'nearBoot', 'body'],
    ]) {
      const slots = { ...recipe.slots, [slot]: key };
      await assembly.prepare(slots);
      const layers = sample(base, withRecipe(assembly, 0, { ...recipe, slots })).layers;
      assert(layers.some((l) => l.name === unchanged && l.source === production));
      assert(layers.some((l) => l.name === bone && l.source !== production));
      if (slot === 'shoes') assert(layers.some((l) => l.name === bone + 'Foot'));
      assert(!layers.some((l) => l.name === bone && l.source === production));
    }
  }
});
test('男性背向跑步肘部保持连接，左右小臂交替缩短', () => {
  const layers = read('actors/bodies/male-base.json').views.up.layers;
  const frames = read('actors/motions/male.json').up.run;
  for (const side of ['near', 'far']) {
    const lengths = [];
    for (const frame of frames) {
      const row = (id) => frame.find((f) => layers[f[0]].id === side + id);
      const a = row('Arm'),
        h = row('Hand');
      const span = Math.hypot(h[1] - a[1], h[2] - a[2]);
      assert(span > 95 && span < 118);
      lengths.push(h[5]);
    }
    assert(Math.max(...lengths) - Math.min(...lengths) > 0.3);
    assert.equal(lengths[0] > lengths[7], side === 'near');
  }
});
