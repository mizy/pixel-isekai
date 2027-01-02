import { folders, dirs, rigSource } from './actor-source.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const bones = {
  face: ['head'],
  hair: ['head'],
  hat: ['head'],
  coat: ['body', 'nearArm', 'farArm', 'nearHand', 'farHand'],
  skirt: ['skirt'],
  socks: ['near', 'far', 'nearBoot', 'farBoot'],
  shoes: ['near', 'far', 'nearBoot', 'farBoot'],
};
const rect = (v) => Array.isArray(v) && v.length === 4 && v.every(Number.isFinite) && v[2] > 0 && v[3] > 0;

// A source atlas may contain independent pieces from several outfits. No character dependencies.
export async function importAtoms(dir, kit, builtin) {
  const rigs = ['male', 'female'].map((b) =>
    Object.fromEntries(dirs.map((d) => [d, { layers: rigSource(b, d).parts }])),
  );
  const pages = new Map();
  const batches = [];
  if (!existsSync(dir)) return pages;
  for (const [category, folder] of Object.entries(folders)) {
    const path = join(dir, folder);
    if (!existsSync(path)) continue;
    for (const file of readdirSync(path).sort()) {
      if (!file.endsWith('.json') || ['common.json', 'town.json'].includes(file)) continue;
      batches.push({ file, path, category });
    }
  }
  assert(!readdirSync(dir).some((n) => /\.(json|png)$/.test(n)), '部件需归入分类目录');
  for (const { file, path, category } of batches) {
    const stem = file.slice(0, -5);
    const batch = JSON.parse(readFileSync(join(path, file)));
    const single = !Array.isArray(batch);
    const entries = single ? [batch] : batch;
    const key = single ? 'gear-' + stem : category + '-' + stem;
    assert(/^[a-z][a-z0-9_-]*$/.test(stem) && key !== 'common' && !pages.has(key), file);
    if (single) assert(batch.id === stem && /^chapter-one\/[a-zA-Z0-9_/-]+\.png$/.test(batch.image), file);
    assert(entries.length, file);
    const image = await loadImage(single ? 'art-source/' + batch.image : join(path, stem + '.png'));
    assert(image.width <= 4096 && image.height <= 4096, file + ' 图集超限');
    const canvas = createCanvas(image.width, image.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    for (const { slot, id, name, views } of entries) {
      assert(slot === category, file + ' 分类不匹配');
      const label = file + ' ' + slot + '/' + id;
      assert(
        Object.hasOwn(bones, slot) &&
          typeof id === 'string' &&
          /^[a-z][a-z0-9_-]*$/.test(id) &&
          id !== 'none',
        label,
      );
      assert(
        typeof name === 'string' &&
          name.trim() &&
          !Object.hasOwn(kit.names[slot] ?? {}, id) &&
          !Object.hasOwn(builtin[slot] ?? {}, id),
        label + ' 重名或空名称',
      );
      assert.deepEqual(Object.keys(views).sort(), Object.keys(kit.views).sort(), label + ' 需要五向');
      (kit.names[slot] ??= {})[id] = name;
      for (const [direction, view] of Object.entries(kit.views)) {
        const pieces = views[direction];
        assert(Object.keys(pieces).length, label + ' ' + direction);
        if (single) {
          assert(
            ['coat', 'socks'].includes(slot) && pieces[slot === 'coat' ? 'body' : 'near'],
            label + ' 挂点',
          );
          for (const [bone, p] of Object.entries(pieces)) {
            assert(bones[slot].includes(bone), label + '/' + bone);
            for (const layer of [p, ...(p.under ?? [])]) {
              assert(layer.page === key && rect(layer.box) && rect(layer.uv), label);
              const [x, y, w, h] = layer.uv;
              assert(x >= 0 && y >= 0 && x + w <= image.width && y + h <= image.height, label + ' 越界');
            }
          }
          (view[slot] ??= {})[id] = pieces;
          continue;
        }
        for (const rig of rigs) {
          const names = rig[direction].layers.map((l) => l.id);
          const feet = names.includes('nearBoot') ? ['nearBoot', 'farBoot'] : ['near', 'far'];
          const required =
            slot === 'shoes'
              ? feet
              : slot === 'socks'
                ? ['near', 'far', ...feet]
                : slot === 'coat'
                  ? ['body']
                  : bones[slot];
          assert(
            Object.keys(pieces).every((k) => names.includes(k)) && required.every((k) => pieces[k]),
            label + ' ' + direction + ' 挂点不兼容',
          );
          if (slot === 'shoes')
            assert(
              Object.keys(pieces).every((k) => feet.includes(k)),
              label + ' 靴口错位',
            );
          for (const pair of ['Arm', 'Hand'])
            assert(!!pieces['near' + pair] === !!pieces['far' + pair], label + ' 缺少对侧部件');
        }
        const target = ((view[slot] ??= {})[id] = {});
        for (const [bone, p] of Object.entries(pieces)) {
          const at = label + ' ' + direction + '/' + bone;
          assert(bones[slot].includes(bone) && rect(p.box) && rect(p.uv) && p.uv.every(Number.isInteger), at);
          const [x, y, w, h] = p.uv;
          assert(x >= 0 && y >= 0 && x + w <= image.width && y + h <= image.height, at + ' 越界');
          assert(
            ctx.getImageData(x, y, w, h).data.some((v, i) => i % 4 === 3 && v),
            at + ' 空图',
          );
          assert(!p.mode || ['over', 'replace', 'coat', 'boot'].includes(p.mode), at);
          for (const field of ['hideBelow', 'shoulderX', 'restAngle'])
            if (field in p) assert(Number.isFinite(p[field]), at);
          if (p.binding !== undefined) assert(p.binding === id && !single, at + ' 绑定不匹配');
          for (const sub of [...(p.under ?? []), ...(p.overlay ? [p.overlay] : [])]) {
            const lock = slot === 'hair' && bone === 'head' && p.under?.length === 1 &&
              sub === p.under[0] && ['hairBack', 'hairTail'].includes(sub.tag);
            assert((slot === 'coat' || lock) && rect(sub.box) && rect(sub.uv) && sub.uv.every(Number.isInteger), at);
            const [u,v,w,h] = sub.uv;
            assert(u >= 0 && v >= 0 && u + w <= image.width && v + h <= image.height, at);
            assert(sub.restAngle === undefined || Number.isFinite(sub.restAngle), at);
          }
          if (p.elbow) {
            const upper = pieces[bone.replace(/Hand$/, 'Arm')];
            assert(slot === 'coat' && bone.endsWith('Hand') && upper && p.elbow.length === 2 &&
              p.elbow.every((v, i) => Number.isFinite(v) && v >= 0 && v <= upper.uv[i + 2]), at);
          }
          if (p.gait) assert(slot === 'coat' && /Arm$|Hand$/.test(bone) && Array.isArray(p.gait) &&
            p.gait.length === 2 && p.gait.every(Number.isFinite), at);
          target[bone] = {
            gait: p.gait,
            elbow: p.elbow,
            restAngle: p.restAngle,
            aligned: p.aligned,
            under: p.under,
            overlay: p.overlay,
            binding: p.binding,
            uv: p.uv,
            box: p.box,
            mode: p.mode,
            hideBelow: p.hideBelow,
            shoulderX: p.shoulderX,
            hideHair: p.hideHair === true || undefined,
            page: key,
          };
        }
      }
    }
    pages.set(key, canvas.toBuffer('image/webp', single ? 100 : 96));
  }
  return pages;
}
