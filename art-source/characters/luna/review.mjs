import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { load } from '../../../tools/workbench/frames.mjs';

const { bindHero, bindResidentLibrary, loadAssembly, residentLooks } = await load('assets');
const { sampleActorRig } = await load('animation');
const image = (path) => loadImage('public/assets/' + path);
const data = (path) => JSON.parse(readFileSync('public/assets/' + path, 'utf8'));
const previous = globalThis.document;
let skins;
try {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  skins = bindResidentLibrary(bindHero(await image('web/dawn-hero.webp')));
} finally {
  if (previous === undefined) delete globalThis.document;
  else globalThis.document = previous;
}
const pose = { dir: 'down', phase: 0, time: 0, stride: 0.25, moving: false };
const assembly = await loadAssembly(image, data);
const sheets = { skins, assembly, production: await image('actors/production.webp') };
import { mkdirSync, writeFileSync } from 'node:fs';
const { drawSkin } = await load('animation');
const out = '.verify/luna-review/';
mkdirSync(out, { recursive: true });
const art = await loadImage('art-source/characters/luna/standing/concept.png');
const w = 440,
  h = 850,
  ctx = (width = w, height = h) => createCanvas(width, height).getContext('2d');
const cell = (id) => residentLooks.find((x) => x.actorId === id).cell;
const board = ctx(w * 5, h * 2 + 120),
  diff = ctx(w * 5, h);
const save = (g, name) => writeFileSync(out + name + '.png', g.canvas.toBuffer('image/png'));
function label(g, text, x, y, size = 26) {
  g.fillStyle = '#ecf5ff';
  g.font = size + 'px "Heiti SC",sans-serif';
  g.fillText(text, x, y);
}
function panel(g) {
  g.fillStyle = '#142338';
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
}
function sample(id, i, x, y, scale, action = 0, t = 0) {
  return sampleActorRig(
    sheets,
    cell(id),
    {
      ...pose,
      dir: i === 0 ? 'down' : i === 4 ? 'up' : i > 4 ? 'left' : 'right',
      aimAngle: ((2 - i) * Math.PI) / 4,
      moving: action > 0,
      sprint: action === 2,
      time: t,
      stride: t % 1,
    },
    { x, y },
    scale,
  ).live;
}
panel(board);
label(board, '01    露娜   /   五向原画', 26, 40);
label(board, '02    正式游戏   /   共用女性骨架', 26, h + 100);
const metrics = {};
// Use the same camera scale across all views, registered at the feet.
// Exclude the grey drop shadow and neighbouring characters from the reference mask.
for (const [i, dir] of ['down', 'se', 'right', 'ne', 'up'].entries()) {
  const g = ctx(),
    ref = ctx();
  const mid = [228, 571, 895, 1216, 1546][i];
  ref.drawImage(art, mid - 160, 0, 320, h, w / 2 - 160, 0, 320, h);
  const rig = sample('luna', i, w / 2, 834, 27);
  drawSkin(g, rig);
  const a = ref.getImageData(0, 0, w, h).data,
    b = g.getImageData(0, 0, w, h).data,
    d = g.createImageData(w, h);
  let intersection = 0,
    union = 0;
  for (let k = 0; k < a.length; k += 4) {
    const y = Math.floor(k / (4 * w));
    const original =
      a[k + 3] >= 128 && y < 834 &&
      (Math.max(a[k], a[k + 1], a[k + 2]) - Math.min(a[k], a[k + 1], a[k + 2]) > 26 ||
        Math.max(a[k], a[k + 1], a[k + 2]) < 132);
    const actual = b[k + 3] >= 128;
    if (original || actual) union++;
    if (original && actual) intersection++;
    d.data.set(
      original && actual
        ? [69, 83, 110, 255]
        : original
          ? [255, 157, 68, 255]
          : actual
            ? [51, 218, 208, 255]
            : [19, 29, 45, 255],
      k,
    );
  }
  diff.putImageData(d, i * w, 0);
  metrics[dir] = { intersection, union, iou: +(intersection / union).toFixed(4) };
  board.fillStyle = '#dad8da';
  board.fillRect(i * w, h + 120, w, h);
  board.drawImage(ref.canvas, i * w, 60);
  board.drawImage(g.canvas, i * w, h + 120);
}
save(board, 'comparison');
save(diff, 'diff');
console.log(metrics);
const ids = ['mira', 'luna', 'rosa'],
  names = ['米拉', '露娜', '罗莎'];
const lineup = ctx(990, 590);
panel(lineup);
for (const [i, id] of ids.entries()) {
  const x = 165 + 330 * i,
    r = sample(id, 0, x, 520, 14);
  const face = ctx(990, 590);
  drawSkin(face, { ...r, layers: r.layers.filter((l) => l.name === 'head') });
  const data = face.getImageData(0, 0, 990, 590).data;
  let top = 590,
    end = 0;
  for (let k = 3; k < data.length; k += 4)
    if (data[k] >= 128) {
      const y = Math.floor(k / 3960);
      top = Math.min(top, y);
      end = Math.max(end, y);
    }
  const height = end - top + 1,
    ratio = (520 - top) / height;
  metrics[id] = { height, crownToFloor: 520 - top, ratio: +ratio.toFixed(2) };
  drawSkin(lineup, r);
  lineup.fillStyle = '#79d8ca';
  for (let j = top; j < 520; j += height) {
    lineup.fillRect(x - 125, j, 16, 2);
    lineup.fillRect(x - 125, j, 1, Math.min(height, 520 - j));
  }
  lineup.fillRect(0, 520, 990, 1);
  label(lineup, names[i] + '   ' + ratio.toFixed(2) + ' 头身', x - 87, 566, 22);
}
save(lineup, 'lineup');
writeFileSync(out + 'metrics.json', JSON.stringify(metrics, null, 2) + '\n');
if (process.argv.includes('--motion')) {
  mkdirSync(out + 'frames', { recursive: true });
  const g = ctx(1000, 660);
  for (let f = 0; f < 60; f++) {
    panel(g);
    for (const a of [1, 2]) {
      label(g, a === 1 ? '行走' : '跑步', 15, 30 + 330 * (a - 1), 19);
      for (let i = 0; i < 5; i++)
        drawSkin(g, sample('luna', i, 100 + i * 200, 315 + 330 * (a - 1), 9, a, (f * (a + 1)) / 60));
    }
    save(g, 'frames/' + String(f).padStart(3, '0'));
  }
}
