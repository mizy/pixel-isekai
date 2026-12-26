// Deterministic palette quantization for RGBA sprite buffers.
//
// Public inputs are plain RGBA image objects ({ w, h, data }); outputs are new
// image objects and palettes of RGB triples. This module has no I/O or shared
// state. Callers own image lifetime and file output.

const colorKey = (r, g, b) => (r << 16) | (g << 8) | b;

export function buildFreq(imgs) {
  const freq = new Map();
  for (const img of imgs) {
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] < 128) continue;
      const k = colorKey(img.data[i], img.data[i + 1], img.data[i + 2]);
      freq.set(k, (freq.get(k) || 0) + 1);
    }
  }
  return freq;
}

function medianCut(entries, k) {
  let boxes = [entries];
  while (boxes.length < k) {
    let bi = -1, best = -1, bestRange = -1;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.length < 2) continue;
      let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0, wsum = 0;
      for (const e of b) {
        if (e.r < rMin) rMin = e.r; if (e.r > rMax) rMax = e.r;
        if (e.g < gMin) gMin = e.g; if (e.g > gMax) gMax = e.g;
        if (e.b < bMin) bMin = e.b; if (e.b > bMax) bMax = e.b;
        wsum += e.w;
      }
      const range = Math.max(rMax - rMin, gMax - gMin, bMax - bMin);
      const score = range * Math.log(2 + wsum);
      if (score > best) { best = score; bi = i; bestRange = range; }
    }
    if (bi < 0 || bestRange <= 0) break;
    const box = boxes[bi];
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
    for (const e of box) {
      if (e.r < rMin) rMin = e.r; if (e.r > rMax) rMax = e.r;
      if (e.g < gMin) gMin = e.g; if (e.g > gMax) gMax = e.g;
      if (e.b < bMin) bMin = e.b; if (e.b > bMax) bMax = e.b;
    }
    const ch = (rMax - rMin >= gMax - gMin && rMax - rMin >= bMax - bMin) ? 'r' : (gMax - gMin >= bMax - bMin ? 'g' : 'b');
    const sorted = box.slice().sort((a, b) => (a[ch] - b[ch]) || (a.r - b.r) || (a.g - b.g) || (a.b - b.b));
    const totalW = sorted.reduce((s, e) => s + e.w, 0);
    let acc = 0, split = 1;
    for (let i = 0; i < sorted.length - 1; i++) {
      acc += sorted[i].w;
      if (acc >= totalW / 2) { split = i + 1; break; }
      split = i + 1;
    }
    split = Math.max(1, Math.min(sorted.length - 1, split));
    boxes.splice(bi, 1, sorted.slice(0, split), sorted.slice(split));
  }
  const palette = [];
  for (const box of boxes) {
    let r = 0, g = 0, b = 0, w = 0;
    for (const e of box) { r += e.r * e.w; g += e.g * e.w; b += e.b * e.w; w += e.w; }
    if (w > 0) palette.push([Math.round(r / w), Math.round(g / w), Math.round(b / w)]);
  }
  return palette;
}

export function quantizePalette(freq, k) {
  const entries = [];
  for (const [key, w] of freq) entries.push({ r: (key >> 16) & 255, g: (key >> 8) & 255, b: key & 255, w });
  entries.sort((a, b) => (b.w - a.w) || (a.r - b.r) || (a.g - b.g) || (a.b - b.b));
  let palette = medianCut(entries, k);
  const seen = new Set();
  palette = palette.filter((c) => { const key = colorKey(c[0], c[1], c[2]); if (seen.has(key)) return false; seen.add(key); return true; });
  for (let iter = 0; iter < 8 && palette.length > 0; iter++) {
    const sums = palette.map(() => [0, 0, 0, 0]);
    let changed = false;
    for (const e of entries) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < palette.length; i++) {
        const p = palette[i];
        const d = (p[0] - e.r) ** 2 + (p[1] - e.g) ** 2 + (p[2] - e.b) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
      sums[bi][0] += e.r * e.w; sums[bi][1] += e.g * e.w; sums[bi][2] += e.b * e.w; sums[bi][3] += e.w;
    }
    const next = [];
    for (let i = 0; i < palette.length; i++) {
      const s = sums[i];
      if (s[3] === 0) continue;
      const c = [Math.round(s[0] / s[3]), Math.round(s[1] / s[3]), Math.round(s[2] / s[3])];
      if (c[0] !== palette[i][0] || c[1] !== palette[i][1] || c[2] !== palette[i][2]) changed = true;
      next.push(c);
    }
    palette = next;
    if (!changed) break;
  }
  return palette;
}

export function mapToPalette(img, palette) {
  const out = new Uint8ClampedArray(img.data);
  const cache = new Map();
  for (let i = 0; i < out.length; i += 4) {
    const a = out[i + 3];
    if (a === 0) continue;
    if (a < 128) {
      // 半透明阴影：只把 RGB 压暗一点，不入调色板、不改 alpha
      out[i] = Math.round(out[i] * 0.8); out[i + 1] = Math.round(out[i + 1] * 0.8); out[i + 2] = Math.round(out[i + 2] * 0.8);
      continue;
    }
    const key = colorKey(out[i], out[i + 1], out[i + 2]);
    let idx = cache.get(key);
    if (idx === undefined) {
      let bd = Infinity; idx = 0;
      for (let j = 0; j < palette.length; j++) {
        const p = palette[j];
        const d = (p[0] - out[i]) ** 2 + (p[1] - out[i + 1]) ** 2 + (p[2] - out[i + 2]) ** 2;
        if (d < bd) { bd = d; idx = j; }
      }
      cache.set(key, idx);
    }
    const p = palette[idx];
    out[i] = p[0]; out[i + 1] = p[1]; out[i + 2] = p[2]; out[i + 3] = 255;
  }
  return { w: img.w, h: img.h, data: out };
}

export function quantizeOne(img, maxColors) {
  const palette = quantizePalette(buildFreq([img]), maxColors);
  return { img: mapToPalette(img, palette), palette };
}
