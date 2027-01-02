// Export existing independent layers by atlas UV. Never sample a character render.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { directions } from '../../../../art-source/characters/references/profiles/standards/registry.mjs';

const [ref, group, batch, delta] = process.argv.slice(2);
const groups = {
  legs: /^(near|far)(Thigh|Shin|Foot)?$/,
  arms: /^(near|far)(Arm|Forearm|Hand)$/,
  torso: /^(pelvis|neck|body|nearShorts|farShorts)$/,
  head: /^head$/,
};
assert(
  /^[A-Z][0-9]+$/.test(ref) && Object.hasOwn(groups, group) && /^[\w-]+$/.test(batch ?? '') && delta?.trim(),
  '用法：标定编号 legs|arms|torso|head 新批次名 造型变化',
);
const root = 'art-source/characters/references/profiles/standards/candidate/' + ref;
const rig = JSON.parse(readFileSync(root + '/rig.json', 'utf8'));
const names = rig.views.down.layers
  .filter((l) => !l.overlay && groups[group].test(l.name))
  .map((l) => l.name);
assert(names.length, '没有匹配层');
const out = '.verify/body-refs/' + batch;
mkdirSync('.verify/body-refs', { recursive: true });
mkdirSync(out);
const angles = { down: '正面', se: '右前', right: '正右', ne: '右后', up: '背面' };
const tasks = [];
for (const dir of directions) {
  const view = rig.views[dir],
    atlas = await loadImage(root + '/' + dir + '.png');
  for (const name of names) {
    const layer = view.layers.find((l) => l.name === name && !l.overlay);
    assert(layer, ref + '/' + dir + '/' + name);
    const { uv, origin, pivot, tip, localPivot, bounds } = layer;
    const [u, v, w, h] = uv;
    assert(u >= 0 && v >= 0 && w > 0 && h > 0 && u + w <= atlas.width && v + h <= atlas.height);
    const folder = out + '/' + name;
    mkdirSync(folder, { recursive: true });
    const local = (key) => view.bones[key].xy.map((n, i) => +(n - origin[i]).toFixed(2));
    const tile = createCanvas(w, h);
    tile.getContext('2d').drawImage(atlas, ...uv, 0, 0, w, h);
    writeFileSync(folder + '/' + dir + '.png', tile.toBuffer('image/png'));
    const prompt = [
      '只绘制 ' +
        ref +
        ' 的 ' +
        name +
        '，' +
        angles[dir] +
        '（' +
        dir +
        '），一张透明底独立部件。以附图的轮廓、肤色、明暗簇与像素密度为基准。',
      '目标变化为「' +
        delta +
        '」。仅落实与当前层有关的变化。保持原骨点、观察角度和中立姿势，补全被相邻层遮住的连接端。',
      '参考图尺寸 ' +
        w +
        '×' +
        h +
        ' px，左上原点。' +
        pivot +
        ' 位于 [' +
        localPivot +
        ']，' +
        tip +
        ' 位于 [' +
        local(tip) +
        ']。坐标仅用于对位，必要时扩透明边容纳新轮廓。',
      group === 'arms' && /Hand$/.test(name) && ['ne', 'up'].includes(dir)
        ? '手掌朝大腿，画手背与小指侧缘，拇指向内，避免掌心外翻。'
        : '',
      '禁止整人、相邻部件、背景、文字、参考线、地影和额外视角。',
    ]
      .filter(Boolean)
      .join('\n');
    writeFileSync(folder + '/' + dir + '.txt', prompt + '\n');
    tasks.push({ ref, group, name, dir, uv, origin, bounds, pivot, tip, localPivot, localTip: local(tip) });
  }
}
writeFileSync(out + '/tasks.json', JSON.stringify(tasks, null, 2) + '\n');
console.log(out, names.length + ' 层', tasks.length + ' 个方向样件');
