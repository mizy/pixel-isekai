import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const root = process.argv[2];
const { clips, fps } = JSON.parse(readFileSync(join(root, 'motion.json')));
const W = 1080,
  H = 1350,
  canvas = createCanvas(W, H),
  g = canvas.getContext('2d');
const encoder = spawn(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-n',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    W + 'x' + H,
    '-r',
    String(fps),
    '-i',
    'pipe:0',
    '-c:v',
    'libx264',
    '-crf',
    '16',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    join(root, 'Hero-HD.mp4'),
  ],
  { stdio: ['pipe', 'inherit', 'inherit'] },
);
const finished = once(encoder, 'close');
function text(str, x, y, size, color = '#eef5ff') {
  g.fillStyle = color;
  g.font = 'bold ' + size + 'px "Heiti SC", sans-serif';
  g.fillText(str, x, y);
}
const mint = '#8bf0cb';
for (const [j, { id, name, count }] of clips.entries()) {
  const cache = [];
  for (let i = 0; i < count; i++) {
    const images = await Promise.all([0, 1, 2].map((k) => loadImage(join(root, id, k + '-' + i + '.webp'))));
    g.fillStyle = '#0d1423';
    g.fillRect(0, 0, W, H);
    text('PIXEL STUDIO   /   主角动作', 44, 62, 29, mint);
    text(String(j + 1).padStart(2, '0') + '   ' + name, 723, 65, 42);
    for (let k = 0; k < 4; k++) {
      const x = 26 + (k % 2) * 520,
        y = 105 + Math.floor(k / 2) * 600;
      g.fillStyle = '#202e46';
      g.beginPath();
      g.roundRect(x, y, 507, 586, 27);
      g.fill();
      text(['正面', '背面', '左侧', '右侧'][k], x + 24, y + 49, 24, '#afc4e2');
      g.fillStyle = '#425574';
      g.fillRect(x + 50, y + 544, 407, 2);
      g.fillStyle = '#101b30';
      g.beginPath();
      g.ellipse(x + 254, y + 545, 105, 11, 0, 0, 7);
      g.fill();
      g.save();
      g.translate(x + 254, y - 5);
      if (k === 2) g.scale(-1, 1);
      g.imageSmoothingQuality = 'high';
      g.drawImage(images[[0, 2, 1, 1][k]], -240, 0, 480, 587);
      g.restore();
    }
    g.fillStyle = mint;
    g.fillRect(0, 1334, (W * (i + 1)) / count, 6);
    if (i === Math.floor(count * 0.4)) writeFileSync(join(root, id + '.png'), canvas.toBuffer('image/png'));
    cache.push(Buffer.from(canvas.data()));
  }
  for (let repeat = 0; repeat < Math.ceil(50 / count); repeat++)
    for (const bytes of cache) {
      if (!encoder.stdin.write(bytes)) await once(encoder.stdin, 'drain');
    }
}
encoder.stdin.end();
assert.equal((await finished)[0], 0);
