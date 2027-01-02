import { createCanvas } from '@napi-rs/canvas';

// Keep the centreline and width continuous through the join of the two leg drawings.
export function smoothKnee(img) {
  const { width: w, height: h } = img;
  const a = createCanvas(w, h),
    c = a.getContext('2d');
  c.drawImage(img, 0, 0);
  const p = c.getImageData(0, 0, w, h).data;
  const rows = Array.from({ length: h }, (_, y) => {
    let l = 0,
      r = w - 1;
    while (l < r && p[4 * (y * w + l) + 3] < 100) l++;
    while (r > l && p[4 * (y * w + r) + 3] < 100) r--;
    return [l, r + 1];
  });
  for (let y = Math.floor(h * 0.29); y < h * 0.64; y++) {
    const [l, r] = rows[y],
      delta = [0, 0];
    for (let j = -10; j <= 10; j++)
      for (let i = 0; i < 2; i++) delta[i] += ((rows[y + j][i] - rows[y][i]) * (11 - Math.abs(j))) / 121;
    const weight = Math.min(1, (y / h - 0.29) * 12, (0.64 - y / h) * 12);
    if (weight <= 0) continue;
    const left = l + Math.max(-2.9, Math.min(2.9, delta[0] * weight));
    const right = r + Math.max(-2.9, Math.min(2.9, delta[1] * weight));
    c.clearRect(0, y, w, 1);
    c.drawImage(img, l - 1, y, r - l + 2, 1, left - 1, y, right - left + 2, 1);
  }
  return a;
}

// Soften only the interior outlines at joint overlaps. Preserve the outside silhouette.
export function soften(c, region, strength = 0.8) {
  const { width: w, height: h } = c.canvas;
  const im = c.getImageData(0, 0, w, h),
    p = im.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = 4 * (y * w + x);
      if (!p[k + 3]) continue;
      const amount = region(x / w, y / h) * strength * Math.max(0, Math.min(1, (242 - p[k]) / 90));
      if (amount <= 0) continue;
      for (let j = 0; j < 3; j++) p[k + j] += ([250, 205, 171][j] - p[k + j]) * amount;
    }
  c.putImageData(im, 0, 0);
}

// Ease both silhouette edges onto the adjoining layer, keeping the pivot fixed.
export function joinEdges(c, start, end, left, right) {
  const { width: w, height: h } = c.canvas;
  const copy = createCanvas(w, h);
  copy.getContext('2d').drawImage(c.canvas, 0, 0);
  const pixels = c.getImageData(0, 0, w, h).data;
  for (let y = start; y < h; y++) {
    let a = 0,
      b = w - 1;
    while (a < b && pixels[(y * w + a) * 4 + 3] < 80) a++;
    while (b > a && pixels[(y * w + b) * 4 + 3] < 80) b--;
    if (a >= b) continue;
    const t = Math.min(1, (y - start) / (end - start)),
      k = t * t * (3 - 2 * t);
    const x0 = a + (left - a) * k,
      x1 = b + (right - b) * k;
    c.clearRect(0, y, w, 1);
    c.drawImage(copy, a, y, b - a + 1, 1, x0, y, x1 - x0 + 1, 1);
  }
}

// The thigh and calf rotate independently. Round their overlapping ends at the
// knee, so the corners of a rectangular UV crop cannot stick out when bent.
export function roundKnees(ctx, view, depth = 31) {
  for (const {
    id,
    uv: [x, y, w, h],
  } of view.layers) {
    if (!/^(near|far)(Boot)?$/.test(id)) continue;
    const lower = id.endsWith('Boot');
    const image = ctx.getImageData(x, y, w, h),
      px = image.data;
    for (let k = 0; k < depth; k++) {
      const row = lower ? k : h - 1 - k;
      let left = 0,
        right = w - 1;
      const alpha = (i) => px[(row * w + i) * 4 + 3];
      while (left < right && alpha(left) < 75) left++;
      while (right > left && alpha(right) < 75) right--;
      const half = (right - left) / 2,
        mid = (right + left) / 2;
      const radius = half * Math.sqrt(1 - ((depth - k) / depth) ** 2);
      for (let j = 0; j < w; j++)
        px[(row * w + j) * 4 + 3] *= Math.min(1, Math.max(0, radius - Math.abs(j - mid) + 0.5));
    }
    ctx.putImageData(image, x, y);
  }
}
