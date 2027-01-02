import { outfit } from './outfits.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  directory,
  axis,
} from '../../../../../art-source/characters/references/profiles/standards/registry.mjs';
import { painter } from '../../../../../art-source/characters/references/profiles/standards/hero/replay.mjs';

export const read = (p) => JSON.parse(readFileSync(p));
const kit = join(directory, 'hero/kit'),
  mira = join(directory, '../../mira/v1');
const sides = ['far', 'near'];
const ctx = () => createCanvas(600, 1024).getContext('2d');
function segment(g, name, bone, box = [0, 0, 600, 1024]) {
  // Trim each independent part to its own visible pixels, retaining the rest-space origin.
  const [x, y, w, h] = box.map(Math.round),
    data = g.getImageData(x, y, w, h).data;
  let l = w,
    r = 0,
    t = h,
    b = 0;
  for (let k = 3; k < data.length; k += 4)
    if (data[k] > 4) {
      const i = k >> 2,
        u = i % w,
        v = Math.floor(i / w);
      l = Math.min(l, u);
      r = Math.max(r, u + 1);
      t = Math.min(t, v);
      b = Math.max(b, v + 1);
    }
  if (r <= l || b <= t) throw Error('empty ' + name);
  const tile = createCanvas(r - l, b - t);
  tile.getContext('2d').drawImage(g.canvas, -x - l, -y - t);
  return { name, bone, tile, x: x + l, y: y + t };
}
function boot(g, name, bones, side) {
  const y = bones[side + 'Ankle'].xy[1];
  return [
    segment(g, name + '-shaft', side + 'Knee', [0, 0, 600, y + 13]),
    segment(g, name, side + 'Ankle', [0, y - 14, 600, 1038 - y]),
  ];
}
function legs(g, bones, side, name, box = [0, 0, 600, 1024]) {
  const [x, y, w, h] = box,
    k = bones[side + 'Knee'].xy[1];
  const out = [segment(g, name + '-thigh', side + 'Hip', [x, y, w, k - y + 11])];
  if (name === side) {
    const ankle = bones[side + 'Ankle'].xy[1];
    out.push(
      segment(g, name + '-shin', side + 'Knee', [x, k - 11, w, ankle + 24 - k]),
      segment(g, name + '-foot', side + 'Ankle', [x, ankle - 14, w, 1038 - ankle]),
    );
  } else out.push(segment(g, name + '-shin', side + 'Knee', [x, k - 11, w, y + h - k + 11]));
  return out;
}
function split(name, g, bones, dir) {
  if (name === 'head' || name === 'hair' || name === 'hat' || name === 'back')
    return [segment(g, name, name)];
  if (name.includes('scarf')) return [segment(g, name, 'scarf')];
  if (name.includes('lining') || name === 'skirt0') return [segment(g, name, 'hem')];
  if (name === 'guild-coat')
    return [segment(g, name, 'body', [0, 0, 600, 586]), segment(g, 'tails', 'hem', [0, 575, 600, 449])];
  if (name.endsWith('-pants')) {
    const out = [segment(g, name, 'pelvis', [0, 0, 600, 651])];
    for (const side of sides) {
      const left = bones[side + 'Hip'].xy[0] < axis;
      const box =
        dir === 'right' ? [0, 610, 600, 414] : [left ? 0 : axis, 610, left ? axis : 600 - axis, 414];
      out.push(...legs(g, bones, side, side + '-trouser', box));
    }
    return out;
  }
  for (const side of sides) {
    if (name === side) return legs(g, bones, side, side);
    if (!name.includes(side)) continue;
    if (name.endsWith('Shoe')) return boot(g, name, bones, side);
    if (name.endsWith('Sleeve')) {
      const y = bones[side + 'Elbow'].xy[1];
      return [
        segment(g, name, side + 'Shoulder', [0, 0, 600, y + 19]),
        segment(g, name + '-cuff', side + 'Elbow', [0, y - 19, 600, 1043 - y]),
      ];
    }
    const bone = /Arm$/.test(name)
      ? 'Shoulder'
      : /Forearm$/.test(name)
        ? 'Elbow'
        : /Hand$|Glove$/.test(name)
          ? 'Wrist'
          : /Shorts$|Thigh$/.test(name)
            ? 'Hip'
            : /Shin$/.test(name)
              ? 'Knee'
              : 'Ankle';
    return [segment(g, name, side + bone)];
  }
  return [segment(g, name, /pelvis|tunic/.test(name) ? 'pelvis' : 'body')];
}

