import { createCanvas } from '@napi-rs/canvas';
import { validPiece } from './atom-metrics.mjs';

// Count components in source texels without treating decorative islands as broken limbs.
export function textureStats(p, w, h) {
  const n = w * h;
  let solid = 0,
    isolated = 0,
    soft = 0,
    fringe = 0,
    holes = 0,
    edge = 0,
    contrast = 0;
  const opaque = (i) => p[i * 4 + 3] >= 128;
  for (let i = 0; i < n; i++) {
    const x = i % w,
      y = Math.floor(i / w),
      a = p[i * 4 + 3];
    if (a > 0 && a < 255) soft++;
    if (opaque(i)) {
      solid++;
      if (!x || !y || x === w - 1 || y === h - 1) edge++;
      if (x && y && x < w - 1 && y < h - 1) {
        if (
          !opaque(i - 1) &&
          !opaque(i + 1) &&
          !opaque(i - w) &&
          !opaque(i + w) &&
          !opaque(i - w - 1) &&
          !opaque(i - w + 1) &&
          !opaque(i + w - 1) &&
          !opaque(i + w + 1)
        )
          isolated++;
        if (opaque(i + 1)) contrast += Math.abs(p[i * 4 + 1] - p[i * 4 + 5]);
      }
    } else if (
      x &&
      y &&
      x < w - 1 &&
      y < h - 1 &&
      opaque(i - 1) &&
      opaque(i + 1) &&
      opaque(i - w) &&
      opaque(i + w)
    )
      holes++;
    if (
      a > 0 &&
      a < 128 &&
      (p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2] > 730 || p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2] < 24)
    )
      fringe++;
  }
  return {
    solid,
    soft,
    isolated,
    holes,
    fringe,
    edge,
    contrast: +(contrast / Math.max(1, solid)).toFixed(2),
  };
}
export function textureAudit() {
  const cache = new WeakMap();
  return (p) => {
    if (!validPiece(p)) return { error: 'invalid-rect' };
    const image = p.source;
    if (!cache.has(image)) cache.set(image, new Map());
    const samples = cache.get(image),
      key = p.uv.join(',');
    if (samples.has(key)) return samples.get(key);
    const [x, y, w, h] = p.uv;
    const c = createCanvas(w, h).getContext('2d');
    c.drawImage(image, x, y, w, h, 0, 0, w, h);
    const stats = textureStats(c.getImageData(0, 0, w, h).data, w, h);
    samples.set(key, stats);
    return stats;
  };
}
