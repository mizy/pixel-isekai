import { createCanvas, loadImage } from '@napi-rs/canvas';
import fs from 'node:fs';
const dir = process.argv[2] + '/',
  out = dir;
const { clips } = JSON.parse(fs.readFileSync(dir + 'motion.json'));
const c = createCanvas(576, 704),
  g = c.getContext('2d');
const results = {};
for (const { id, count } of clips) {
  results[id] = [];
  for (let j = 0; j < 3; j++) {
    let frames = [];
    for (let i = 0; i < count; i++) {
      const img = await loadImage(dir + id + '/' + j + '-' + i + '.webp');
      g.clearRect(0, 0, 576, 704);
      g.drawImage(img, 0, 0, 576, 704);
      const a = g.getImageData(0, 0, 576, 704).data;
      let top = 704,
        bottom = 0,
        gaps = [],
        on = false;
      for (let y = 0; y < 704; y++) {
        let pixels = 0;
        for (let x = 0; x < 576; x++) if (a[(y * 576 + x) * 4 + 3] > 128) pixels++;
        if (pixels >= 3) {
          if (on && y > bottom + 1) gaps.push([bottom, y]);
          on = true;
          top = Math.min(top, y);
          bottom = y;
        }
      }
      frames.push([top * 2, 1320 - (bottom + 1) * 2, gaps]);
    }
    results[id].push(frames);
  }
  console.log(
    id,
    results[id].map((f) => [
      Math.min(...f.map((x) => x[1])),
      Math.max(...f.map((x) => x[1])),
      f.filter((x) => x[2].length).length,
    ]),
  );
}
fs.writeFileSync(out + 'contact.json', JSON.stringify(results));