async function dressedMira(dir, view) {
  const { bones } = view;
  const atlas = await loadImage(join(directory, 'candidate/F0', dir + '.png'));
  // Round the joined sleeve ends so a bent elbow cannot expose a square tile edge.
  function arm(g, id) {
    const side = id.startsWith('near') ? 'near' : 'far';
    const [x, y] = bones[side + 'Elbow'].xy;
    const isHand = id.endsWith('Hand');
    g.globalCompositeOperation = 'destination-in';
    g.beginPath();
    g.rect(0, isHand ? y : -1, 600, isHand ? 500 : y + 1);
    g.moveTo(x + 36, y);
    g.arc(x, y, 36, 0, Math.PI * 2);
    g.fill();
    if (!isHand) return [segment(g, id, side + 'Shoulder')];
    const wrist = bones[side + 'Wrist'].xy[1];
    return [
      segment(g, side + '-palm', side + 'Wrist', [0, wrist, 600, 1024 - wrist]),
      segment(g, id, side + 'Elbow', [0, 0, 600, wrist + 15]),
    ];
  }
  // Bind the full thigh and upper calf under the skirt, including the occluded knee.
  function uncoveredLeg(side) {
    const l = view.layers.find((row) => row.name === side);
    const g = ctx();
    g.drawImage(atlas, ...l.uv, ...l.origin, ...l.uv.slice(2));
    const y = bones[side + 'Knee'].xy[1];
    return [
      segment(g, side, side + 'Hip', [0, 0, 600, y + 10]),
      segment(g, side + 'Calf', side + 'Knee', [0, y - 10, 600, 78]),
    ];
  }
  if (dir === 'down') {
    const out = [];
    for (const { id, file } of read(join(mira, 'manifest.json')).layers) {
      const g = ctx();
      g.drawImage(await loadImage(join(mira, file)), 0, 0);
      if (/Hand$|Arm$/.test(id)) out.push(...arm(g, id));
      else if (sides.includes(id)) out.push(...uncoveredLeg(id));
      else out.push(...split(id, g, bones, dir));
    }
    const forearms = out.filter((p) => /Elbow$|Wrist$/.test(p.bone));
    const rest = out.filter((p) => !forearms.includes(p));
    rest.splice(
      rest.findIndex((p) => p.name === 'head'),
      0,
      ...forearms,
    );
    return rest;
  }
  const tiles = {},
    pose = read(join(directory, 'mira-pose.json'))[dir];
  // Profile face, hair and hat share a padded atlas frame. Register the jaw
  // against the neck rather than centering the frame over the waist.
  const profile = dir === 'right';
  const [nx, ny] = bones.neck.xy;
  const diagonal = dir === 'se';
  if (profile || diagonal) {
    const body = view.layers.find((l) => l.name === 'body');
    const [u, v, w] = body.uv;
    const g = ctx();
    if (diagonal) {
      // The cropped three-quarter face ends above the collar. Bridge it
      // with the narrow neck of the undressed rig, behind both layers.
      g.drawImage(atlas, u, v, w, 14, body.origin[0] + 4, ny - 48, w, 55);
    } else g.drawImage(atlas, u, v, w, 24, body.origin[0] + 10, ny - 56, w, 65);
    tiles.neck = [segment(g, 'neck', 'body')];
  }
  for (const type of ['faces', 'hair', 'hats', 'coats', 'skirts', 'shoes']) {
    const file = 'art-source/actor-parts/' + type + '/common';
    const view = read(file + '.json').find((row) => row.id === 'mira').views[dir];
    const img = await loadImage(file + '.png');
    for (const [key, part] of Object.entries(view)) {
      const g = ctx(),
        [u, v, w, h] = (part.native ?? part).uv;
      let name = key;
      if (key === 'head') {
        name = { faces: 'head', hair: 'hair', hats: 'hat' }[type];
        const scale = 2.04;
        g.drawImage(
          img,
          u,
          v,
          w,
          h,
          (profile ? nx - 34 : diagonal ? nx - 11 : axis) - (w * scale) / 2,
          profile ? ny - 363 : diagonal ? 21 : 12,
          w * scale,
          h * scale,
        );
      } else if (type === 'shoes') {
        const side = key.startsWith('near') ? 'near' : 'far';

        const width = w * 2;
        const boot = bones[side + 'Ankle'].xy[0];
        const top = 793;
        tiles[side] = uncoveredLeg(side);
        g.drawImage(img, u, v, w, h, boot - width / 2 + (dir === 'right' ? 26 : 0), top, width, 980 - top);
        name = side + 'Shoe';
      } else if (key === 'skirt') {
        name = 'skirt0';
        g.drawImage(img, u, v, w, h, axis - w, diagonal ? 558 : 564, w * 2, diagonal ? 196 : 190);
      } else if (key === 'body') {
        const width = w * (diagonal ? 1.36 : 1.24);
        g.drawImage(img, u, v, w, h, axis - width / 2, 384, width, 198);
      } else {
        const [x, y] = pose[key],
          arm = key.endsWith('Arm');
        g.drawImage(img, u, v, w, h, x - w * 1.02, y - (arm ? 35 : 22), w * 2.04, h * (arm ? 2 : 1.8));
      }
      tiles[name] = /Hand$|Arm$/.test(key) ? arm(g, name) : split(name, g, bones, dir);
    }
  }
  const order = [
    'farArm',
    'farHand',
    'far',
    'farShoe',
    'near',
    'nearShoe',
    'skirt0',
    ...(profile || diagonal ? ['neck'] : []),
    'body',
    'nearArm',
    'nearHand',
    'head',
    'hair',
    'hat',
  ];
  return order.flatMap((k) => tiles[k]);
}

export async function layers(rig, dir, look) {
  const view = rig.views[dir],
    bones = view.bones;
  if (look === 'fit') return outfit(rig, dir, await layers(rig, dir, 'base'), segment);
  if (look === 'mira') return dressedMira(dir, view);
  const out = [];
  if (look === 'base') {
    const atlas = await loadImage(join(directory, 'candidate', rig.spec.reference, dir + '.png'));
    for (const l of view.layers.filter((l) => !l.overlay)) {
      const g = ctx();
      g.drawImage(atlas, ...l.uv, ...l.origin, ...l.uv.slice(2));
      if (l.name.endsWith('Hand') && rig.spec.reference === 'F0')
        out.push(segment(g, l.name, l.name.replace('Hand', 'Elbow')));
      else out.push(...split(l.name, g, bones, dir));
    }
  } else {
    const { recipes, items } = read(join(kit, 'assembly.json')).views[dir];
    for (const name of recipes[look]) {
      const g = ctx();
      painter(bones, items[name], await loadImage(join(kit, dir, name + '.png')))(g);
      out.push(...split(name, g, bones, dir));
    }
  }
  return out;
}
