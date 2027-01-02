import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';

export const hash = (b) => createHash('sha256').update(b).digest('hex');
export const round = (n) => Math.round(n * 10000) / 10000;
export function pixels(canvas) {
  const { width, height } = canvas;
  return { width, height, canvas, data: canvas.getContext('2d').getImageData(0, 0, width, height).data };
}
export async function decode(bytes) {
  const img = await loadImage(bytes),
    canvas = createCanvas(img.width, img.height);
  canvas.getContext('2d').drawImage(img, 0, 0);
  return pixels(canvas);
}
// Non-overlapping 8px SSIM on premultiplied luma. Ignore blocks empty in both inputs.
export function compare(a, b) {
  const { width: w, height: h } = a;
  if (w !== b.width || h !== b.height) throw Error('reference dimensions differ');
  const heat = createCanvas(w, h),
    ctx = heat.getContext('2d'),
    im = ctx.createImageData(w, h);
  let union = 0,
    intersection = 0,
    missing = 0,
    extra = 0,
    delta = 0,
    ssim = 0,
    blocks = 0;
  const luma = (v, i) => ((0.299 * v[i] + 0.587 * v[i + 1] + 0.114 * v[i + 2]) * v[i + 3]) / 255;
  const bounds = [w, h, -1, -1];
  for (let y = 0; y < h; y += 8)
    for (let x = 0; x < w; x += 8) {
      let n = 0,
        s = 0,
        t = 0,
        ss = 0,
        tt = 0,
        st = 0,
        active = false;
      for (let j = y; j < Math.min(y + 8, h); j++)
        for (let k = x; k < Math.min(x + 8, w); k++) {
          const i = (j * w + k) * 4,
            u = a.data[i + 3],
            v = b.data[i + 3],
            p = luma(a.data, i),
            q = luma(b.data, i);
          n++;
          s += p;
          t += q;
          ss += p * p;
          tt += q * q;
          st += p * q;
          if (Math.max(u, v) < 128) continue;
          active = true;
          union++;
          if (u < 128) extra++;
          else if (v < 128) missing++;
          else intersection++;
          let d = 0;
          for (let c = 0; c < 3; c++) d += Math.abs(a.data[i + c] * u - b.data[i + c] * v) / 255;
          delta += d;
          const error = Math.max(Math.abs(u - v), d / 3);
          if (error > 8) {
            bounds[0] = Math.min(bounds[0], k);
            bounds[1] = Math.min(bounds[1], j);
            bounds[2] = Math.max(bounds[2], k);
            bounds[3] = Math.max(bounds[3], j);
            im.data.set([u < 128 ? 0 : 255, v < 128 ? 0 : 140, u < 128 ? 255 : 0, Math.min(255, 60 + error)], i);
          }
        }
      if (!active) continue;
      s /= n;
      t /= n;
      blocks++;
      ssim +=
        ((2 * s * t + 6.5025) * (2 * (st / n - s * t) + 58.5225)) /
        ((s * s + t * t + 6.5025) * (ss / n - s * s + tt / n - t * t + 58.5225));
    }
  if (!union) throw Error('empty comparison');
  ctx.putImageData(im, 0, 0);
  return {
    metrics: {
      iou: round(intersection / union),
      ssim: round(ssim / blocks),
      color: round(1 - delta / (765 * union)),
      missing: round(missing / union),
      extra: round(extra / union),
      errorBounds: bounds[2] < 0 ? null : bounds,
    },
    heat: heat.toBuffer('image/png'),
  };
}
export const weights = Object.freeze({
  reference: 20,
  shape: 12,
  style: 10,
  projection: 8,
  anchor: 10,
  assembly: 12,
  lighting: 8,
  reuse: 8,
  space: 7,
  performance: 5,
});
export function score(evidence, level = 2, blockers = []) {
  const target = [95, 95, 95, 92, 90][level];
  if (!target) throw Error('invalid benchmark level');
  let coverage = 0,
    earned = 0;
  const pending = [],
    failures = [...blockers];
  for (const [id, weight] of Object.entries(weights)) {
    const check = evidence[id];
    if (!check) {
      pending.push(id);
      continue;
    }
    if (!Number.isFinite(check.value) || check.value < 0 || check.value > 1 || typeof check.ok !== 'boolean')
      throw Error('invalid score ' + id);
    coverage += weight;
    earned += check.value * weight;
    if (!check.ok) failures.push(id);
  }
  const measured = coverage ? round((100 * earned) / coverage) : null;
  const total = coverage === 100 ? measured : null;
  const status =
    failures.length || (total !== null && total < target) ? 'FAIL' : pending.length ? 'PENDING' : 'PASS';
  return { level, target, status, coverage, earned: round(earned), measured, total, pending, failures };
}
export function check(value, ok, actual, limit, fix) {
  return { value: round(Math.max(0, Math.min(1, value))), ok, actual, limit, ...(!ok && { fix }) };
}
export function propEvidence(prop, item, shadows, style) {
  const [x, y, r, b] = prop.high.bbox ?? [0, 0, 0, 0];
  const size = Math.max(Math.abs((r - x) / item.logicalSize[0] - 1), Math.abs((b - y) / item.logicalSize[1] - 1));
  const distance = prop.anchorDelta ? Math.max(...prop.anchorDelta.map(Math.abs)) : null;
  const shade = Math.min(...shadows.map((s) => s.structuralScore)) / 100;
  return {
    shape: check(
      Math.min(1 - size, prop.alphaIoU / 100),
      Object.entries(prop.fields).every(([k, v]) => k === 'anchored' || v) && size <= 0.02,
      { relativeSizeError: round(size), alphaIoU: prop.alphaIoU, fields: prop.fields },
      '≤2% size, ≥95% density IoU, valid matte and resolution',
      '检查轮廓、源图分辨率、缩放及透明边缘',
    ),
    style: check(
      style.color,
      style.color >= 0.95,
      style.color,
      '1× / 4× premultiplied color ≥0.95',
      '检查采样、透明边和调色',
    ),
    anchor: check(
      distance === null ? 0 : 1 - distance / 8,
      prop.fields.anchored,
      prop.anchorDelta,
      '≤1 logical px per axis',
      '按实际支撑点修正挂点，偏差为实测减声明值',
    ),
    lighting: check(
      shade,
      shadows.length === 2 && shadows.every((s) => s.status === 'OBSERVED'),
      shadows.map((s) => ({ density: s.density, away: s.directionAway, support: s.support })),
      'two densities, support ≥90%, light opposite cast',
      '将接触影移至支撑区域，投影背离光源',
    ),
  };
}
// Directed line landmarks in logical coordinates, independently specified on the reference.
export function projection(expected, observed) {
  if (!expected?.length || expected.length !== observed?.length) return;
  const angle = ([x, y, u, v]) => {
    if (![x, y, u, v].every(Number.isFinite) || (x === u && y === v)) throw Error('invalid projection segment');
    return Math.atan2(v - y, u - x);
  };
  const errors = expected.map((line, i) => (Math.acos(Math.cos(angle(line) - angle(observed[i]))) * 180) / Math.PI);
  const worst = Math.max(...errors);
  return check(1 - worst / 90, worst <= 3, errors.map(round), '≤3°', '按标准图对应边复核投影斜率');
}

// Match the alpha area contract rather than taking a single bilinear sample per 4×4 block.
export function areaSample(source, d = 4) {
  const w = source.width / d,
    h = source.height / d;
  if (!Number.isInteger(w) || !Number.isInteger(h)) throw Error('non-integral density');
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const out = (y * w + x) * 4,
        s = [0, 0, 0, 0];
      for (let j = 0; j < d; j++)
        for (let i = 0; i < d; i++) {
          const k = ((y * d + j) * source.width + x * d + i) * 4,
            a = source.data[k + 3];
          s[3] += a;
          for (let c = 0; c < 3; c++) s[c] += source.data[k + c] * a;
        }
      if (s[3]) for (let c = 0; c < 3; c++) data[out + c] = s[c] / s[3];
      data[out + 3] = s[3] / (d * d);
    }
  return { width: w, height: h, data };
}
