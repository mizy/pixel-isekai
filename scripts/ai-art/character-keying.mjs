import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, createCanvas, loadImage } from './character-settings.mjs';


// ---------------- color / key helpers ----------------
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d + 6) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, mx === 0 ? 0 : d / mx, mx];
}
function hueDistance(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
function bgLike(r, g, b, mode, bgHue) {
  const [h, s, v] = rgbToHsv(r, g, b);
  const dh = hueDistance(h, bgHue);
  if (mode === 'green') {
    if (v > 0.04 && s > 0.26 && dh < 34) return true;
    if (v < 0.55 && s > 0.18 && g > r * 1.18 && g > b * 1.18) return true;
    return false;
  }
  if (v > 0.04 && s > 0.22 && dh < 42) return true;
  // 暗部品红/紫红地面阴影：R、B 同时高于 G，且不偏棕/偏蓝
  if (v < 0.5 && s > 0.16 && r > g * 1.2 && b > g * 1.2 && Math.abs(r - b) <= 0.5 * Math.max(r, b)) return true;
  return false;
}
/** 量化后最终残留的强背景色判据（比 key 严格，避免误伤角色深色） */
function strongKeyLike(r, g, b, mode, bgHue) {
  const [h, s, v] = rgbToHsv(r, g, b);
  const dh = hueDistance(h, bgHue);
  if (mode === 'green') {
    if (s > 0.45 && v > 0.35 && dh < 30) return true;
    return g > 90 && g > r * 1.35 && g > b * 1.35 && s > 0.45;
  }
  if (s > 0.45 && v > 0.35 && dh < 28) return true;
  return Math.min(r, b) > 80 && r > g * 1.45 && b > g * 1.45 && Math.abs(r - b) < 0.4 * Math.max(r, b);
}
function estimateBgHue(data, w, h, mode, fallback) {
  let sx = 0, sy = 0, n = 0;
  const band = Math.max(2, Math.floor(Math.min(w, h) * 0.02));
  const add = (x, y) => {
    const i = (y * w + x) * 4;
    const [h, s, v] = rgbToHsv(data[i], data[i + 1], data[i + 2]);
    if (s > 0.5 && v > 0.4) {
      const rad = (h * Math.PI) / 180;
      sx += Math.cos(rad) * s;
      sy += Math.sin(rad) * s;
      n++;
    }
  };
  for (let y = 0; y < h; y += 2) for (let d = 0; d < band; d += 2) { add(d, y); add(w - 1 - d, y); }
  for (let x = 0; x < w; x += 2) for (let d = 0; d < band; d += 2) { add(x, d); add(x, h - 1 - d); }
  if (n === 0) return fallback;
  const hue = (Math.atan2(sy, sx) * 180) / Math.PI;
  return (hue + 360) % 360;
}

// ---------------- image buffers ----------------
async function readImageData(file) {
  const img = await loadImage(file);
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const data = new Uint8ClampedArray(ctx.getImageData(0, 0, img.width, img.height).data);
  return { width: img.width, height: img.height, data };
}
function cropData(full, fw, x0, y0, cw, ch) {
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const si = ((y0 + y) * fw + x0) * 4;
    out.set(full.subarray(si, si + cw * 4), y * cw * 4);
  }
  return out;
}
function createPngBuffer(w, h, data) {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(w, h);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
  return canvas.toBuffer('image/png');
}
function writePng(file, w, h, data) {
  fs.writeFileSync(file, createPngBuffer(w, h, data));
}
function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function rel(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

// ---------------- grid + cell keying ----------------
function gridCells(full, cols, rows) {
  const cw = Math.floor(full.width / cols), ch = Math.floor(full.height / rows);
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push({
        row: r,
        col: c,
        w: cw,
        h: ch,
        raw: cropData(full.data, full.width, c * cw, r * ch, cw, ch),
      });
    }
  }
  return { cw, ch, cells };
}

function computeBbox(data, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 128) continue;
      count++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (count === 0) return { x0: 0, y0: 0, x1: -1, y1: -1, w: 0, h: 0, count: 0 };
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, count };
}

