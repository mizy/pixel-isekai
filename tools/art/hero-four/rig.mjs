import { definition } from './definition.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { command, sample, draw } from 'mz-animate';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
export const front = 'art-source/characters/front-walk-v5/hero';
export async function build(dir, root, extra = {}, exact=false) {
  mkdirSync(root);
  const kit = await loadImage('art-source/characters/hero-four/' + (dir === 'se' || dir === 'ne' ? 'diagonal' : 'kit') + '.png');
  const source = {};
  for (const k of ['head', 'left', 'right', 'leg', 'boot', 'body', 'coatL', 'coatR', 'scarf'])
    source[k] = await loadImage(join(front, k + '.png'));
  function crop(im, x, y, w, h, W = w, H = h, flip = false) {
    const c = createCanvas(W, H),
      g = c.getContext('2d');
    if (flip) {
      g.translate(W, 0);
      g.scale(-1, 1);
    }
    g.drawImage(im, x, y, w, h, 0, 0, W, H);
    return c;
  }
  const images = {};
  const sheet = dir === 'down' ? await loadImage('art-source/characters/hero-four/poses.png') : null;
  const input = definition(dir, {
    source,
    kit,
    sheet,
    crop,
    emit(id, im) {
      images[id] = im;
      writeFileSync(
        join(root, id + '.png'),
        im.toBuffer ? im.toBuffer('image/png') : crop(im, 0, 0, im.width, im.height).toBuffer('image/png'),
      );
    },
  });
  if(exact)input.clips=extra;
  else Object.assign(input.clips, extra);
  writeFileSync(join(root, 'input.json'), JSON.stringify(input));
  const out = join(root, 'runtime');
  for (const [op, args] of [
    ['new', { root, input }],
    ['bind', { base: 1 }],
    ['validate', { revision: 2 }],
    ['export', { format: 'runtime', revision: 2, out }],
  ]) {
    const r = await command(op, { project: join(root, 'edit'), ...args });
    assert(r.ok, JSON.stringify(r).slice(0, 420));
  }
  const rig = JSON.parse(readFileSync(join(out, 'runtime.json')));
  const c = createCanvas(1152, 1408);
  return (action, i) => {
    const pose = sample(rig, action, i * 40);
    assert(!pose.errors.length);
    draw(c.getContext('2d'), rig, images, pose);
    return c;
  };
}
