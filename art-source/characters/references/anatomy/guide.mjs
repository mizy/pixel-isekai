// Derive both panels from the same frozen head and the eight body layers.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
const file = (name) => new URL(name, import.meta.url);
const data = (name) => JSON.parse(readFileSync(file(name + '.json')));
const img = (name) => loadImage(readFileSync(file(name + '.png')));
const head = await img('../mira/v1/head');
const points = data('pivots');
const base = createCanvas(600, 1024).getContext('2d');
for (const name of Object.keys(points)) base.drawImage(await img(name), 0, 0);
base.drawImage(head, 0, 0);
writeFileSync(file('guide-head.png'), readFileSync(file('../mira/v1/head.png')));
writeFileSync(file('figure.png'), base.canvas.toBuffer('image/png'));
const g = createCanvas(1190, 830).getContext('2d');
g.fillStyle = '#162539';
g.fillRect(0, 0, 1190, 830);
function label(x, y, text, color = '#eff6ff', size = 20) {
  g.font = 'bold ' + size + 'px sans-serif';
  g.fillStyle = color;
  g.fillText(text, x, y);
}
for (const [i, title] of ['01    FACE     /     MIRA', '02    BODY     /     F0    MIRA'].entries()) {
  g.fillStyle = '#203249';
  g.fillRect(15 + i * 590, 15, 570, 800);
  label(45 + i * 590, 64, title, '#eff6ff', 23);
}
function panel(image, x, y, scale, markers, color) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.drawImage(image, 0, 0);
  for (const [u, v] of markers) {
    g.beginPath();
    g.arc(u, v, 4 / scale, 0, 2 * Math.PI);
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = '#162539';
    g.lineWidth = 1.5 / scale;
    g.stroke();
  }
  g.restore();
}
panel(head, -203, -139, 1.66, Object.values(data('face-points')), '#ffcd82');
panel(
  base.canvas,
  542,
  -34,
  0.84,
  Object.entries(points)
    .filter(([id]) => /^(far|near)/.test(id))
    .map(([, v]) => v),
  '#78d5ce',
);
const face = data('face-measurements').reference.metrics;
const body = data('body-measurements').reference.metrics;
for (const [i, [name, value]] of [
  ['Head bounds', '272 × 234 px'],
  ['Iris centre span', face.eyeSpan + ' px'],
  ['Eye line / head height', (face.eyeLine * 100).toFixed(1) + '%'],
  ['Mouth to chin', 395 - data('face-points').mouth[1] + ' px'],
].entries()) {
  label(48, 612 + i * 48, name);
  label(374, 612 + i * 48, value, '#ffcd82');
}
for (const [i, [name, value]] of [
  ['HEADS', body.ratioWithFixedHead.toFixed(2)],
  ['SHOULDERS', body.shoulderSpan + ' px'],
  ['WAIST', body.waistWidth + ' px'],
  ['HIP PIVOTS', body.hipSpan + ' px'],
  ['HEIGHT', body.heightWithFixedHead + ' px'],
].entries()) {
  label(982, 154 + i * 137, name, '#eff6ff', 16);
  label(982, 184 + i * 137, value, '#78d5ce');
}
writeFileSync(file('guide.png'), g.canvas.toBuffer('image/png'));
