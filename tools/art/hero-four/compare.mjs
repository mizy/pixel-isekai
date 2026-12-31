import { createCanvas, loadImage } from '@napi-rs/canvas';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
const [before, after] = process.argv.slice(2);
const c = createCanvas(1060, 1390),
  g = c.getContext('2d');
g.fillStyle = '#0e1727';
g.fillRect(0, 0, 1060, 1390);
const text = (s, x, y, col = '#edf4ff') => {
  g.font = 'bold 30px "Heiti SC"';
  g.fillStyle = col;
  g.fillText(s, x, y);
};
text('主角动作    /    同帧对比', 36, 50);
text('初版', 357, 50);
text('新版', 807, 50, '#80ecc0');
for (const [r, [id, title, j, i]] of [
  ['attack', '直拳', 0, 6],
  ['kick', '踢击', 0, 9],
  ['recover', '跪地', 1, 16],
  ['bow', '鞠躬', 0, 13],
].entries()) {
  const y = 71 + r * 329;
  text(title, 34, y + 147);
  text('F' + (i + 1), 34, y + 198, '#8faccf');
  for (const [k, root] of [before, after].entries()) {
    const x = 148 + k * 450;
    g.fillStyle = '#2a3b54';
    g.fillRect(x, y, 438, 320);
    g.fillStyle = '#ffb771';
    g.fillRect(x, y + 300, 438, 2);
    const im = await loadImage(join(root, id, j + '-' + i + '.webp'));
    g.drawImage(im, x + 63, y - 54, 309, 378);
  }
}
writeFileSync(join(after, 'compare.png'), c.toBuffer('image/png'));