/** 完整 key：去背景 → 连通域去噪 → 边缘 2px 去溢色 / 清毛边 → bbox */
function keyCell(raw, w, h, mode, bgHue, opts = {}) {
  const data = new Uint8ClampedArray(raw);
  const total = w * h;
  const stats = { removedBg: 0, removedComponents: 0, removedComponentPixels: 0, haloRemoved: 0, despilled: 0 };
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    if (data[i + 3] < 128 || bgLike(data[i], data[i + 1], data[i + 2], mode, bgHue)) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      stats.removedBg++;
    } else {
      data[i + 3] = 255;
    }
  }
  // 连通域去噪（4 邻域）
  const comp = new Int32Array(total);
  const stack = new Int32Array(total);
  const areas = [];
  for (let start = 0; start < total; start++) {
    if (data[start * 4 + 3] === 0 || comp[start] !== 0) continue;
    const id = areas.length + 1;
    let sp = 0, area = 0;
    stack[sp++] = start;
    comp[start] = id;
    while (sp > 0) {
      const p = stack[--sp];
      area++;
      const x = p % w, y = (p / w) | 0;
      if (x > 0) { const n = p - 1; if (data[n * 4 + 3] && !comp[n]) { comp[n] = id; stack[sp++] = n; } }
      if (x < w - 1) { const n = p + 1; if (data[n * 4 + 3] && !comp[n]) { comp[n] = id; stack[sp++] = n; } }
      if (y > 0) { const n = p - w; if (data[n * 4 + 3] && !comp[n]) { comp[n] = id; stack[sp++] = n; } }
      if (y < h - 1) { const n = p + w; if (data[n * 4 + 3] && !comp[n]) { comp[n] = id; stack[sp++] = n; } }
    }
    areas.push(area);
  }
  const largest = areas.reduce((m, a) => Math.max(m, a), 0);
  const minArea = Math.max(opts.minArea ?? 18, Math.round(largest * (opts.keepRatio ?? 0)));
  for (let p = 0; p < total; p++) {
    if (data[p * 4 + 3] === 0) continue;
    const area = areas[comp[p] - 1];
    if (area < minArea) {
      data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = data[p * 4 + 3] = 0;
      stats.removedComponents++;
      stats.removedComponentPixels++;
    }
  }
  // 边缘距离（前景距透明 ≤2px）
  const dist = new Uint8Array(total);
  let queue = new Int32Array(total);
  let qh = 0, qt = 0;
  for (let p = 0; p < total; p++) {
    if (data[p * 4 + 3] === 0) continue;
    const x = p % w, y = (p / w) | 0;
    let touch = false;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touch = true;
    else if (!data[(p - 1) * 4 + 3] || !data[(p + 1) * 4 + 3] || !data[(p - w) * 4 + 3] || !data[(p + w) * 4 + 3]) touch = true;
    if (touch) { dist[p] = 1; queue[qt++] = p; }
  }
  while (qh < qt) {
    const p = queue[qh++];
    if (dist[p] >= 2) continue;
    const x = p % w, y = (p / w) | 0;
    const next = [];
    if (x > 0) next.push(p - 1);
    if (x < w - 1) next.push(p + 1);
    if (y > 0) next.push(p - w);
    if (y < h - 1) next.push(p + w);
    for (const n of next) {
      if (data[n * 4 + 3] && dist[n] === 0) { dist[n] = dist[p] + 1; queue[qt++] = n; }
    }
  }
  for (let p = 0; p < total; p++) {
    if (data[p * 4 + 3] === 0 || dist[p] === 0) continue;
    const i = p * 4;
    let r = data[i], g = data[i + 1], b = data[i + 2];
    if (dist[p] === 1) {
      const [h, s, v] = rgbToHsv(r, g, b);
      const dh = hueDistance(h, bgHue);
      const halo = mode === 'green'
        ? (s > 0.3 && v > 0.05 && dh < 52) || (g > r * 1.25 && g > b * 1.25 && g > 40)
        : (s > 0.28 && v > 0.05 && dh < 54) || (r > g * 1.15 && b > g * 1.15 && Math.abs(r - b) < 0.65 * Math.max(r, b) && g < 130);
      if (halo) {
        data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
        stats.haloRemoved++;
        continue;
      }
    }
    let nr = r, ng = g, nb = b;
    if (mode === 'green') {
      if (g > r && g > b) {
        const spill = g - Math.max(r, b);
        if (spill > 0) ng = Math.max(Math.max(r, b), g - Math.round(spill * 0.85));
      }
      const [h, s] = rgbToHsv(nr, ng, nb);
      if (s > 0.22 && hueDistance(h, bgHue) < 46) {
        const lum = (0.299 * nr + 0.587 * ng + 0.114 * nb) * 0.65;
        nr = Math.round(nr * 0.4 + lum); ng = Math.round(ng * 0.4 + lum); nb = Math.round(nb * 0.4 + lum);
      }
    } else {
      if (r > g && b > g) {
        const spill = Math.min(r - g, b - g);
        if (spill > 0) {
          const cut = Math.round(spill * 0.85);
          nr = Math.max(g, r - cut);
          nb = Math.max(g, b - cut);
        }
      }
      const [h, s] = rgbToHsv(nr, ng, nb);
      if (s > 0.22 && hueDistance(h, bgHue) < 48) {
        const lum = (0.299 * nr + 0.587 * ng + 0.114 * nb) * 0.65;
        nr = Math.round(nr * 0.4 + lum); ng = Math.round(ng * 0.4 + lum); nb = Math.round(nb * 0.4 + lum);
      }
    }
    if (nr !== r || ng !== g || nb !== b) {
      data[i] = nr; data[i + 1] = ng; data[i + 2] = nb;
      stats.despilled++;
    }
  }
  const bbox = computeBbox(data, w, h);
  return { data, w, h, bbox, stats };
}

function quickInspect(raw, w, h, mode, bgHue) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (raw[i + 3] < 128 || bgLike(raw[i], raw[i + 1], raw[i + 2], mode, bgHue)) continue;
      count++;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  const bbox = count ? { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, count } : { x0: 0, y0: 0, x1: -1, y1: -1, w: 0, h: 0, count: 0 };
  return { bbox, ratio: count / (w * h) };
}
export { strongKeyLike, estimateBgHue, readImageData, createPngBuffer, writePng, sha256File, rel, gridCells, keyCell, quickInspect };
