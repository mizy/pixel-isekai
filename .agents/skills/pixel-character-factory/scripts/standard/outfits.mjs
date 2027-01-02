import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  axis,
  ground,
  directory,
  directions,
} from '../../../../../art-source/characters/references/profiles/standards/registry.mjs';
const read = (path) => JSON.parse(readFileSync(path));
export const outfits = read(join(directory, 'trio/outfits.json'));
export const trials = Object.entries(outfits).map(([ref, p]) => [
  ref.toLowerCase() + '-fit',
  p.name,
  ref,
  'fit',
]);

async function source(folder, [batch, id], dir) {
  const file = 'art-source/actor-parts/' + folder + '/' + batch;
  const item = read(file + '.json').find((entry) => entry.id === id);
  if (!item?.views[dir]) throw Error('Missing ' + id + '/' + dir);
  const img = await loadImage(file + '.png');
  return { img, view: item.views[dir], front: item.views.down };
}

export async function outfit(rig, dir, base, segment) {
  const spec = rig.spec,
    config = outfits[spec.reference];
  const at = (key) => rig.views[dir].bones[key].xy;
  const angle = (directions.indexOf(dir) * Math.PI) / 4;
  const [hair, coat, skirt, boots, pants] = await Promise.all([
    source('hair', config.hair, dir),
    source('coats', config.coat, dir),
    source('skirts', config.skirt, dir),
    source('shoes', config.boots, dir),
    config.pants && source('socks', config.pants, dir),
  ]);
  const connected = spec.id === 'tall';
  const part = (name) => base.find((p) => p.name === name);
  const canvas = () => createCanvas(600, 1024).getContext('2d');
  const layers = [];
  function place(name, bone, src, key, x, y, w, h, tilt = 0, flip = false) {
    const g = canvas();
    g.translate(x, y);
    g.rotate(tilt);
    if (flip) g.scale(-1, 1);
    if (connected && name.endsWith('Sleeve')) {
      // Slope the sleeve from neck to arm without moving the shoulder pivot.
      g.transform(1, Math.sign(x - axis) * Math.abs(Math.cos(angle)) * 0.21, 0, 1, 0, 0);
    }
    if (connected && name === 'body') {
      // The bodice artwork stops short of the sleeve seams. Continue the linen yoke
      // behind the collar, over the undershirt and up to each shoulder socket.
      const span = Math.abs(Math.cos(angle));
      const shoulder = 42 + 36 * span;
      const waist = 41 + 11 * span;
      const linen = g.createLinearGradient(-shoulder, 0, shoulder, 0);
      for (const [stop, color] of [[0, '#aa7957'], [.24, '#ebd0a7'], [.5, '#b58362'], [.76, '#ebd0a7'], [1, '#ae8261']])
        linen.addColorStop(stop, color);
      g.fillStyle = linen;
      g.strokeStyle = '#704635';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-24, 0);
      g.bezierCurveTo(-shoulder + 3, 6, -shoulder + 1, 12, -shoulder + 5, 46);
      g.lineTo(-waist, h - 4);
      g.lineTo(waist, h - 4);
      g.lineTo(shoulder - 5, 46);
      g.bezierCurveTo(shoulder - 1, 12, shoulder - 3, 6, 24, 0);
      g.closePath();
      g.fill();
      g.stroke();
    }
    const opening = name === 'hair' && config.hairOpening?.[dir];
    if (opening) {
      // Widen the parting without enlarging the bun or shifting the crown.
      const [u,v,tw,th] = src.view[key].uv;
      const from = [0, 0.25, 0.75, 1].map(r=>Math.round(r*tw));
      const to = [0, (1-opening)/2, (1+opening)/2, 1].map(r=>Math.round(w*(r-0.5)));
      for(let i=0;i<3;i++)
        g.drawImage(src.img,u+from[i],v,from[i+1]-from[i],th,to[i],0,to[i+1]-to[i],h);
    } else g.drawImage(src.img, ...src.view[key].uv, -w / 2, 0, w, h);
    layers.push(segment(g, name, bone));
  }
  const neck = at('neck')[1],
    waist = at('waist')[1] - config.waistLift;
  function arm(side) {
    const joint = side + 'Shoulder',
      [x, y] = at(joint),
      [ex, ey] = at(side + 'Elbow');
    const tilt = Math.atan2(x - ex, ey - y);
    const shared = coat.view.nearArm.uv.join() === coat.view.farArm.uv.join();
    const pad = spec.widths.arm * (config.sleeveTilt ? 0.58 : 0.43);
    layers.push(part(side + 'Arm'), part(side + 'Forearm'), part(side + 'Hand'));
    place(
      side + 'Sleeve',
      joint,
      coat,
      side + 'Arm',
      x + Math.sin(tilt) * pad * (config.sleeveTilt ? -0.35 : 1),
      y - Math.cos(tilt) * pad,
      config.coat[3],
      pad + Math.hypot(ex - x, ey - y) + 7,
      tilt * (config.sleeveTilt ?? 1),
      shared && (side === 'far') !== (dir === 'up'),
    );
  }
  if (dir !== 'down') arm('far');
  for (const side of ['far', 'near']) {
    const hip = at(side + 'Hip'),
      knee = at(side + 'Knee'),
      foot = at(side + 'Ankle');
    const shoe = side + 'Shoe',
      key = boots.view[side] ? side : side + 'Boot';
    const [, , bw, bh] = config.boots;
    const w = (bw * boots.view[key].uv[2]) / boots.front[side].uv[2];
    const y = ground - bh;
    if (pants) {
      const g = canvas(),
        width = spec.widths.leg * 1.32;
      const lower = pants.view[side + 'Boot'];
      g.drawImage(
        pants.img,
        ...pants.view[side].uv,
        hip[0] - width / 2,
        hip[1] - 30,
        width,
        (lower ? knee[1] + 18 : y + 28) - hip[1] + 30,
      );
      if (lower)
        g.drawImage(pants.img, ...lower.uv, knee[0] - width / 2, knee[1] - 14, width, y + 42 - knee[1]);
      layers.push(
        segment(g, side + 'Trouser', side + 'Hip', [0, 0, 600, knee[1] + 12]),
        segment(g, side + 'Cuff', side + 'Knee', [0, knee[1] - 12, 600, 1024 - knee[1] + 12]),
      );
    } else {
      const shin = part(side + 'Shin');
      const covered = canvas();
      covered.drawImage(shin.tile, shin.x, shin.y);
      layers.push(part(side + 'Thigh'), segment(covered, shin.name, shin.bone, [0, 0, 600, foot[1] - 10]));
    }
    if (connected) layers.push(part(side + 'Shorts'));
    const g = canvas();
    g.drawImage(boots.img, ...boots.view[key].uv, foot[0] - w / 2 + Math.sin(angle) * w * 0.13, y, w, bh);
    // Keep the rotating shaft inside the ankle, away from the toe and heel.
    const shaft = canvas();
    shaft.beginPath();
    shaft.rect(0, 0, 600, foot[1] - 7);
    shaft.moveTo(foot[0] + bw * 0.34, foot[1] - 7);
    shaft.ellipse(foot[0], foot[1] - 7, bw * 0.34, 18, 0, 0, 2 * Math.PI);
    shaft.clip();
    shaft.drawImage(g.canvas, 0, 0);
    layers.push(
      segment(shaft, shoe + '-shaft', side + 'Knee', [0, 0, 600, foot[1] + 13]),
      segment(g, shoe, side + 'Ankle', [0, foot[1] - 14, 600, 1038 - foot[1]]),
    );
  }
  if (connected) layers.push(part('pelvis'));
  layers.push(part('neck'));
  if (connected) layers.push({ ...part('body'), name: 'torso' });
  const width = (src, key, w) => (w * src.view[key].uv[2]) / src.front[key].uv[2];
  const start = neck + config.coat[4];
  place('body', 'body', coat, 'body', axis, start, width(coat, 'body', config.coat[2]), waist - start + 13);
  place(
    'skirt',
    'hem',
    skirt,
    'skirt',
    axis,
    waist - 9,
    width(skirt, 'skirt', config.skirt[2]),
    config.skirt[3],
  );
  if (dir === 'down') arm('far');
  arm('near');
  layers.push(part('head'));
  const [, , hw, hh, dy] = config.hair;
  const [dx, offsetY, scaleX, scaleY] = config.hairFit?.[dir] ?? [0, 0, 1, 1];
  place(
    'hair',
    'hair',
    hair,
    'head',
    axis + dx,
    neck - spec.head + dy + offsetY,
    width(hair, 'head', hw * scaleX),
    (hh * scaleY * hair.view.head.uv[3]) / hair.front.head.uv[3],
  );
  return layers;
}
