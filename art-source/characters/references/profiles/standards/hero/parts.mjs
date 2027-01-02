import { createCanvas, loadImage } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';
export const home = fileURLToPath(new URL('.', import.meta.url));
const grids = {
  identity: [
    [0, 428, 823, 1180, 1556, 1983],
    [0, 375, 793],
  ],
  modern: [
    [0, 347, 640, 899, 1180, 1536],
    [0, 282, 538, 855, 1024],
  ],
  guild: [
    [0, 350, 645, 897, 1170, 1536],
    [0, 318, 555, 832, 1024],
  ],
};
// The input consists exclusively of independently drawn items on a key colour.
export async function parts(id) {
  const [xs, ys] = grids[id];
  const img = await loadImage(join(home, 'source', id + '.png'));
  assert.equal(img.width, xs.at(-1));
  assert.equal(img.height, ys.at(-1));
  const g = createCanvas(img.width, img.height).getContext('2d');
  g.drawImage(img, 0, 0);
  return ys.slice(0, -1).map((y, j) =>
    xs.slice(0, -1).map((x, i) => {
      const w = xs[i + 1] - x,
        h = ys[j + 1] - y,
        frame = g.getImageData(x, y, w, h);
      let l = w,
        r = 0,
        t = h,
        b = 0;
      const a = frame.data;
      for (let n = 0; n < w * h; n++) {
        const k = n * 4,
          u = n % w,
          v = Math.floor(n / w);
        const max = Math.max(a[k], a[k + 2]);
        if (a[k + 1] > max + 30) {
          a[k + 3] = 0;
          continue;
        }
        a[k + 1] = Math.min(a[k + 1], max + 6);
        l = Math.min(l, u);
        r = Math.max(r, u);
        t = Math.min(t, v);
        b = Math.max(b, v);
      }
      assert(
        l > 0 && r < w - 1 && t > 0 && b < h - 1 && l < r,
        id + ' cell ' + j + '/' + i + ' crosses gutter ' + [l, r, t, b, w, h],
      );
      const tile = createCanvas(r - l + 1, b - t + 1);
      tile.getContext('2d').putImageData(frame, -l, -t);
      return tile;
    }),
  );
}
