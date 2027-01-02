import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { originals } from './fit.mjs';
import { home } from './parts.mjs';
const out = join(home, 'kit');
const kit = JSON.parse(readFileSync(join(out, 'assembly.json')));
const fetchImage = (path) => loadImage(join(out, path + '.png'));
function panel(w, h) {
  const g = createCanvas(w, h).getContext('2d');
  g.fillStyle = '#192b41';
  g.fillRect(0, 0, w, h);
  return g;
}
function label(g, x, y, t, color = '#cee1ef', size = 18) {
  g.textAlign = 'center';
  g.fillStyle = color;
  g.font = 'bold ' + size + 'px sans-serif';
  g.fillText(t, x, y);
}
const save = (name, g) => writeFileSync(join(out, name + '.png'), g.canvas.toBuffer('image/png'));
// Only this review reads full character references. Use a single scale per reference.
const compare = panel(1800, 975);
for (const [i, look] of ['modern', 'guild'].entries()) {
  const { axis: x, chin, sole: floor } = originals[look];
  const a = await fetchImage(i ? '../../../../../front-01/front' : '../source/reference');
  const b = await fetchImage('down/' + look);
  const s = 540 / (floor - chin),
    l = i * 900;
  compare.save();
  compare.beginPath();
  compare.rect(l + 2, 45, 446, 910);
  compare.clip();
  compare.drawImage(a, l + 225 - x * s, 930 - floor * s, a.width * s, a.height * s);
  compare.restore();
  compare.drawImage(b, l + 675 - 270, 48, 540, 921.6);
  label(compare, l + 225, 40, (i ? 'GUILD' : 'MODERN') + '   /   ORIGINAL');
  label(compare, l + 675, 40, 'M0   /   ASSEMBLED', '#83dccf');
}
save('comparison', compare);
const lineup = panel(1130, 813);
for (const [i, path] of [
  '../../candidate/F0/down-base',
  'down/base',
  'down/modern',
  'down/guild',
].entries()) {
  const mid = 142 + 282 * i;
  const s = 0.575;
  lineup.drawImage(await fetchImage(path), mid - 303 * s, 687 - 980 * s, 600 * s, 1024 * s);
  label(
    lineup,
    mid,
    742,
    ['F0   /   MIRA', 'M0   /   HERO', 'M0   /   MODERN', 'M0   /   GUILD'][i],
    '#7be0cf',
    17,
  );
  label(lineup, mid, 776, i ? '840 px   /   240 px' : '819 px   /   234 px');
}
lineup.fillStyle = '#a1cddd88';
lineup.fillRect(20, 687, 1090, 1);
for (const [i, height] of [819, 840].entries()) {
  const x = i * 282 + 142;
  for (const v of [height, height - height / 3.5]) lineup.fillRect(x - 125, 687 - v * 0.575, 250, 1);
}
label(lineup, 565, 66, 'SHARED BODY    /    3.50 H', '#ecf6ff', 30);
label(lineup, 565, 110, 'F0    819 px                     M0    840 px                     +21 px   (2.56%)');
save('lineup', lineup);
const { items } = kit.views.down;
const atlas = panel(1460, 1530);
for (const [i, id] of Object.keys(items).entries()) {
  const img = await fetchImage('down/' + id);
  const x = (i % 8) * 180 + 100,
    y = Math.floor(i / 8) * 300 + 16;
  const k = Math.min(155 / img.width, 237 / img.height, 2);
  atlas.fillStyle = '#223850';
  atlas.fillRect(x - 85, y, 170, 285);
  atlas.drawImage(
    img,
    x - (k * img.width) / 2,
    y + 124 - (k * img.height) / 2,
    k * img.width,
    k * img.height,
  );
  label(atlas, x, y + 268, id, '#d1e6fa', 14);
}
save('parts', atlas);
const overview = panel(1110, 1458);
for (const [i, id] of ['base', 'modern', 'guild'].entries())
  overview.drawImage(await fetchImage(id), 0, i * 486, 1110, 486);
save('overview', overview);
