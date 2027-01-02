import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { load } from '../../../../tools/workbench/frames.mjs';
import { compile, baseVariant } from '../../pixel-character-factory/scripts/standard/build.mjs';

test('registered body preview is independent of the active cast', () => {
  assert.equal(baseVariant('S0')[0], 's0-base');
  assert.throws(() => baseVariant('unknown'), /未登记/);
});
test('game playback preserves the approved pieces, pivots and depth order on all eight headings', async () => {
  const { bindHero, bindResidentLibrary, loadAssembly } = await load('assets');
  const { sampleActorRig } = await load('animation');
  const image = (path) => loadImage('public/assets/' + path);
  const read = (path) => JSON.parse(readFileSync('public/assets/' + path));
  const hero = await image('web/dawn-hero.webp'),
    production = await image('actors/production.webp');
  const previous = globalThis.document;
  let skins;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    const skin = bindHero(hero);
    skins = bindResidentLibrary(skin);
    skins[0] = skins[1] = skin;
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  const sheets = {
    hero,
    royal: hero,
    skill: hero,
    royalSkill: hero,
    skins,
    production,
    assembly: await loadAssembly(image, read),
  };
  for (const [cell, ref, look] of [
    [0, 'M0', 'modern'],
    [1, 'M0', 'guild'],
    [2, 'F0', 'mira'],
  ]) {
    const expected = await compile(ref, look, look, (img) => [img.width, img.height]);
    for (const [i, dir] of ['right', 'se', 'down', 'se', 'right', 'ne', 'up', 'ne'].entries()) {
      for (const action of ['idle', 'walk', 'run']) {
        const frames = expected.clips[dir + '-' + action];
        for (const j of [0, Math.floor(frames.length / 2), frames.length - 1]) {
          const pose = {
            dir: 'down',
            aimAngle: (i * Math.PI) / 4,
            phase: 0,
            time: j / 25,
            stride: j / frames.length,
            moving: action !== 'idle',
            sprint: action === 'run',
          };
          const rig = sampleActorRig(sheets, cell, pose, { x: 0, y: 0 }, 1).live;
          assert.equal(rig.layers.length, frames[j].length, look + '/' + dir + '/' + action);
          for (const [k, [id, , , , , , px, py]] of frames[j].entries()) {
            const layer = rig.layers[k],
              part = layer.part;
            assert.equal(layer.source, production);
            assert.deepEqual([part.width, part.height], expected.parts[id].variants[0], id);
            assert.equal(part.pivotX, px);
            assert.equal(part.pivotY, py);
            assert.equal(Math.sign(layer.scaleX), i >= 3 && i <= 5 ? -1 : 1);
          }
        }
      }
    }
  }
});
