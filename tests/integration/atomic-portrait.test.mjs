import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { load } from '../../tools/workbench/frames.mjs';

test('角色头像按实时搭配拼装，表情、停顿和装备独立，重用头像编号不串人', async () => {
  const { bindHero, bindResidentLibrary, loadAssembly, withRecipe } = await load('assets');
  const { paintActorPortrait } = await load('animation');
  const { drawDialogue } = await load('ui');
  const image = (p) => loadImage('public/assets/' + p);
  const assembly = await loadAssembly(image, (p) => JSON.parse(readFileSync('public/assets/' + p)));
  const hero = await image('web/dawn-hero.webp'),
    production = await image('actors/production.webp');
  const old = globalThis.document;
  let skin;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    skin = bindHero(hero);
  } finally {
    if (old === undefined) delete globalThis.document;
    else globalThis.document = old;
  }
  const skins = bindResidentLibrary(skin);
  skins[0] = skins[1] = skin;
  const actors = {
    hero,
    skill: hero,
    skins,
    assembly,
    production,
    chapter: { portrait: () => assert.fail('不应加载固定半身像') },
  };
  const c = createCanvas(480, 270).getContext('2d');
  const render = (cell, mood = 'speak', elapsed = 0.08, clock = 0.3, lib = assembly, gear) => {
    c.clearRect(0, 0, 480, 270);
    assert(
      paintActorPortrait(
        c,
        { ...actors, assembly: lib },
        cell,
        mood,
        '你，来啦',
        elapsed,
        clock,
        0,
        0,
        160,
        gear,
      ),
    );
    const pixels = c.getImageData(0, 0, 160, 160).data;
    assert(pixels.some((v) => v));
    return Buffer.from(pixels);
  };
  assert(!paintActorPortrait(c, actors, 999, 'speak', '', 0, 0, 0, 0, 160));
  for (const id of Object.keys(assembly.cells).map(Number)) {
    const speak = render(id);
    assert.notDeepEqual(speak, render(id, 'think'));
    assert.notDeepEqual(speak, render(id, 'surprise'));
    assert.notDeepEqual(speak, render(id, 'speak', 0.08, 0.9));
    assert.notDeepEqual(speak, render(id, 'speak', 0.03));
    assert.deepEqual(render(id, 'speak', 0.03), render(id, 'speak', 2));
  }
  await assembly.prepare(assembly.gear['ember-coat']);
  const panel = await image('ui/panel.png');
  function box(speaker, portrait, gear) {
    c.clearRect(0, 0, 480, 270);
    drawDialogue(
      c,
      { actors, panel },
      { lines: [{ speaker, text: '你好', portrait }], index: 0, charT: 0.074 },
      0.3,
      false,
      'manual',
      gear,
    );
    return Buffer.from(c.getImageData(16, 182, 80, 80).data);
  }
  for (const index of [0, 16]) assert.notDeepEqual(box('我', index), box('我', index, ['ember-coat']));
  assert.deepEqual(box('米拉', 8), box('米拉', 8, ['ember-coat']));
  assert.notDeepEqual(box('守驿人·诺伊', 9), box('行商·巴洛', 9));
  const recipe = assembly.cells[2];
  for (const slot of ['hair', 'hat', 'coat']) {
    const lib = withRecipe(assembly, 2, { ...recipe, slots: { ...recipe.slots, [slot]: 'none' } });
    assert.notDeepEqual(render(2), render(2, 'speak', 0.08, 0.3, lib));
  }
});
