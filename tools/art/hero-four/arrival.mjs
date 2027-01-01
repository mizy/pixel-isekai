// 25 fps. Angles relative to parents except shoulders, expressed in world space.
import { sceneMotion } from './scene-motion.mjs';
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';

const { root, preview, frames, save, clips } = await sceneMotion('arrival');
const keys = Array.from({ length: 25 }, (_, i) => [Math.round((i * (clips.arrival.duration / 40 - 1)) / 24)]);
save(frames('arrival'), process.argv[2]);
const sheet = createCanvas(1000, 800),
  c = sheet.getContext('2d');
c.fillStyle = '#8b8592';
c.fillRect(0, 0, 1000, 800);
keys.forEach(([i], j) => {
  const x = (j % 5) * 200,
    y = Math.floor(j / 5) * 160;
  c.fillStyle = '#ffd19a';
  c.fillRect(x, y + 148, 200, 1);
  c.fillText(String(i), x + 4, y + 16);
  c.drawImage(preview('arrival', i), x + 32, y, 136, 158);
});
writeFileSync(root + '/review.png', sheet.toBuffer('image/png'));
console.log(root);
