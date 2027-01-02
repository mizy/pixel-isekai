import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { skeleton, ground, axis } from './registry.mjs';
const references = fileURLToPath(new URL('../../', import.meta.url));
const pose = JSON.parse(readFileSync(new URL('mira-pose.json', import.meta.url)));
pose.down = JSON.parse(readFileSync(join(references, 'anatomy/pivots.json')));
export const frontFiles = Object.fromEntries(
  [...Object.keys(pose.down), 'head'].map((name) => [
    name,
    join(references, name === 'head' ? 'mira/v1/head.png' : 'anatomy/' + name + '.png'),
  ]),
);
export const miraBindings = { body: ['neck', 'waist'], pelvis: ['waist', 'root'], head: ['neck', 'crown'] };
for (const side of ['far', 'near']) {
  miraBindings[side] = [side + 'Hip', side + 'Sole'];
  miraBindings[side + 'Arm'] = [side + 'Shoulder', side + 'Elbow'];
  miraBindings[side + 'Hand'] = [side + 'Elbow', side + 'Grip'];
}
export function miraSkeleton(p, dir) {
  const sk = skeleton(p, dir),
    b = sk.bones,
    points = pose[dir];
  const point = (name) => points[name].slice(0, 2);
  b.waist.xy = [axis, points.pelvis[1]];
  b.root.xy = [axis, points.near[1]];
  b.chest.xy = [axis, points.nearArm[1]];
  for (const s of ['near', 'far']) {
    const [x, y] = point(s + 'Hand'),
      dx = x - points[s + 'Arm'][0];
    b[s + 'Shoulder'].xy = point(s + 'Arm');
    b[s + 'Elbow'].xy = [x, y];
    b[s + 'Hip'].xy = point(s);
    const [leg] = point(s);
    const offset = dir === 'right' ? -17 : dir === 'se' ? -13 : dir === 'ne' ? -6 : Math.sign(leg - axis) * 4;
    b[s + 'Knee'].xy = [leg, 756];
    b[s + 'Ankle'].xy = [leg + offset, 919];
    b[s + 'Sole'].xy = [
      leg + offset + (dir === 'right' ? 35 : dir === 'down' || dir === 'up' ? 0 : 16),
      ground,
    ];
    const wrist = {
      down: { far: 190, near: 416 },
      up: { far: 189, near: 417 },
      se: { far: 399, near: 211 },
      right: { far: 304, near: 305 },
      ne: { far: 206, near: 391 },
    }[dir][s];
    b[s + 'Wrist'].xy = [wrist, 622];
    b[s + 'Grip'].xy = [wrist + Math.sign(dx) * 5, 651];
  }
  for (const n of Object.values(b))
    n.local = n.xy.map((v, i) => +(v - (n.parent ? b[n.parent].xy[i] : 0)).toFixed(2));
  return sk;
}
export async function drawMira(p, dir, face) {
  const sk = miraSkeleton(p, dir),
    output = [];
  const path = 'art-source/actor-parts/bodies/female/' + dir;
  const front = dir === 'down';
  const atlas = front ? null : await loadImage(path + '.png');
  const rects = front ? null : JSON.parse(readFileSync(path + '.json'));
  for (const name of [...Object.keys(pose[dir]).filter((n) => !n.endsWith('Boot')), 'head']) {
    const tile = createCanvas(600, 1024),
      g = tile.getContext('2d');
    if (front) g.drawImage(await loadImage(frontFiles[name]), 0, 0);
    else if (name === 'head') {
      const w = Math.round(p.widths.faceWidth * { se: 0.98, right: 0.96, ne: 0.98, up: 1 }[dir]);
      g.drawImage(face, axis - Math.round(w / 2), sk.top, w, p.head);
    } else {
      for (const part of [name, name + 'Boot']) {
        if (!pose[dir][part]) continue;
        const [x, y, px, py, scale, angle] = pose[dir][part];
        const uv = rects[part === 'pelvis' ? 'skirt' : part];
        g.save();
        g.translate(x, y);
        g.rotate(angle);
        g.scale(scale, scale);
        const source = createCanvas(uv[2], uv[3]);
        source.getContext('2d').drawImage(atlas, ...uv, 0, 0, uv[2], uv[3]);
        g.drawImage(source, -px, -py);
        g.restore();
      }
    }
    const [pivot, tip] = miraBindings[name];
    output.push({ name, pivot, tip, tile });
  }
  return { sk, output };
}
