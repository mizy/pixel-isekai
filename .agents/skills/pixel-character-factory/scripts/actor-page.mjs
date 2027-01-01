import { createCanvas } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
export function page() {
  const atlas = createCanvas(4096, 4096),
    ctx = atlas.getContext('2d');
  let x = 2,
    y = 2,
    row = 0;
  function pack(image) {
    const { width: w, height: h } = image;
    if (x + w + 2 > atlas.width) {
      x = 2;
      y += row + 4;
      row = 0;
    }
    assert(y + h + 2 <= atlas.height);
    ctx.drawImage(image, x, y);
    const uv = [x, y, w, h];
    x += w + 4;
    row = Math.max(row, h);
    return uv;
  }
  return {
    pack,
    finish() {
      const cropped = createCanvas(atlas.width, y + row + 2);
      cropped.getContext('2d').drawImage(atlas, 0, 0);
      return cropped;
    },
  };
}
