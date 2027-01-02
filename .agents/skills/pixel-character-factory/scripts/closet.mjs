// Native UVs are references into the existing HD sheet. No second animation or texture.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { verifyShape } from './closet-quality.mjs';
import { splitSlots } from './closet-cut.mjs';
import { assemble } from './assembly.js';

export const directions = ['down', 'se', 'right', 'ne', 'up'];
const groups = {
  head: ['head'],
  coat: ['body', 'nearArm', 'nearHand', 'farArm', 'farHand'],
  skirt: Array.from({ length: 6 }, (_, i) => 'skirt' + i),
  legs: ['near', 'far'],
};
const labels = { head: '头部组合', coat: '上衣与双袖', skirt: '腰部与下摆', legs: '腿与鞋履' };
export function inventory({ id, name, body }, pack) {
  assert(
    /^[a-z][a-z0-9_-]+$/.test(id) && (!pack.id || pack.id === id) && (!pack.body || pack.body === body),
    '角色身份不符',
  );
  assert(['female', 'male', 'sturdy', 'child', 'tall'].includes(body), '无效体型');
  const slots = {};
  for (const [slot, bones] of Object.entries(groups)) {
    const views = {};
    for (const dir of directions) {
      const frame = pack.clips[dir + '-idle']?.[0];
      assert(frame, dir + ' 缺站姿');
      const required = slot === 'legs' && !['down', 'up'].includes(dir) ? [...bones, 'nearBoot', 'farBoot'] : bones;
      const sockets = (views[dir] = {});
      for (const bone of required) {
        const row = frame.find(([i]) => pack.parts[i].id === bone);
        assert(row && row.every(Number.isFinite), dir + ' 缺挂点 ' + bone);
        const uv = pack.parts[row[0]].variants[0];
        assert(uv.length === 4 && uv.every(Number.isInteger) && uv[2] > 0 && uv[3] > 0, '图块异常');
        sockets[bone] = { uv, pivot: row.slice(6, 8), anchor: row.slice(1, 4) };
      }
    }
    slots[slot] = { id: id + '/' + slot, name: name + ' · ' + labels[slot], views };
  }
  return { schema: 1, id, name, body, slots };
}
export async function exportCloset(out, profile, art) {
  const pack = JSON.parse(readFileSync(join(out, profile.id + '.json')));
  const index = inventory(profile, pack),
    texture = await loadImage(join(out, profile.id + '.webp'));
  const split = await splitSlots(out, index, art.rects, texture);
  const look = Object.fromEntries(
    Object.entries(index.slots).map(([k, v]) => [k, { ...v, texture: v.split ? split : texture }]),
  );
  index.metrics = {};
  for (const dir of directions) {
    const frame = createCanvas(1152, 1408);
    assemble(frame.getContext('2d'), pack, look, dir, 'idle', 0);
    const ref = art.original[dir];
    const m = verifyShape(ref, frame, dir);
    assert(m.iou > 0.97 && m.mae < 10, dir + ' 换装重组偏差 ' + JSON.stringify(m));
    index.metrics[dir] = m;
    writeFileSync(join(out, 'rest-' + dir + '.png'), ref.toBuffer('image/png'));
  }
  writeFileSync(join(out, 'wardrobe.json'), JSON.stringify(index));
}
