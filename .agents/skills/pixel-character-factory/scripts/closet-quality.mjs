import assert from 'node:assert/strict';
import { difference } from './compare.mjs';

// Compare the same opaque spans on both images, including the costume outline.
export function shape(canvas) {
  const { width: w, height: h } = canvas;
  const pixels = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const spans = [];
  for (let y = 0; y < h; y++) {
    let l = w,
      r = -1;
    for (let x = 0; x < w; x++)
      if (pixels[4 * (y * w + x) + 3] >= 128) {
        l = Math.min(x, l);
        r = x;
      }
    if (r >= l) spans.push([y, r - l + 1]);
  }
  assert(spans.length, '空白角色');
  const top = spans[0][0],
    sole = spans.at(-1)[0],
    height = sole - top + 1;
  const band = (p) => {
    const widths = spans
      .filter(([y]) => Math.abs((y - top) / height - p) < 0.025)
      .map((row) => row[1])
      .sort((a, b) => a - b);
    assert(widths.length, '轮廓断层');
    return widths[Math.floor(widths.length / 2)];
  };
  return { height, sole, shoulders: band(0.41), waist: band(0.53) };
}
export function verifyShape(ref, frame, dir) {
  const a = shape(ref),
    b = shape(frame),
    m = difference(ref, frame);
  const error = (k) => Math.abs(b[k] / a[k] - 1);
  assert(m.iou > 0.97 && m.mae < 10, dir + ' 重组偏差 ' + JSON.stringify(m));
  assert(
    error('height') <= 0.02 && error('shoulders') <= 0.03 && error('waist') <= 0.03,
    dir + ' 躯干轮廓变化 ' + JSON.stringify({ a, b }),
  );
  assert(Math.abs(a.sole - b.sole) <= 1, dir + ' 足底偏移');
  return {
    ...m,
    height: error('height'),
    shoulders: error('shoulders'),
    waist: error('waist'),
    sole: Math.abs(a.sole - b.sole),
  };
}
