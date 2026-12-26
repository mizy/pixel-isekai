// Original pixel fixture for the offline pipeline. No inputs from published art.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { C, ellipse, makeBuf, rect, writePng } from '../../scripts/pixel-buffer.mjs';

function part(w, h, draw) {
  const image = makeBuf(w, h);
  draw(image);
  return image;
}

export function exampleRig() {
  const ink = C('28233d'), hair = C('a63d53'), skin = C('ffcf93');
  const gold = C('ffc857'), teal = C('2b948b'), shade = C('255469');
  const images = new Map();
  const views = {};
  const layer = (id, bone, source, x, y) => ({ id, bone, source, pivot: { x, y } });
  images.set('coat', part(25, 42, image => {
    rect(image, 3, 0, 19, 41, ink);
    rect(image, 0, 31, 25, 11, ink);
    rect(image, 4, 1, 17, 32, teal);
    rect(image, 1, 32, 23, 8, teal);
    rect(image, 4, 26, 17, 4, shade);
    rect(image, 10, 26, 5, 4, gold);
  }));
  images.set('cape', part(29, 30, image => {
    rect(image, 3, 0, 23, 29, shade);
    rect(image, 0, 21, 29, 9, shade);
    rect(image, 1, 26, 27, 2, gold);
  }));
  images.set('boot', part(9, 18, image => {
    rect(image, 1, 0, 7, 17, shade);
    rect(image, 0, 11, 9, 7, ink);
    rect(image, 1, 12, 7, 2, hair);
  }));
  for (const name of ['near', 'far']) {
    images.set(name, part(9, 26, image => {
      rect(image, 0, 1, 9, 22, ink);
      rect(image, 1, 2, 7, 18, name === 'near' ? teal : shade);
      rect(image, 1, 18, 7, 2, gold);
      rect(image, 2, 21, 5, 5, skin);
    }));
  }
  images.set('cap', part(43, 23, image => {
    ellipse(image, 21, 11, 17, 11, shade);
    rect(image, 2, 16, 39, 5, ink);
    rect(image, 4, 16, 35, 3, gold);
  }));
  for (const dir of ['down', 'right', 'up']) {
    images.set(dir, part(39, 39, image => {
      ellipse(image, 19, 19, 19, 19, ink);
      ellipse(image, 19, 19, 18, 18, hair);
      if (dir === 'up') return;
      const side = dir === 'right';
      ellipse(image, side ? 26 : 19, 24, side ? 11 : 15, 12, skin);
      for (const x of side ? [31] : [12, 24]) rect(image, x, 21, 3, 6, ink);
      rect(image, side ? 31 : 17, 31, 5, 1, hair);
    }));
    const cape = layer('cape', 'chest', 'cape', 14, 23);
    const coat = layer('coat', 'chest', 'coat', 12, 31);
    const layers = [
      layer('far', 'farHand', 'far', 4, 23),
      layer('leg0', 'toe0', 'boot', 4, dir === 'right' ? 14 : 16),
      layer('leg1', 'toe1', 'boot', 4, dir === 'right' ? 14 : 16),
      ...(dir === 'up' ? [coat, cape] : [cape, coat]),
      layer('near', 'nearHand', 'near', 4, 23),
      layer('face', 'head', dir, 19, 19),
      layer('cap', 'head', 'cap', 21, 22),
    ];
    views[dir] = { layers, anchors: {
      nearHand: { layer: 'near', x: 5, y: 23 },
      farHand: { layer: 'far', x: 3, y: 23 },
    } };
  }
  images.set('trim', part(5, 2, image => rect(image, 0, 0, 4, 2, gold)));
  const region = { x: 37, y: 89, width: 5, height: 2 };
  views.right.edits = { walk: [{ masks: { legs: region }, patches: [
    { frameId: 'scout/right/walk/0', part: 'legs', region, sourceId: 'trim' },
  ] }] };
  const sources = Object.fromEntries([...images.keys()].map(key => [key, key + '.png']));
  const clip = { action: 'walk', loop: true, frames: Array.from({ length: 8 }, () => ({ durationMs: 100 })) };
  return { rig: { actorId: 'scout', sources, views }, images, clip };
}

export function writeExample(dir) {
  const { rig, clip, images } = exampleRig();
  mkdirSync(dir);
  for (const [key, image] of images) writePng(join(dir, rig.sources[key]), image);
  for (const [name, data] of [['rig', rig], ['walk', clip]])
    writeFileSync(join(dir, name + '.json'), JSON.stringify(data, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeExample(process.argv[2]);
