import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { outfits } from './outfits.mjs';
import { registry } from '../../../../../art-source/characters/references/profiles/standards/registry.mjs';
import { read } from './layers.mjs';
import { compile } from './build.mjs';

// Preserve the names used by wardrobe, blade and portrait attachments.
function nameOf(key) {
  const id = key.replace(/^(modern|guild)-/, '');
  const side = id.startsWith('near') ? 'near' : 'far';

  if (id === 'coat') return 'body';
  if (id.endsWith('Glove')) return side + 'Hand';
  if (id.endsWith('Sleeve')) return side + 'Arm';
  if (id.endsWith('-thigh')) return side;
  if (id.endsWith('-shin')) return side + 'Boot';
  return id;
}
export async function publishStandards(parts, pack) {
  const shared = new Map();
  const pending = [];
  const fits = {};
  const cast = read('art-source/characters/cast.json');
  const profiles = read('art-source/actor-parts/bodies/profiles.json');
  const specs = registry();
  const outfitsToBake = Object.entries(outfits).map(([ref, o]) => {
    const spec = specs.find(s => s.reference === ref);
    const slots = {face:spec.face, hair:o.hair[1], coat:o.coat[1], skirt:o.skirt[1],
      ...(o.pants && {socks:o.pants[1]}), shoes:o.boots[1]};
    const host = cast[spec.comparison];
    assert.equal(host.body, spec.id);
    assert.deepEqual(host.slots, slots, '标定穿戴与正式配方不一致 '+ref);
    fits[spec.id+'/'+slots.coat] = slots;
    return [ref,'fit',slots.coat];
  });
  function tile(img) {
    const key = img.width + 'x' + img.height + ':' + createHash('sha256').update(img.data()).digest('hex');
    if (!shared.has(key)) {
      const uv = [];
      shared.set(key, uv);
      pending.push({img,uv});
    }
    return shared.get(key);
  }
  const tracks = {};
  for (const [ref, look, binding] of [
    ['M0', 'modern', 'civil'],
    ['M0', 'guild', 'adventurer'],
    ['F0', 'mira', 'mira'],
    ...outfitsToBake,
  ]) {
    const set = await compile(ref, look, binding, tile);
    // The standards share a floor and ruler. Undo the generic NPC size factor once.
    const scale = look === 'fit' ? 0.8 * profiles.female.size / profiles[set.body].size : 0.8;
    const ids = new Map();
    for (const [key, { variants }] of Object.entries(set.parts)) {
      const raw = key.slice(key.indexOf('-') + 1);
      const id = look === 'fit' ? raw : raw === 'body' && ref === 'M0' ? 'torso' : nameOf(raw);
      ids.set(key, parts.push({ id, slot: '', variants }) - 1);
    }
    tracks[ref === 'M0' ? binding : set.body + '/' + binding] = Object.fromEntries(
      Object.entries(set.clips).map(([key, frames]) => [
        key,
        frames.map((frame) =>
          frame.map(([id, ...row]) => [
            ids.get(id),
            ...[
              576 + (row[0] - 576) * scale,
              1320 + (row[1] - 1320) * scale,
              row[2],
              row[3] * scale,
              row[4] * scale,
              ...row.slice(5),
            ].map((v) => +v.toFixed(4)),
          ]),
        ),
      ]),
    );
  }
  // Pack tall tiles first to keep all five standards on one bounded atlas.
  pending.sort((a,b) => b.img.height-a.img.height);
  for (const {img,uv} of pending) uv.push(...pack(img));
  return {tracks,fits};
}

// Rigid combat and story tracks address stable joint indices. Attach the same
// independent tiles used in locomotion, retaining their original grip distances.
export function bindActions(parts, dirs, sets) {
  const bindings = [];
  for (const [i, dir] of dirs.entries()) {
    const joint = parts[i];
    const key = { nod: 'head', sole: 'near', bent: 'near', fist: 'nearHand' }[joint.id] ?? joint.id;
    const side = key.startsWith('near') ? 'near' : 'far';
    const sourceSide = dir === 'down' ? (side === 'near' ? 'far' : 'near') : side;
    const chain = dir !== 'down' && dir !== 'up';
    const bind = (set) => {
      const idle = set[dir + '-idle'][0];
      const rows = [];
      function add(name, dx, dy, scale = 1) {
        const row = idle.find((r) => parts[r[0]].id === name);
        if (!row) return;
        const [index, , , , sx, sy, px, py] = row;
        rows.push([index, dx, dy, sx * scale, sy * scale, px, py]);
      }
      if (key === 'head') {
        const y = dir === 'down' ? 0 : dir === 'up' ? -13 : -30;
        add('head', 0, y);
        add('hair', 0, y);
      } else if (key === 'body') {
        for (const name of ['torso', 'collarBack', 'neck', 'lining', 'pants', 'tunic', 'body', 'tails']) {
          add(name, 0, ['pants', 'tunic'].includes(name) ? 271 : 195);
        }
      } else if (key === 'scarf') {
        add('scarf', dir === 'down' ? -98 : dir === 'up' ? 78 : 52, 0);
      } else if (key.endsWith('Arm')) add(sourceSide + 'Arm', 0, 0);
      else if (key.endsWith('Hand')) {
        const hand = idle.find((r) => parts[r[0]].id === sourceSide + 'Hand');
        const height = parts[hand[0]].variants[0][3];
        add(sourceSide + 'Hand', 0, joint.grip - (height * 0.8 - hand[7]) * hand[5] * 2);
        add(sourceSide + 'Sleeve-cuff', 0, 0);
      } else if (key === side || key.endsWith('Boot')) {
        if (key === side) add(sourceSide, 0, 0);
        if (!chain || key.endsWith('Boot')) {
          const dy = chain ? -8 : 140;
          add(sourceSide + 'Boot', 0, dy);
          add(sourceSide + 'Shoe-shaft', 0, dy);
          add(sourceSide + 'Shoe', 0, dy + 153);
        }
      }
      return rows;
    };
    const looks = sets.map(bind);
    const first = looks.find((a) => a.length)?.[0];
    joint.variants = first ? parts[first[0]].variants : [];
    bindings.push(looks);
  }
  return bindings;
}
