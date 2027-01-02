import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { axis } from '../registry.mjs';
import { bindPart } from '../adapt.mjs';
import { painter } from './replay.mjs';

export async function softHat() {
  const path = 'art-source/actor-parts/hats/common';
  const data = JSON.parse(readFileSync(path + '.json')).find((x) => x.id === 'guild');
  const atlas = await loadImage(path + '.png');
  return (source, host, dir) => {
    const { uv, box } = data.views[dir].head;
    const image = createCanvas(450, 248);
    image.getContext('2d').drawImage(atlas, ...uv, 0, 0, 450, 248);
    const part = { slot: 'hat', pivot: 'neck', localPivot: [(-box[0] * 450) / box[2], 409], angle: 0 };
    const fit = bindPart('guild-hat', part, source, host, dir);
    return { fit, draw: painter(host.views[dir].bones, fit, image) };
  };
}
// Keep the host's own face for this separate hair and hat probe.
export function probe(host, dir, draws, board, i, j) {
  const chin = host.views[dir].bones.neck.xy[1];
  const head = host.spec.head;
  const size = 600,
    g = createCanvas(size, size).getContext('2d');
  const a = [];
  for (const draw of draws) {
    g.save();
    g.translate(0, 505 - chin);
    draw(g);
    g.restore();
    a.push(g.getImageData(0, 0, size, size).data);
    g.clearRect(0, 0, size, size);
  }
  const [face, hair, hat] = a;
  let scalp = 0,
    exposed = 0,
    overlap = 0,
    hatPixels = 0,
    eye = 0,
    blocked = 0,
    coveredByHat = 0;
  const width = host.views[dir].layers.find((l) => l.name === 'head').bounds[2];
  for (let n = 0; n < face.length; n += 4) {
    const x = (((n >> 2) % size) - axis) / width,
      y = 1 + (Math.floor(n / 4 / size) - 505) / head;
    if (hat[n + 3] >= 128) {
      hatPixels++;
      if (hair[n + 3] >= 128) overlap++;
    }
    if (face[n + 3] < 128) continue;
    if (y < 0.27) {
      scalp++;
      if (hair[n + 3] < 128) exposed++;
    }
    if (dir === 'down' && Math.abs(x) > 0.08 && Math.abs(x) < 0.32 && y > 0.56 && y < 0.74 && face[n] < 140) {
      eye++;
      if (hair[n + 3] >= 128) blocked++;
      if (hat[n + 3] >= 128) coveredByHat++;
    }
  }
  const issues = [];
  if (!scalp || exposed / scalp > 0.02) issues.push('native.scalp');
  if (!hatPixels || overlap / hatPixels < 0.25) issues.push('hat.contact');
  if (dir === 'down' && (!eye || blocked / eye > 0.15 || coveredByHat)) issues.push('native.eye');
  g.translate(0, 505 - chin);
  for (const [k, draw] of draws.entries()) {
    draw(g);
    if (k) board.drawImage(g.canvas, i * 360 + (k - 1) * 180, j * 200 + 15, 180, 180);
  }
  return {
    host: host.spec.reference,
    dir,
    scalpLeak: exposed / scalp,
    eyeOcclusion: eye ? blocked / eye : null,
    hatEyePixels: coveredByHat,
    hatContact: overlap / hatPixels,
    issues,
  };
}
