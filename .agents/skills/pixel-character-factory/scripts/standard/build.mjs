import { trials } from './outfits.mjs';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, mkdtempSync, renameSync } from 'node:fs';
import { join, basename } from 'node:path';
import {
  directory,
  registry,
  directions,
} from '../../../../../art-source/characters/references/profiles/standards/registry.mjs';
import { layers, read } from './layers.mjs';
import { actions, pose, row } from './stride.mjs';
import { page } from '../actor-page.mjs';

export const variants = [
  ['m0-guild', '主角 · 公会装', 'M0', 'guild'],
  ['m0-modern', '主角 · 现代装', 'M0', 'modern'],
  ['m0-base', '标准男性 · 素体', 'M0', 'base'],
  ['f0-mira', '米拉 · 公会装', 'F0', 'mira'],
  ['f0-base', '标准女性 · 素体', 'F0', 'base'],
];
// Only the reaching forearm and wrist pass behind the torso. Keep each
// shoulder cap visible, and preserve glove-before-cuff order on either side.
function backOrder(list, transforms) {
  const behind = [],
    body = [],
    arms = [],
    head = [];
  for (const part of list) {
    const limb = /^(near|far)(Shoulder|Elbow|Wrist)$/.exec(part.bone);
    if (limb) {
      const away = limb[2] !== 'Shoulder' && transforms[limb[1] + 'Elbow'].behind;
      (away ? behind : arms).push(part);
    } else if (['head', 'hair', 'hat'].includes(part.bone)) head.push(part);
    else body.push(part);
  }
  return [...behind, ...body, ...arms, ...head];
}
export async function compile(ref, look, id, packTile) {
  const rig = read(join(directory, 'candidate', ref, 'rig.json'));
  const family = rig.spec.base === 'female' ? 'female' : 'hero';
  const timing = Object.fromEntries(
    actions.map((action) => [
      action,
      read('art-source/animation/locomotion/' + family + '/' + action + '.json'),
    ]),
  );
  const pack = { id, loop: true, body: rig.spec.id, parts: {}, clips: {} };
  for (const dir of directions) {
    const list = await layers(rig, dir, look);
    for (const p of list) {
      p.id = dir + '-' + p.name;
      if (pack.parts[p.id]) throw Error('duplicate ' + p.id);
      pack.parts[p.id] = { variants: [packTile(p.tile)] };
    }
    for (const action of actions) {
      const n = timing[action][dir].duration / 40;
      if (!Number.isInteger(n) || n < 2) throw Error('Invalid 25 FPS duration ' + dir + '-' + action);
      pack.clips[dir + '-' + action] = Array.from({ length: n }, (_, i) => {
        const transforms = pose(rig, dir, action, i / n, look === 'fit');
        const ordered = dir === 'up' && action !== 'idle' ? backOrder(list, transforms) : list;
        return ordered.map((p) => row(p.id, p, transforms[p.bone]));
      });
    }
  }
  return pack;
}
export async function bake(ref, look, id) {
  const atlas = page();
  const pack = await compile(ref, look, id, atlas.pack);
  return { pack, texture: atlas.finish().toBuffer('image/webp', 100) };
}

export function baseVariant(ref) {
  const profile = registry().find((p) => p.reference === ref);
  if (!profile) throw Error('未登记的标准体型 ' + ref);
  return (
    variants.find((v) => v[2] === ref && v[3] === 'base') ?? [
      ref.toLowerCase() + '-base',
      ref + ' · ' + ({ sturdy: '壮硕男性', child: '儿童' }[profile.id] ?? profile.id) + ' · 素体',
      ref,
      'base',
    ]
  );
}
export async function register(selected = variants.filter((v) => v[3] === 'base')) {
  for (const [id, name, ref, look] of selected) {
    const { pack, texture } = await bake(ref, look, id);
    const root = join('.verify', 'residents', id);
    mkdirSync(root, { recursive: true });
    const out = mkdtempSync('.verify/' + id + '-hd-'),
      run = basename(out);
    writeFileSync(join(out, id + '.json'), JSON.stringify(pack));
    writeFileSync(join(out, id + '.webp'), texture);
    const temp = join(root, run + '.tmp');
    writeFileSync(temp, JSON.stringify({ id, body: pack.body, name, run, standard: ref }));
    renameSync(temp, join(root, 'current.json'));
    console.log(id, run);
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--trio') await register(trials);
  else if (process.argv[2] === '--base') await register([baseVariant(process.argv[3])]);
  else if (process.argv[2] === '--all') await register(variants);
  else if (process.argv[2]) throw Error('使用 --base <体型编号> 或 --all');
  else await register();
}
