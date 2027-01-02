import { landmarks } from './standard-alignment.mjs';
import { camera } from './standard-visibility.mjs';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { runnerImport } from 'vite';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  directory,
  ground,
  directions,
} from '../../../../art-source/characters/references/profiles/standards/registry.mjs';
import { layers, read } from '../../pixel-character-factory/scripts/standard/layers.mjs';
import { bake } from '../../pixel-character-factory/scripts/standard/build.mjs';
import { trials } from '../../pixel-character-factory/scripts/standard/outfits.mjs';
if (existsSync('/System/Library/Fonts/STHeiti Medium.ttc'))
  GlobalFonts.registerFromPath('/System/Library/Fonts/STHeiti Medium.ttc', 'Chinese');
const out = resolve(process.argv[2] ?? '.verify/trio/v2');
mkdirSync(join(out, 'frames'), { recursive: true });
const save = (file, g) => writeFileSync(join(out, file + '.png'), g.canvas.toBuffer('image/png'));
const { drawResident } = (
  await runnerImport(resolve('tools/workbench/live/resident-preview.js'), { configFile: false })
).module;
const concept = await loadImage(join(directory, 'trio/v2/styled.png'));
const points = read(join(directory, 'trio/v2/landmarks.json'));
const canvas = (w, h) => createCanvas(w, h).getContext('2d');
const board = canvas(2160, 710),
  sheet = canvas(1250, 1220);
function fill(g, col) {
  g.fillStyle = col;
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
}
function label(g, text, x, y, color = '#172942', size = 17) {
  g.fillStyle = color;
  g.font = 'bold ' + size + 'px Chinese, sans-serif';
  g.textAlign = 'center';
  g.fillText(text, x, y);
}
fill(board, '#fff');
fill(sheet, '#182b41');
const metrics = {},
  actors = [];
for (const [i, [id, name, ref, look]] of trials.entries()) {
  const rig = read(join(directory, 'candidate', ref, 'rig.json'));
  const stack = await layers(rig, 'down', look);
  const assembled = canvas(600, 1024);
  for (const { tile, x, y } of stack) assembled.drawImage(tile, x, y);
  save(ref, assembled);
  const actual = landmarks(stack);
  const target = points[ref],
    delta = {};
  const left = i * 720;
  label(board, ref + '   /   ' + name.split(' · ')[0], left + 360, 35, '#243c55', 21);
  const masks = [];
  for (const [col, [src, m]] of [
    [concept, target],
    [assembled.canvas, actual],
  ].entries()) {
    // Same native resolution throughout. Only translate the axis and sole.
    const a = canvas(500, 1024);
    fill(a, '#fff');
    a.drawImage(src, 250 - m.x, ground - m.floor);
    masks.push(a.getImageData(0, 0, 500, 1024).data);
    const center = left + 180 + 360 * col;
    board.drawImage(a.canvas, center - 130, 78, 260, 532.48);
    label(board, col ? '拼装' : '原画 V2', center, 68, '#497185');
    for (const k of ['top', 'crown', 'chin', 'belt', 'hem', 'boots', 'floor']) {
      const y = m[k] + ground - m.floor;
      delta[k] = (delta[k] ?? 0) + (col ? 1 : -1) * y;
      if (k === 'top') continue;
      board.fillStyle = ['crown', 'chin'].includes(k) ? '#d6694c' : '#277e80';
      for (const x of [center - 151, center + 129]) board.fillRect(x, 78 + y * 0.52, 22, 2);
      if (!col)
        label(
          board,
          { crown: '颅顶', chin: '下巴', belt: '腰带', hem: '下摆', boots: '靴口', floor: '脚底' }[k],
          left + 360,
          83 + y * 0.52,
          '#547080',
          13,
        );
    }
  }
  const diff = canvas(500, 1024),
    map = diff.createImageData(500, 1024);
  let intersection = 0,
    union = 0,
    err = 0;
  const [a, b] = masks;
  for (let p = 0; p < a.length; p += 4) {
    const ink = (v) => Math.min(v[p], v[p + 1], v[p + 2]) < 230;
    const x = ink(a),
      y = ink(b);
    map.data.set(
      x && y ? [38, 57, 78, 255] : x ? [227, 91, 49, 255] : y ? [0, 177, 171, 255] : [255, 255, 255, 255],
      p,
    );
    if (x || y) union++;
    if (x && y) {
      intersection++;
      for (let k = p; k < p + 3; k++) err += Math.abs(a[k] - b[k]);
    }
  }
  diff.putImageData(map, 0, 0);
  save(ref + '-diff', diff);
  const round = (v) => +v.toFixed(2);
  const iou = round((100 * intersection) / union);
  const d = Object.fromEntries(Object.entries(delta).map(([k, v]) => [k, round(v)]));
  metrics[ref] = {
    id,
    actual,
    target,
    parts: stack.length,
    iou,
    intersectionRgbMAE: round(err / intersection / 3),
    deltaPx: d,
  };
  label(
    board,
    '轮廓 IoU  ' + iou + '%    ·    颅顶 ' + d.crown + ' px    下巴 ' + d.chin + ' px',
    left + 360,
    642,
  );
  label(
    board,
    '腰带 ' + d.belt + ' px     下摆 ' + d.hem + ' px     靴口 ' + d.boots + ' px',
    left + 360,
    674,
    '#426777',
    15,
  );
  board.fillStyle = '#c8d2dd';
  board.fillRect(left, 0, 1, 710);
  if (process.argv.includes('--static')) continue;
  const { pack, texture } = await bake(ref, look, id),
    img = await loadImage(texture);
  actors.push({ pack, img, ref });
  for (const [j, dir] of directions.entries()) {
    sheet.save();
    sheet.translate(125 + j * 250, 410 + i * 390);
    drawResident(sheet, pack, img, 'idle', 0, dir, 0.305);
    sheet.restore();
  }
}
save('comparison', board);

writeFileSync(join(out, 'scores.json'), JSON.stringify(metrics, null, 2) + '\n');
if (!actors.length) process.exit(0);
save('five', sheet);
const g = canvas(1200, 480);
let index = 0;
for (const [action, dir, n] of [
  ['idle', 'down', 40],
  ['walk', 'se', 20],
  ['walk', 'right', 20],
  ['run', 'se', 14],
  ['run', 'right', 14],
  ['run', 'ne', 14],
  ['run', 'up', 14],
  ['run', 'nw', 14],
  ['run', 'left', 14],
  ['run', 'sw', 14],
  ['run', 'down', 14],
]) {
  for (let i = 0; i < n; i++) {
    fill(g, '#182b41');
    g.fillStyle = '#405269';
    g.fillRect(20, camera.ground, 1160, 1);
    for (const [j, { pack, img, ref }] of actors.entries()) {
      g.save();
      g.translate(200 + 400 * j, camera.ground);
      drawResident(g, pack, img, action, i / n, dir, camera.unit);
      g.restore();
      label(
        g,
        ref + '    ' + action.toUpperCase() + '  /  ' + dir.toUpperCase(),
        200 + j * 400,
        452,
        '#84dcca',
        15,
      );
    }
    if (g.getImageData(0, 0, 1200, camera.margin).data.some((v, k) => v !== [24, 43, 65, 255][k % 4]))
      throw Error('Animation exceeds preview bounds at frame ' + index);
    save('frames/' + String(index++).padStart(3, '0'), g);
  }
}
