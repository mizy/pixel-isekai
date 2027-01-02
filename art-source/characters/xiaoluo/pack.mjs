// Slice the transparent turnaround into the factory's independent five-view slots.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../../actor-parts/', import.meta.url);
const image = await loadImage(new URL('./source.png', import.meta.url).pathname);
const dirs = ['down', 'se', 'right', 'ne', 'up'];
const slots = [
  [
    'hair',
    'hair',
    '向阳双马尾',
    86,
    208,
    [
      [2, 264],
      [276, 231],
      [519, 198],
      [731, 234],
      [972, 280],
    ],
  ],
  [
    'coat',
    'coats',
    '星星背带衫',
    386,
    192,
    [
      [7, 259],
      [281, 213],
      [538, 160],
      [754, 206],
      [984, 256],
    ],
  ],
  [
    'skirt',
    'skirts',
    '星星口袋裙',
    666,
    215,
    [
      [8, 252],
      [267, 240],
      [512, 211],
      [731, 244],
      [986, 255],
    ],
  ],
  [
    'shoes',
    'shoes',
    '珊瑚红搭扣鞋',
    985,
    211,
    [
      [67, 127],
      [305, 172],
      [537, 189],
      [791, 161],
      [1050, 131],
    ],
  ],
];
for (const [slot, folder, name, y, h, rects] of slots) {
  const base =
    slot !== 'hair' &&
    JSON.parse(readFileSync(new URL(folder + '/dot-adventure-child.json', root))).find(
      (r) => r.id === 'dot-xiaoluo-' + slot,
    );
  const views = {};
  const page = createCanvas(image.width, h + 4),
    ctx = page.getContext('2d');
  for (const [i, dir] of dirs.entries()) {
    const [x, w] = rects[i];
    ctx.drawImage(image, x, y, w, h, x, 2, w, h);
    const uv = [x, 2, w, h];
    if (slot === 'hair') {
      const box = [
        [-264, -399, 528, 398],
        [-245, -399, 452, 395],
        [-234, -399, 401, 393],
        [-219, -399, 451, 398],
        [-264, -399, 528, 398],
      ][i];
      views[dir] = { head: { uv, box, mode: 'over' } };
      continue;
    }
    const parts = (views[dir] = structuredClone(base.views[dir]));
    for (const part of Object.values(parts)) part.uv = uv;
    if (slot === 'coat') {
      // Shoulder pieces follow their own arm instead of rotating with the chest.
      const [start, width, arm, top, aw, ah] = [
        [58, 149, 2, 30, 62, 113],
        [53, 137, 2, 32, 81, 106],
        [38, 121, 4, 37, 96, 111],
        [22, 132, 104, 34, 97, 113],
        [52, 150, 2, 28, 68, 114],
      ][i];
      parts.body.uv = [x + start, 2, width, h];
      // Keep the side collar connected to the neck at full stride, with the hem fixed.
      if (dir === 'right') {
        parts.body.box[1] -= 24;
        parts.body.box[3] += 24;
      }
      for (const key of ['nearArm', 'farArm']) {
        parts[key].uv = [x + arm, 2 + top, aw, ah];
        parts[key].box = [-48, -32, 96, 108];
      }
    }
    if (slot === 'shoes')
      for (const piece of Object.values(parts)) {
        const box = piece.box;
        box[1] -= 27;
        box[3] += 27;
        piece.hideBelow = box[1] + 10;
      }
  }
  const path = folder + '/sunny-play';
  writeFileSync(new URL(path + '.png', root), page.toBuffer('image/png'));
  writeFileSync(
    new URL(path + '.json', root),
    JSON.stringify([{ slot, id: 'sunny-' + slot, name, views }], null, 2) + '\n',
  );
}
