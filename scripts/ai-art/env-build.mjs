#!/usr/bin/env node
// 《像素尽头》AI 环境美术后处理 / 瓦片拼装管线（可复跑）。
//
// 输入（原始大图不入库，默认位于 .verify/ai-env/raw/）：
//   concept-world.png（美术蓝图）title-panorama.png（标题全景）
//   tiles-{grass,ground,stone,water}.png（4×2 地形纹理表）
//   textures.png（4×2 屋顶/墙面材质表）
//   parts-{town,town2,nature,arcane}.png（4×2 部件表，前两张品红底、nature 品红底、arcane 纯绿底）
// 输出：
//   public/assets/ai/env/tileset.png       128×64（8×4，24 格，索引语义与程序化 tileset 完全一致）
//   public/assets/ai/env/title.png         480×270 标题全景
//   public/assets/ai/env/buildings/*.png   guild/smithy/tavern/tower/dungeon/house_0..5
//   public/assets/ai/env/props/*.png       stall_0..3 / tree / pillar / fountain / lamp / portal / …
//   public/assets/ai/env/env.json          运行时清单（文件 + 锚点偏移）
//   scripts/ai-art/env-manifest.json       来源/prompt/sha256/调色板/校验
//   .shots/ai-env-contact-sheet.png        验收联系表（tileset 8×8 平铺预览 + 建筑/道具 2× + 标题/概念稿）
//   .verify/ai-env/build-report.json       校验与处理报告
//
// 用法：node scripts/ai-art/env-build.mjs [--strict]
// 依赖：@napi-rs/canvas（解析自 CAH 仓库，可用 CAH_REPO_ROOT 覆盖）
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAH_ROOT = process.env.CAH_REPO_ROOT || '/Users/mizy/projects/claude-agent-hub';
const require = createRequire(path.join(CAH_ROOT, 'package.json'));
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const envCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/ai-art/env.json'), 'utf8'));
const kit = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/ai-art/env-kit.json'), 'utf8'));
const RAW = path.resolve(ROOT, envCfg.rawDir);
const OUT = path.resolve(ROOT, envCfg.outDir);
const SHOTS = path.resolve(ROOT, '.shots');
const VERIFY = path.resolve(ROOT, '.verify/ai-env');
const MANIFEST_PATH = path.resolve(ROOT, envCfg.manifest);
const REPORT_PATH = path.resolve(ROOT, envCfg.report);
const CONTACT_PATH = path.resolve(ROOT, envCfg.contactSheet);
const strict = process.argv.includes('--strict');
/** 高清倍率：1 逻辑像素 = HD 资产像素；运行时 ctx 以逻辑坐标绘制 */
const HD = 3;
const OUTLINE_COLOR = '#161433';
const TILE = 16 * HD;
for (const d of [OUT, path.join(OUT, 'buildings'), path.join(OUT, 'props'), SHOTS, VERIFY, path.dirname(MANIFEST_PATH)]) {
  fs.mkdirSync(d, { recursive: true });
}

// ---------------- misc utils ----------------
const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function hex(h) {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
function hexOf(c) {
  return `#${c.map((v) => clamp(Math.round(v)).toString(16).padStart(2, '0')).join('')}`;
}
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function rgbToHsv(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const mx = Math.max(rn, gn, bn), mn = Math.min(rn, gn, bn), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === rn) h = ((gn - bn) / d + 6) % 6;
    else if (mx === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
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
  if (v < 0.5 && s > 0.16 && r > g * 1.2 && b > g * 1.2 && Math.abs(r - b) <= 0.5 * Math.max(r, b)) return true;
  return false;
}

// ---------------- image IO ----------------
async function readImg(file) {
  const img = await loadImage(file);
  const c = createCanvas(img.width, img.height);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, img.width, img.height).data;
  return { w: img.width, h: img.height, data: new Uint8ClampedArray(d) };
}
function savePng(file, sp, scale = 1) {
  const full = createCanvas(sp.w, sp.h);
  const fctx = full.getContext('2d');
  const image = fctx.createImageData(sp.w, sp.h);
  image.data.set(sp.data);
  fctx.putImageData(image, 0, 0);
  if (scale === 1) {
    fs.writeFileSync(file, full.toBuffer('image/png'));
    return;
  }
  const c = createCanvas(sp.w * scale, sp.h * scale);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(full, 0, 0, sp.w, sp.h, 0, 0, sp.w * scale, sp.h * scale);
  fs.writeFileSync(file, c.toBuffer('image/png'));
}
function cropImg(img, x0, y0, cw, ch) {
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    const si = ((y0 + y) * img.w + x0) * 4;
    out.set(img.data.subarray(si, si + cw * 4), y * cw * 4);
  }
  return { w: cw, h: ch, data: out };
}
function sliceCells(img, cols, rows, insetFrac = 0) {
  const cw = img.w / cols, ch = img.h / rows;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ix = Math.round(cw * insetFrac), iy = Math.round(ch * insetFrac);
      const x0 = Math.ceil(c * cw + ix), y0 = Math.ceil(r * ch + iy);
      const x1 = Math.floor((c + 1) * cw - ix), y1 = Math.floor((r + 1) * ch - iy);
      cells.push(cropImg(img, x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)));
    }
  }
  return cells;
}
function bboxOf(img) {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.data[(y * img.w + x) * 4 + 3] < 128) continue;
      count++;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (!count) return { x0: 0, y0: 0, x1: -1, y1: -1, w: 0, h: 0, count: 0 };
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, count };
}
function trimAlpha(img) {
  const b = bboxOf(img);
  if (!b.count) return img;
  return cropImg(img, b.x0, b.y0, b.w, b.h);
}
/** 面积均值缩放；alpha 模式 threshold（覆盖不足则透明）/ opaque（忽略透明） */
function resizeArea(img, dw, dh, alphaMode = 'threshold', coverage = 0.34) {
  const out = new Uint8ClampedArray(dw * dh * 4);
  const sxScale = img.w / dw, syScale = img.h / dh;
  for (let ty = 0; ty < dh; ty++) {
    const sy0 = ty * syScale, sy1 = (ty + 1) * syScale;
    const iy0 = Math.floor(sy0), iy1 = Math.max(iy0 + 1, Math.ceil(sy1));
    for (let tx = 0; tx < dw; tx++) {
      const sx0 = tx * sxScale, sx1 = (tx + 1) * sxScale;
      const ix0 = Math.floor(sx0), ix1 = Math.max(ix0 + 1, Math.ceil(sx1));
      let sr = 0, sg = 0, sb = 0, sa = 0, n = 0, total = 0;
      for (let sy = iy0; sy < iy1 && sy < img.h; sy++) {
        for (let sx = ix0; sx < ix1 && sx < img.w; sx++) {
          const i = (sy * img.w + sx) * 4;
          total++;
          if (alphaMode === 'opaque') {
            sr += img.data[i]; sg += img.data[i + 1]; sb += img.data[i + 2]; n++;
          } else if (img.data[i + 3] >= 128) {
            sr += img.data[i]; sg += img.data[i + 1]; sb += img.data[i + 2]; sa += img.data[i + 3]; n++;
          }
        }
      }
      const di = (ty * dw + tx) * 4;
      if (alphaMode === 'opaque') {
        if (n > 0) {
          out[di] = Math.round(sr / n); out[di + 1] = Math.round(sg / n); out[di + 2] = Math.round(sb / n); out[di + 3] = 255;
        }
      } else if (n > 0 && n / Math.max(1, total) >= coverage) {
        out[di] = Math.round(sr / n); out[di + 1] = Math.round(sg / n); out[di + 2] = Math.round(sb / n);
        out[di + 3] = sa / n >= 128 ? 255 : 0;
      }
    }
  }
  return { w: dw, h: dh, data: out };
}
function nearestResize(img, dw, dh) {
  const out = new Uint8ClampedArray(dw * dh * 4);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(img.h - 1, Math.floor((y * img.h) / dh));
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(img.w - 1, Math.floor((x * img.w) / dw));
      const si = (sy * img.w + sx) * 4, di = (y * dw + x) * 4;
      out[di] = img.data[si]; out[di + 1] = img.data[si + 1]; out[di + 2] = img.data[si + 2]; out[di + 3] = img.data[si + 3];
    }
  }
  return { w: dw, h: dh, data: out };
}

// ---------------- chroma key ----------------
function keyCell(raw, mode, bgHue, opts = {}) {
  const w = raw.w, h = raw.h;
  const data = new Uint8ClampedArray(raw.data);
  const total = w * h;
  const stats = { removedBg: 0, removedComponents: 0, haloRemoved: 0, despilled: 0 };
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    if (data[i + 3] < 128 || bgLike(data[i], data[i + 1], data[i + 2], mode, bgHue)) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      stats.removedBg++;
    } else data[i + 3] = 255;
  }
  // 连通域去噪：保留主组件及较大组件（如分离的晶体碎片）
  const comp = new Int32Array(total);
  const stack = new Int32Array(total);
  const areas = [];
  for (let start = 0; start < total; start++) {
    if (data[start * 4 + 3] === 0 || comp[start] !== 0) continue;
    const id = areas.length + 1;
    let sp = 0, area = 0;
    stack[sp++] = start; comp[start] = id;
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
  const minArea = Math.max(opts.minArea ?? 24, Math.round(largest * (opts.keepRatio ?? 0.05)));
  for (let p = 0; p < total; p++) {
    if (data[p * 4 + 3] === 0) continue;
    if (areas[comp[p] - 1] < minArea) {
      data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = data[p * 4 + 3] = 0;
      stats.removedComponents++;
    }
  }
  // 边缘 2px 去溢色 / 清毛边
  const dist = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qh = 0, qt = 0;
  for (let p = 0; p < total; p++) {
    if (data[p * 4 + 3] === 0) continue;
    const x = p % w, y = (p / w) | 0;
    const touch = x === 0 || y === 0 || x === w - 1 || y === h - 1 ||
      !data[(p - 1) * 4 + 3] || !data[(p + 1) * 4 + 3] || !data[(p - w) * 4 + 3] || !data[(p + w) * 4 + 3];
    if (touch) { dist[p] = 1; queue[qt++] = p; }
  }
  while (qh < qt) {
    const p = queue[qh++];
    if (dist[p] >= 2) continue;
    const x = p % w, y = (p / w) | 0;
    const nb = [];
    if (x > 0) nb.push(p - 1);
    if (x < w - 1) nb.push(p + 1);
    if (y > 0) nb.push(p - w);
    if (y < h - 1) nb.push(p + w);
    for (const n of nb) {
      if (data[n * 4 + 3] && dist[n] === 0) { dist[n] = dist[p] + 1; queue[qt++] = n; }
    }
  }
  for (let p = 0; p < total; p++) {
    if (data[p * 4 + 3] === 0 || dist[p] === 0) continue;
    const i = p * 4;
    let r = data[i], g = data[i + 1], b = data[i + 2];
    if (dist[p] === 1) {
      const [hh, s, v] = rgbToHsv(r, g, b);
      const dh = hueDistance(hh, bgHue);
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
      const [hh, s] = rgbToHsv(nr, ng, nb);
      if (s > 0.22 && hueDistance(hh, bgHue) < 46) {
        const lum = (0.299 * nr + 0.587 * ng + 0.114 * nb) * 0.65;
        nr = Math.round(nr * 0.4 + lum); ng = Math.round(ng * 0.4 + lum); nb = Math.round(nb * 0.4 + lum);
      }
    } else {
      if (r > g && b > g) {
        const spill = Math.min(r - g, b - g);
        if (spill > 0) {
          const cut = Math.round(spill * 0.85);
          nr = Math.max(g, r - cut); nb = Math.max(g, b - cut);
        }
      }
      const [hh, s] = rgbToHsv(nr, ng, nb);
      if (s > 0.22 && hueDistance(hh, bgHue) < 48) {
        const lum = (0.299 * nr + 0.587 * ng + 0.114 * nb) * 0.65;
        nr = Math.round(nr * 0.4 + lum); ng = Math.round(ng * 0.4 + lum); nb = Math.round(nb * 0.4 + lum);
      }
    }
    if (nr !== r || ng !== g || nb !== b) {
      data[i] = nr; data[i + 1] = ng; data[i + 2] = nb; stats.despilled++;
    }
  }
  return { img: { w, h, data }, stats, bbox: bboxOf({ w, h, data }) };
}

// ---------------- palette quantization ----------------
const colorKey = (r, g, b) => (r << 16) | (g << 8) | b;
function buildFreq(imgs) {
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
function quantizePalette(freq, k) {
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
function mapToPalette(img, palette) {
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
function quantizeOne(img, maxColors) {
  const palette = quantizePalette(buildFreq([img]), maxColors);
  return { img: mapToPalette(img, palette), palette };
}

// ---------------- sprite helpers（逻辑坐标绘制，HD 像素缓冲） ----------------
/** w/h 为逻辑像素尺寸；实际像素缓冲为 (w*HD)×(h*HD) */
function createSprite(w, h) {
  return { lw: w, lh: h, w: w * HD, h: h * HD, data: new Uint8ClampedArray(w * HD * h * HD * 4) };
}
function putHdPx(sp, X, Y, c, a = 255) {
  if (X < 0 || Y < 0 || X >= sp.w || Y >= sp.h) return;
  const i = (Y * sp.w + X) * 4;
  if (a >= 255) {
    sp.data[i] = clamp(c[0]); sp.data[i + 1] = clamp(c[1]); sp.data[i + 2] = clamp(c[2]); sp.data[i + 3] = 255;
  } else if (sp.data[i + 3] === 0) {
    sp.data[i] = clamp(c[0]); sp.data[i + 1] = clamp(c[1]); sp.data[i + 2] = clamp(c[2]); sp.data[i + 3] = clamp(a);
  }
}
/** 逻辑坐标 1 像素 → HD×HD 像素块（线段/小色块仍是硬边像素风） */
function setPx(sp, x, y, c, a = 255) {
  const X0 = Math.round(x) * HD, Y0 = Math.round(y) * HD;
  for (let dy = 0; dy < HD; dy++) for (let dx = 0; dx < HD; dx++) putHdPx(sp, X0 + dx, Y0 + dy, c, a);
}
function rect(sp, x, y, w, h, c, a = 255) {
  for (let yy = Math.round(y); yy < Math.round(y + h); yy++) {
    for (let xx = Math.round(x); xx < Math.round(x + w); xx++) setPx(sp, xx, yy, c, a);
  }
}
function darkenRect(sp, x, y, w, h, factor) {
  const X0 = Math.max(0, Math.round(x * HD)), Y0 = Math.max(0, Math.round(y * HD));
  const X1 = Math.min(sp.w, Math.round((x + w) * HD)), Y1 = Math.min(sp.h, Math.round((y + h) * HD));
  for (let Y = Y0; Y < Y1; Y++) for (let X = X0; X < X1; X++) {
    const i = (Y * sp.w + X) * 4;
    if (!sp.data[i + 3]) continue;
    sp.data[i] = Math.round(sp.data[i] * factor);
    sp.data[i + 1] = Math.round(sp.data[i + 1] * factor);
    sp.data[i + 2] = Math.round(sp.data[i + 2] * factor);
  }
}
function pastePart(sp, part, x0, y0, opts = {}) {
  const { recolor = null, clip = null } = opts;
  const pw = part.w * HD, ph = part.h * HD;
  const baseX = Math.round(x0 * HD), baseY = Math.round(y0 * HD);
  for (let hy = 0; hy < ph; hy++) {
    const dy = baseY + hy;
    if (dy < 0 || dy >= sp.h) continue;
    const ly = y0 + Math.floor(hy / HD);
    for (let hx = 0; hx < pw; hx++) {
      const si = (hy * pw + hx) * 4;
      if (part.data[si + 3] < 128) continue;
      const dx = baseX + hx;
      if (dx < 0 || dx >= sp.w) continue;
      const lx = x0 + Math.floor(hx / HD);
      if (clip && !clip(lx, ly)) continue;
      let c = [part.data[si], part.data[si + 1], part.data[si + 2]];
      if (recolor) c = recolor(c);
      putHdPx(sp, dx, dy, c, 255);
    }
  }
}
/** 用 HD 纹理填充逻辑区域；clip/shade 接收逻辑坐标，色阶量化成 2–3 阶平涂 */
function paintTex(sp, tex, x0, y0, x1, y1, opts = {}) {
  const { clip = null, shade = null, offX = 0, offY = 0 } = opts;
  const mx = (v, m) => ((v % m) + m) % m;
  const tw = tex.w * HD, th = tex.h * HD;
  const X0 = Math.max(0, Math.round(x0 * HD)), Y0 = Math.max(0, Math.round(y0 * HD));
  const X1 = Math.min(sp.w, Math.round(x1 * HD)), Y1 = Math.min(sp.h, Math.round(y1 * HD));
  for (let Y = Y0; Y < Y1; Y++) {
    const ly = (Y + 0.5) / HD;
    for (let X = X0; X < X1; X++) {
      const lx = (X + 0.5) / HD;
      if (clip && !clip(lx, ly)) continue;
      let f = shade ? shade(lx, ly) : 1;
      if (f === null) continue;
      f = Math.round(f * 12) / 12;
      const tx = mx(X + Math.round(offX * HD), tw), ty = mx(Y + Math.round(offY * HD), th);
      const ti = (ty * tw + tx) * 4;
      putHdPx(sp, X, Y, [tex.data[ti] * f, tex.data[ti + 1] * f, tex.data[ti + 2] * f], 255);
    }
  }
}
function meanColor(tex) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < tex.data.length; i += 4) {
    if (tex.data[i + 3] < 128) continue;
    r += tex.data[i]; g += tex.data[i + 1]; b += tex.data[i + 2]; n++;
  }
  n = Math.max(1, n);
  return [r / n, g / n, b / n];
}
function shadeCol(c, f) {
  const boost = f > 1 ? (f - 1) * 42 : 0;
  return [clamp(c[0] * f + boost), clamp(c[1] * f + boost), clamp(c[2] * f + boost)];
}
function makeOutline(sp, colorHex = OUTLINE_COLOR, opts = {}) {
  const { skipKinds = [] } = opts;
  const c = hex(colorHex);
  const body = new Uint8Array(sp.w * sp.h);
  for (let p = 0; p < sp.w * sp.h; p++) body[p] = sp.data[p * 4 + 3] >= 128 ? 1 : 0;
  const out = new Uint8ClampedArray(sp.data);
  // HD 下 2px 靛蓝描边（≈ 2/3 逻辑像素），与 3× 角色精灵线宽统一
  const R = HD >= 3 ? 2 : 1;
  for (let y = 0; y < sp.h; y++) {
    for (let x = 0; x < sp.w; x++) {
      const p = y * sp.w + x;
      if (sp.data[p * 4 + 3] !== 0) continue;
      let nb = false;
      for (let dy = -R; dy <= R && !nb; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= sp.h) continue;
        for (let dx = -R; dx <= R; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > R + 1) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= sp.w) continue;
          if (body[yy * sp.w + xx]) { nb = true; break; }
        }
      }
      if (nb && !skipKinds.includes(p)) {
        out[p * 4] = c[0]; out[p * 4 + 1] = c[1]; out[p * 4 + 2] = c[2]; out[p * 4 + 3] = 255;
      }
    }
  }
  return { w: sp.w, h: sp.h, data: out };
}
function finalizeSprite(sp, maxColors, opts = {}) {
  let img = sp;
  if (opts.outline !== false) img = makeOutline(sp, opts.outlineColor || OUTLINE_COLOR);
  const { img: q, palette } = quantizeOne(img, maxColors);
  return { img: q, palette };
}

// ---------------- tiles / textures / title（3× HD） ----------------
function mirrorTileHD(img, out) {
  // 取中心 out/2 镜像成 out×out，保证上下左右平铺无缝（不使用对称图案的 void 格除外）
  const half = out / 2, quarter = out / 4;
  const data = new Uint8ClampedArray(out * out * 4);
  for (let y = 0; y < out; y++) {
    const sy = y < half ? quarter + y : quarter + (out - 1 - y);
    for (let x = 0; x < out; x++) {
      const sx = x < half ? quarter + x : quarter + (out - 1 - x);
      const si = (sy * img.w + sx) * 4, di = (y * out + x) * 4;
      data[di] = img.data[si]; data[di + 1] = img.data[si + 1]; data[di + 2] = img.data[si + 2]; data[di + 3] = 255;
    }
  }
  return { w: out, h: out, data };
}
async function buildTileset(report) {
  const tiles = new Array(24).fill(null);
  const tileSources = {};
  for (const [sheetId, mapping] of Object.entries(kit.tiles)) {
    const file = path.join(RAW, `tiles-${sheetId}.png`);
    if (!fs.existsSync(file)) throw new Error(`missing raw tile sheet ${rel(file)}`);
    const sheet = await readImg(file);
    const cells = sliceCells(sheet, 4, 2, 0.02);
    const tileSheet = { id: sheetId, source: rel(file), cells: [] };
    for (let i = 0; i < cells.length; i++) {
      const tileIdx = mapping[i];
      if (tileIdx === null || tileIdx === undefined) {
        tileSheet.cells.push({ cell: i, tile: null });
        continue;
      }
      let imgT = resizeArea(cells[i], TILE, TILE, 'opaque');
      if (!kit.noMirrorTiles.includes(tileIdx)) imgT = mirrorTileHD(imgT, TILE);
      else imgT = { w: TILE, h: TILE, data: imgT.data };
      tiles[tileIdx] = imgT;
      tileSources[tileIdx] = { sheet: sheetId, cell: i, mirrored: !kit.noMirrorTiles.includes(tileIdx) };
      tileSheet.cells.push({ cell: i, tile: tileIdx, name: kit.tileOrder[tileIdx] });
    }
    report.tiles.sheets.push(tileSheet);
  }
  const missing = tiles.map((t, i) => (t ? null : i)).filter((v) => v !== null);
  if (missing.length) throw new Error(`tileset missing indices: ${missing.join(',')}`);
  // createSprite(128,64) → 384×192 HD 像素缓冲
  const sheet = createSprite(128, 64);
  for (let i = 0; i < 24; i++) {
    const tx = (i % 8) * TILE, ty = Math.floor(i / 8) * TILE;
    const t = tiles[i];
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const si = (y * TILE + x) * 4, di = ((ty + y) * sheet.w + tx + x) * 4;
      sheet.data[di] = t.data[si]; sheet.data[di + 1] = t.data[si + 1];
      sheet.data[di + 2] = t.data[si + 2]; sheet.data[di + 3] = 255;
    }
  }
  const { img, palette } = quantizeOne(sheet, kit.tilePaletteMax);
  savePng(path.join(OUT, 'tileset.png'), img);
  report.tiles.size = [img.w, img.h];
  report.tiles.tileSize = TILE;
  report.tiles.palette = palette.map(hexOf);
  report.tiles.tileSources = tileSources;
  report.tiles.sha256 = sha256File(path.join(OUT, 'tileset.png'));
  return tiles;
}
async function buildTextures(report) {
  const file = path.join(RAW, 'textures.png');
  if (!fs.existsSync(file)) throw new Error('missing raw textures.png');
  const sheet = await readImg(file);
  const cells = sliceCells(sheet, 4, 2, 0.03);
  const textures = {};
  report.textures.list = [];
  for (let i = 0; i < kit.textures.order.length; i++) {
    const key = kit.textures.order[i];
    const size = kit.textures.size;
    const resized = resizeArea(cells[i], size * HD, size * HD, 'opaque');
    const { img, palette } = quantizeOne(resized, kit.textures.paletteMax);
    // w/h 保持逻辑尺寸（32），data 为 96×96 HD 像素
    textures[key] = { w: size, h: size, data: img.data };
    report.textures.list.push({ key, cell: i, palette: palette.length, mean: hexOf(meanColor(img)) });
  }
  return textures;
}
async function buildTitle(report) {
  const file = path.join(RAW, 'title-panorama.png');
  if (!fs.existsSync(file)) throw new Error('missing raw title-panorama.png');
  const raw = await readImg(file);
  const targetAspect = 480 / 270;
  let cw = raw.w, ch = raw.h, x0 = 0, y0 = 0;
  if (cw / ch > targetAspect) { cw = Math.round(ch * targetAspect); x0 = Math.round((raw.w - cw) / 2); }
  else { ch = Math.round(cw / targetAspect); y0 = Math.round((raw.h - ch) / 2); }
  const cropped = cropImg(raw, x0, y0, cw, ch);
  const resized = resizeArea(cropped, 480 * HD, 270 * HD, 'opaque');
  const { img, palette } = quantizeOne(resized, 160);
  savePng(path.join(OUT, 'title.png'), img);
  report.title = { source: rel(file), rawSize: [raw.w, raw.h], crop: [x0, y0, cw, ch], outSize: [img.w, img.h], scale: HD, palette: palette.length, sha256: sha256File(path.join(OUT, 'title.png')) };
  // 概念稿预览（原图只留在 .verify；.shots 放 1024px 最近邻预览）
  const cfile = path.join(RAW, 'concept-world.png');
  if (fs.existsSync(cfile)) {
    const concept = await readImg(cfile);
    const preview = nearestResize(concept, 1024, 1024);
    savePng(path.join(SHOTS, 'ai-env-concept.png'), preview);
    report.concept = { source: rel(cfile), rawSize: [concept.w, concept.h], preview: '.shots/ai-env-concept.png' };
  }
  return img;
}

// ---------------- parts ----------------
function dyeNeutral(part, targetHex, opts = {}) {
  const target = hex(targetHex);
  const srcHue = opts.srcHue ?? null;
  const out = { w: part.w, h: part.h, data: new Uint8ClampedArray(part.data) };
  for (let i = 0; i < out.data.length; i += 4) {
    if (out.data[i + 3] < 128) continue;
    const r = out.data[i], g = out.data[i + 1], b = out.data[i + 2];
    const [h, s, v] = rgbToHsv(r, g, b);
    let dye = false, k = 1;
    if (s < 0.3 && v > 0.5 && v < 0.95) { dye = true; k = clamp((v - 0.42) / 0.42, 0.55, 1.25); }
    else if (srcHue !== null && s > 0.3 && v > 0.28 && hueDistance(h, srcHue) < 38) {
      dye = true; k = clamp(v / 0.75, 0.55, 1.3);
    }
    if (dye) {
      out.data[i] = clamp(target[0] * k); out.data[i + 1] = clamp(target[1] * k); out.data[i + 2] = clamp(target[2] * k);
    }
  }
  return out;
}
async function buildParts(report) {
  const parts = {};
  const sheetPalettes = {};
  for (const [sheetId, specs] of Object.entries(kit.parts)) {
    const itemCfg = envCfg.items.find((it) => it.id === sheetId);
    const bgMode = itemCfg?.bg === 'green' ? 'green' : 'magenta';
    const bgHue = bgMode === 'green' ? 120 : 307;
    const file = path.join(RAW, `${sheetId}.png`);
    if (!fs.existsSync(file)) throw new Error(`missing raw parts sheet ${rel(file)}`);
    const sheet = await readImg(file);
    const cells = sliceCells(sheet, 4, 2, 0.006);
    const list = [];
    const rec = { id: sheetId, source: rel(file), bgMode, cells: [] };
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const keyed = keyCell(cells[i], bgMode, bgHue, { keepRatio: 0.06, minArea: 24 });
      const trimmed = trimAlpha(keyed.img, 0);
      const bbox = keyed.bbox;
      const ok = bbox.count > 0 && trimmed.w >= 4 && trimmed.h >= 4;
      let part = null;
      if (ok) {
        // 从 512 原格直接重采样到 spec×HD，保留细节
        const resized = resizeArea(trimmed, spec.w * HD, spec.h * HD, 'threshold', 0.28);
        part = { name: spec.name, w: spec.w, h: spec.h, data: resized.data, sourceCell: i, bbox };
      }
      rec.cells.push({
        cell: i, name: spec.name, target: [spec.w, spec.h], hdTarget: [spec.w * HD, spec.h * HD],
        bbox: { x: bbox.x0, y: bbox.y0, w: bbox.w, h: bbox.h, ratio: +(bbox.count / (cells[i].w * cells[i].h)).toFixed(4) },
        keyStats: keyed.stats, ok,
      });
      list.push(part);
    }
    // 同表共用调色板（≤ kit.partPaletteMax，HD 下保留更多层次）
    const palette = quantizePalette(buildFreq(list.filter(Boolean).map((p) => ({ w: p.w * HD, h: p.h * HD, data: p.data }))), kit.partPaletteMax);
    for (const p of list) {
      if (!p) continue;
      const mapped = mapToPalette({ w: p.w * HD, h: p.h * HD, data: p.data }, palette);
      parts[p.name] = { name: p.name, w: p.w, h: p.h, data: mapped.data, sourceCell: p.sourceCell, bbox: p.bbox };
    }
    sheetPalettes[sheetId] = palette.map(hexOf);
    rec.palette = sheetPalettes[sheetId];
    report.parts.push(rec);
  }
  const missing = [];
  for (const specs of Object.values(kit.parts)) for (const s of specs) if (!parts[s.name]) missing.push(s.name);
  report.partsMissing = missing;
  if (missing.length) {
    report.warnings.push(`parts missing keyed cells: ${missing.join(', ')}`);
    if (strict) throw new Error(`missing parts: ${missing.join(', ')}`);
  }
  return parts;
}

// ---------------- building composition ----------------
function composeHouseLike(name, r, parts, tex, variantIdx = 0) {
  const { w, h, padTop, padBottom } = r;
  const frontH = r.frontH ?? 24;
  const sp = createSprite(w, padTop + h + padBottom);
  const Y = (py) => padTop + py;
  const roofTex = tex[r.roof], wallTex = tex[r.wall], foundTex = tex[r.foundation] || tex.stonewall;
  const roofMean = meanColor(roofTex);
  const wallMean = meanColor(wallTex);
  // 地面阴影
  rect(sp, 5, Y(3), w - 6, h + padBottom - 4, [4, 6, 16], 68);

  // ---- 屋顶（梯形瓦片 + 屋脊/檐口/斜边）----
  const roofTop = 2, roofBot = h - frontH;
  const roofH = Math.max(6, roofBot - roofTop);
  const topInset = Math.round(w * 0.11);
  const halfAt = (y) => {
    const t = clamp((y - Y(roofTop)) / Math.max(1, roofH - 1), 0, 1);
    const inset = Math.round(topInset * (1 - t));
    return [inset + 2, w - inset - 2];
  };
  const offX = Math.round(hash2(variantIdx + 3, name.length) * 31);
  const offY = Math.round(hash2(variantIdx + 7, 5) * 31);
  paintTex(sp, roofTex, 0, Y(roofTop), w, Y(roofBot), {
    offX, offY,
    clip: (x, y) => {
      const [xl, xr] = halfAt(y);
      return x >= xl && x < xr && y >= Y(roofTop) && y < Y(roofBot);
    },
    shade: (x, y) => {
      const t = (y - Y(roofTop)) / Math.max(1, roofH - 1);
      const [xl, xr] = halfAt(y);
      const u = (x - xl) / Math.max(1, xr - xl);
      return 1.1 - 0.24 * t - 0.12 * u;
    },
  });
  // 斜边/屋脊/檐口
  for (let y = Y(roofTop); y < Y(roofBot); y++) {
    const [xl, xr] = halfAt(y);
    if (xl - 1 >= 0) setPx(sp, xl - 1, y, [11, 10, 20]);
    setPx(sp, xl, y, shadeCol(roofMean, 1.38));
    setPx(sp, xl + 1, y, shadeCol(roofMean, 1.18));
    setPx(sp, xr - 1, y, shadeCol(roofMean, 0.5));
    if (xr < w) setPx(sp, xr, y, [11, 10, 20]);
  }
  // 屋脊高光
  const [rtl, rtr] = halfAt(Y(roofTop));
  rect(sp, rtl - 1, Y(roofTop) - 1, rtr - rtl + 2, 1, [11, 10, 20]);
  rect(sp, rtl, Y(roofTop), rtr - rtl, 2, shadeCol(roofMean, 1.45));
  rect(sp, rtl + 1, Y(roofTop) + 2, rtr - rtl - 2, 1, shadeCol(roofMean, 1.15));
  // 檐口
  rect(sp, 2, Y(roofBot) - 4, w - 4, 1, shadeCol(roofMean, 0.82));
  rect(sp, 2, Y(roofBot) - 3, w - 4, 1, shadeCol(roofMean, 0.68));
  rect(sp, 2, Y(roofBot) - 2, w - 4, 1, shadeCol(roofMean, 0.55));
  rect(sp, 1, Y(roofBot) - 1, w - 2, 2, [11, 10, 20]);
  // 屋顶左上高光条
  rect(sp, topInset + 6, Y(roofTop) + 4, Math.round(w * 0.22), 2, shadeCol(roofMean, 1.55), 255);

  // ---- 正面墙 ----
  const wallTop = h - frontH;
  paintTex(sp, wallTex, 2, Y(wallTop), w - 2, Y(h), {
    offX: offX + 11, offY: offY + 5,
    clip: (x, y) => x >= 2 && x < w - 2 && y >= Y(wallTop) && y < Y(h),
    shade: (x, y) => 1.0 - 0.2 * ((y - Y(wallTop)) / Math.max(1, frontH - 1)),
  });
  // 檐下阴影
  rect(sp, 2, Y(wallTop), w - 4, 2, [8, 8, 20], 255);
  darkenRect(sp, 2, Y(wallTop) + 2, w - 4, 2, 0.72);
  // 墙侧描边
  for (let y = Y(wallTop); y < Y(h); y++) {
    setPx(sp, 1, y, [11, 10, 20]);
    setPx(sp, w - 2, y, [11, 10, 20]);
  }
  // 木骨架 / 石墙角
  const beamCol = [58, 42, 28], beamHi = [98, 70, 44];
  if (r.wall === 'plaster') {
    rect(sp, 3, Y(wallTop), 3, frontH - 2, beamCol);
    rect(sp, 3, Y(wallTop), 1, frontH - 2, beamHi);
    rect(sp, w - 6, Y(wallTop), 3, frontH - 2, beamCol);
    rect(sp, w - 6, Y(wallTop), 1, frontH - 2, beamHi);
    rect(sp, 2, Y(wallTop) + 2, w - 4, 2, beamCol);
    rect(sp, 2, Y(wallTop) + 2, w - 4, 1, beamHi);
  } else {
    // 石墙角块
    for (let k = 0; k < 4; k++) {
      const qy = Y(wallTop) + 4 + k * 6;
      const off = k % 2 === 0 ? 3 : 7;
      rect(sp, off, qy, 8, 3, shadeCol(wallMean, 1.3));
      rect(sp, w - off - 8, qy, 8, 3, shadeCol(wallMean, 0.72));
    }
    rect(sp, 2, Y(wallTop) + 2, w - 4, 2, shadeCol(wallMean, 1.35));
  }
  // 石基
  const foundTop = h - 5;
  paintTex(sp, foundTex, 2, Y(foundTop), w - 2, Y(h), {
    offX: offX + 3, offY: offY + 13,
    clip: (x, y) => x >= 2 && x < w - 2 && y >= Y(foundTop) && y < Y(h),
    shade: () => 0.82,
  });
  rect(sp, 2, Y(foundTop), w - 4, 1, shadeCol(meanColor(foundTex), 1.25));
  rect(sp, 2, Y(h) - 1, w - 4, 1, [11, 10, 20]);

  // ---- 门 ----
  const doorPart = parts[r.door];
  const doorW = doorPart.w, doorH = doorPart.h;
  const dx = Math.round(w / 2 - doorW / 2);
  const dy = Y(h - doorH - 1);
  rect(sp, dx - 3, dy - 3, doorW + 6, doorH + 6, [22, 16, 13]);
  rect(sp, dx - 2, dy - 2, doorW + 4, 2, r.decor === 'guild' ? [240, 199, 90] : shadeCol(roofMean, 0.9));
  if (doorPart) pastePart(sp, doorPart, dx, dy);
  rect(sp, dx - 4, Y(h) - 2, doorW + 8, 3, [138, 146, 174]);
  rect(sp, dx - 4, Y(h) - 2, doorW + 8, 1, [180, 188, 214]);

  // ---- 窗户 ----
  const winNames = r.windows || [];
  const sampleWin = parts.window_warm;
  const winW = sampleWin ? sampleWin.w : 15, winH = sampleWin ? sampleWin.h : 13;
  const windowXs = [];
  {
    const lS = 8, lE = dx - 9, rS = dx + doorW + 9, rE = w - 8;
    const canL = Math.max(0, Math.floor((lE - lS - winW) / (winW + 5)) + 1);
    const canR = Math.max(0, Math.floor((rE - rS - winW) / (winW + 5)) + 1);
    let n = winNames.length;
    let nl = Math.min(canL, Math.ceil(n / 2));
    let nr = Math.min(canR, n - nl);
    while (nl + nr < n && nl < canL) nl++;
    while (nl + nr < n && nr < canR) nr++;
    const place = (start, end, count, side) => {
      if (count <= 0 || end - start < winW) return;
      const span = end - start;
      for (let i = 0; i < count; i++) {
        const cx = start + Math.round((span - winW) * ((i + 0.5) / count));
        windowXs.push({ x: cx, side });
      }
    };
    // 注意：按从左到右的顺序分配窗型（左半先右半后）
    const tmp = [];
    const placeTmp = (start, end, count, side) => {
      if (count <= 0 || end - start < winW) return;
      const span = end - start;
      for (let i = 0; i < count; i++) {
        const cx = start + Math.round((span - winW) * ((i + 0.5) / count));
        tmp.push({ x: cx, side });
      }
    };
    placeTmp(lS, lE, nl, 'left');
    placeTmp(rS, rE, nr, 'right');
    windowXs.push(...tmp);
    void place;
  }
  const winY = Y(wallTop + (frontH >= 24 ? 3 : 1));
  const drawnWins = [];
  for (let i = 0; i < windowXs.length && i < winNames.length; i++) {
    const nameW = winNames[i];
    const part = parts[nameW] || parts.window_dark || parts.window_warm;
    if (!part) continue;
    const wx = Math.round(windowXs[i].x);
    rect(sp, wx - 2, winY - 2, winW + 4, winH + 4, [26, 20, 20]);
    rect(sp, wx - 2, winY - 2, winW + 4, 1, shadeCol(wallMean, 1.35));
    pastePart(sp, part, wx, winY);
    rect(sp, wx - 2, winY + winH + 1, winW + 4, 2, [58, 42, 28]);
    rect(sp, wx - 2, winY + winH + 1, winW + 4, 1, [122, 92, 58]);
    drawnWins.push({ x: wx, y: winY, name: nameW, w: winW, h: winH });
  }

  // ---- 烟囱 ----
  const chimney = parts.chimney;
  const chimneyLeft = variantIdx % 2 === 1;
  const chX = r.decor === 'house' ? (chimneyLeft ? 12 : w - 26) : w - 36;
  const chY = Y(2) - 6;
  if (chimney) {
    rect(sp, chX - 2, chY - 2, chimney.w + 4, chimney.h + 4, [11, 10, 20]);
    pastePart(sp, chimney, chX, chY);
    rect(sp, chX, chY - 2, chimney.w, 3, [122, 128, 156]);
    rect(sp, chX + 1, chY - 2, chimney.w - 2, 1, [176, 184, 216]);
  }
  // 烟
  const smoke = (sx, sy, big = false) => {
    rect(sp, sx, sy, big ? 6 : 4, 3, [200, 210, 230], 70);
    rect(sp, sx + 2, sy - 4, big ? 7 : 5, 4, [200, 210, 230], 46);
    rect(sp, sx + 5, sy - 8, 4, 3, [200, 210, 230], 36);
  };
  smoke(chX + 3, chY - 5, r.decor === 'smithy');
  if (r.decor === 'smithy') {
    rect(sp, chX + 2, chY - 3, 3, 2, [255, 154, 74]);
    rect(sp, chX + 7, chY - 2, 2, 2, [255, 210, 122]);
    for (let k = 0; k < 3; k++) rect(sp, chX + 6 + k * 3, chY - 12 - k * 2, 2, 2, [255, 176, 74], 160);
    // 炉火外溢
    rect(sp, 8, Y(h) - 10, 10, 6, [255, 140, 60], 70);
  }

  // ---- 屋顶/门面地标装饰 ----
  const roofMid = (frac) => Y(roofTop) + Math.round(roofH * frac) - Math.round(roofH * frac) % 1;
  if (r.decor === 'guild') {
    // 盾徽（蓝金）居中 + 两面蓝旗
    const sh = parts.shield;
    if (sh) {
      const sx = Math.round(w / 2 - sh.w / 2), sy = roofMid(0.3);
      rect(sp, sx - 2, sy - 2, sh.w + 4, sh.h + 4, [18, 16, 40]);
      rect(sp, sx - 2, sy - 2, sh.w + 4, 1, [240, 199, 90]);
      pastePart(sp, sh, sx, sy);
    }
    const bn = parts.banner;
    if (bn) {
      for (const bx of [14, w - 28]) {
        const by = Y(roofTop) + 12;
        rect(sp, bx - 2, by - 2, bn.w + 4, bn.h + 4, [16, 18, 40]);
        rect(sp, bx - 2, by - 2, bn.w + 4, 1, [240, 199, 90]);
        pastePart(sp, bn, bx, by);
      }
    }
    // 金色檐线
    rect(sp, 6, Y(roofBot) - 5, w - 12, 1, [240, 199, 90]);
  } else if (r.decor === 'smithy') {
    const sg = parts.sign_anvil;
    if (sg) {
      const sx = Math.round(w / 2 - sg.w / 2), sy = roofMid(0.3);
      rect(sp, sx - 2, sy - 2, sg.w + 4, sg.h + 4, [20, 14, 16]);
      rect(sp, sx - 2, sy - 2, sg.w + 4, 2, [86, 60, 40]);
      pastePart(sp, sg, sx, sy);
    }
  } else if (r.decor === 'tavern') {
    const sg = parts.sign_deer;
    if (sg) {
      const sx = Math.round(w / 2 - sg.w / 2), sy = roofMid(0.28);
      rect(sp, sx - 2, sy - 2, sg.w + 4, sg.h + 4, [26, 16, 12]);
      rect(sp, sx - 2, sy - 2, sg.w + 4, 2, [138, 90, 46]);
      pastePart(sp, sg, sx, sy);
    }
    const ln = parts.lantern;
    if (ln) {
      const tryLamp = (lx) => {
        if (lx < 3 || lx + ln.w > w - 3) return;
        const ly = dy - 3;
        rect(sp, lx - 3, ly - 2, ln.w + 6, ln.h + 4, [255, 196, 104], 52);
        pastePart(sp, ln, lx, ly);
      };
      tryLamp(dx + doorW + 5);
      tryLamp(dx - ln.w - 5);
    }
  } else if (r.decor === 'house') {
    const accent = hex(r.accent || '#8be88f');
    const firstWarm = drawnWins.find((w0) => w0.name === 'window_warm') || drawnWins[0];
    if (firstWarm) {
      rect(sp, firstWarm.x - 2, firstWarm.y + winH + 3, winW + 4, 3, [58, 42, 28]);
      for (let k = 0; k < 4; k++) rect(sp, firstWarm.x - 1 + k * 4, firstWarm.y + winH + 1, 2, 2, accent);
      rect(sp, firstWarm.x, firstWarm.y + winH + 3, winW, 1, accent);
    }
  }
  return { sp, padTop, padBottom };
}

function composeTower(parts, tex, r) {
  const w = 96, h = 128, padTop = r.padTop, padBottom = r.padBottom;
  const sp = createSprite(w, padTop + h + padBottom);
  const Y = (py) => padTop + py;
  const wallTex = tex.stonewall, roofTex = tex.roof_purple;
  const wallMean = meanColor(wallTex), roofMean = meanColor(roofTex);
  rect(sp, 6, Y(4), w - 8, h + padBottom - 6, [4, 6, 16], 70);

  // 基座
  paintTex(sp, wallTex, 2, Y(96), w - 2, Y(h), {
    offX: 5, offY: 3,
    clip: (x, y) => x >= 2 && x < w - 2 && y >= Y(96) && y < Y(h),
    shade: (x, y) => 1.06 - 0.26 * ((y - Y(96)) / 32) - 0.1 * (x / w),
  });
  rect(sp, 2, Y(96), w - 4, 2, shadeCol(wallMean, 1.35));
  rect(sp, 2, Y(h) - 2, w - 4, 2, [11, 10, 20]);
  rect(sp, 0, Y(96), 2, h - 96, [11, 10, 20]);
  rect(sp, w - 2, Y(96), 2, h - 96, [11, 10, 20]);
  // 基座拱门
  rect(sp, 38, Y(104), 20, 24, [22, 18, 42]);
  rect(sp, 37, Y(102), 22, 2, shadeCol(wallMean, 1.3));
  rect(sp, 39, Y(101), 18, 2, shadeCol(wallMean, 1.1));
  // 基座符文装饰
  rect(sp, 12, Y(108), 8, 2, [127, 231, 255]);
  rect(sp, 76, Y(108), 8, 2, [127, 231, 255]);
  rect(sp, 14, Y(114), 3, 3, [240, 199, 90]);
  rect(sp, 79, Y(114), 3, 3, [240, 199, 90]);

  // 塔身（略渐收）
  const shaftTop = -44, shaftBottom = 104;
  const halfAt = (y) => {
    const t = clamp((y - Y(shaftTop)) / (Y(shaftBottom) - Y(shaftTop)), 0, 1);
    return 30 + 6 * t;
  };
  paintTex(sp, wallTex, 0, Y(shaftTop), w, Y(shaftBottom), {
    offX: 9, offY: 1,
    clip: (x, y) => {
      if (y < Y(shaftTop) || y >= Y(shaftBottom)) return false;
      const half = halfAt(y);
      return x >= Math.round(48 - half) && x < Math.round(48 + half);
    },
    shade: (x, y) => {
      const half = halfAt(y);
      const xl = 48 - half, u = (x - xl) / (2 * half);
      const t = (y - Y(shaftTop)) / (Y(shaftBottom) - Y(shaftTop));
      return 1.12 - 0.2 * t - 0.2 * u;
    },
  });
  for (let y = Y(shaftTop); y < Y(shaftBottom); y++) {
    const half = halfAt(y);
    const xl = Math.round(48 - half), xr = Math.round(48 + half);
    setPx(sp, xl - 1, y, [11, 10, 20]);
    setPx(sp, xl, y, shadeCol(wallMean, 1.4));
    setPx(sp, xr - 1, y, shadeCol(wallMean, 0.55));
    setPx(sp, xr, y, [11, 10, 20]);
  }
  // 塔身腰线
  for (const py of [-20, 6, 34, 70, 92]) {
    const half = Math.round(halfAt(Y(py)));
    rect(sp, 48 - half, Y(py), half * 2, 2, shadeCol(wallMean, 0.68));
    rect(sp, 48 - half, Y(py) - 1, half * 2, 1, shadeCol(wallMean, 1.28));
  }

  // 塔身窗（暖光 / 冷窗 + 青色符文点）
  const wins = [
    { py: -16, part: parts.window_dark, rune: true },
    { py: 20, part: parts.window_warm, rune: false },
    { py: 58, part: parts.window_warm, rune: true },
  ];
  for (const wn of wins) {
    const part = wn.part || parts.window_warm;
    if (!part) continue;
    const wx = 48 - Math.round(part.w / 2), wy = Y(wn.py);
    rect(sp, wx - 4, wy - 4, part.w + 8, part.h + 7, [24, 20, 46]);
    rect(sp, wx - 3, wy - 5, part.w + 6, 2, shadeCol(wallMean, 1.45));
    rect(sp, wx - 4, wy - 3, 2, part.h + 4, shadeCol(wallMean, 1.15));
    pastePart(sp, part, wx, wy);
    if (wn.rune) {
      rect(sp, wx + Math.floor(part.w / 2) - 1, wy + part.h + 2, 3, 2, [127, 231, 255]);
      rect(sp, wx - 2, wy + 2, 2, 2, [224, 253, 255]);
    }
  }

  // 锥形尖顶（紫瓦）
  const roofTop = -100, roofBase = -44;
  const roofH = Y(roofBase) - Y(roofTop);
  const rhalf = (y) => {
    const t = clamp((y - Y(roofTop)) / Math.max(1, roofH), 0, 1);
    return 4 + 36 * t;
  };
  paintTex(sp, roofTex, 0, Y(roofTop), w, Y(roofBase) + 2, {
    offX: 6, offY: 4,
    clip: (x, y) => {
      if (y < Y(roofTop) || y >= Y(roofBase)) return false;
      const hf = rhalf(y);
      return x >= Math.round(48 - hf) && x < Math.round(48 + hf);
    },
    shade: (x, y) => {
      const hf = rhalf(y);
      const xl = 48 - hf, u = (x - xl) / Math.max(1, 2 * hf);
      const t = (y - Y(roofTop)) / Math.max(1, roofH);
      let f = 1.14 - 0.26 * t - 0.16 * u;
      if ((y - Y(roofTop)) % 9 === 0) f *= 0.72;
      if ((y - Y(roofTop)) % 9 === 1) f *= 1.06;
      return f;
    },
  });
  for (let y = Y(roofTop); y < Y(roofBase); y++) {
    const hf = rhalf(y);
    const xl = Math.round(48 - hf), xr = Math.round(48 + hf);
    setPx(sp, xl - 1, y, [11, 10, 20]);
    setPx(sp, xl, y, shadeCol(roofMean, 1.55));
    setPx(sp, xr - 1, y, shadeCol(roofMean, 0.52));
    setPx(sp, xr, y, [11, 10, 20]);
  }
  // 檐口
  rect(sp, 6, Y(roofBase) - 1, w - 12, 4, glossRoof(roofMean, 1.32));
  rect(sp, 6, Y(roofBase) + 2, w - 12, 3, shadeCol(roofMean, 0.62));
  rect(sp, 4, Y(roofBase) + 5, w - 8, 2, [11, 10, 20]);
  // 金/青檐口钉
  for (const dxn of [14, 30, 48, 66, 82]) rect(sp, dxn - 1, Y(roofBase) + 1, 3, 2, [240, 199, 90]);
  // 尖顶水晶
  const crystal = parts.crystal;
  if (crystal) {
    const cx = 48 - Math.round(crystal.w / 2), cy = Y(-104);
    rect(sp, cx - 2, cy + 2, crystal.w + 4, crystal.h - 2, [12, 10, 30]);
    pastePart(sp, crystal, cx, cy);
    rect(sp, 48 - 1, Y(-104) + 2, 2, 3, [232, 253, 255]);
  }
  // 门
  const door = parts.door_wood;
  if (door) {
    const dx = Math.round(48 - door.w / 2);
    rect(sp, dx - 3, Y(h - door.h - 3), door.w + 6, door.h + 7, [18, 14, 34]);
    rect(sp, dx - 3, Y(h - door.h - 3), door.w + 6, 2, [240, 199, 90]);
    pastePart(sp, door, dx, Y(h - door.h - 1));
    rect(sp, dx - 5, Y(h) - 2, door.w + 10, 3, [122, 130, 156]);
    rect(sp, dx - 5, Y(h) - 2, door.w + 10, 1, [176, 184, 216]);
    // 门上符文宝石
    rect(sp, 46, Y(h - door.h - 9), 4, 4, [127, 231, 255]);
    rect(sp, 47, Y(h - door.h - 9), 2, 2, [232, 253, 255]);
  }
  return { sp, padTop, padBottom };
}
function glossRoof(c, f) { return shadeCol(c, f); }

function composeDungeon(parts, tex, r) {
  const w = 112, h = 96, padTop = r.padTop, padBottom = r.padBottom;
  const sp = createSprite(w, padTop + h + padBottom);
  const Y = (py) => padTop + py;
  const wallTex = tex.stoneblocks, wallMean = meanColor(wallTex);
  rect(sp, 5, Y(6), w - 8, h + padBottom - 8, [4, 6, 16], 70);
  const cx = 56, cy = Y(52), rx = 49, ry = 44;
  paintTex(sp, wallTex, 4, Y(6), w - 4, Y(h), {
    offX: 17, offY: 9,
    clip: (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1,
    shade: (x, y) => {
      const d = Math.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2);
      const t = (y - Y(8)) / (h - 8);
      return 0.98 - 0.14 * d - 0.2 * t;
    },
  });
  // 岩棱/裂纹/高光
  for (let i = 0; i < 24; i++) {
    const ang = hash2(i * 3 + 1, 7) * Math.PI * 2;
    const rad = 0.35 + hash2(i, i * 5) * 0.6;
    const px = Math.round(cx + Math.cos(ang) * rx * rad);
    const py = Math.round(cy + Math.sin(ang) * ry * rad);
    const inside = ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 < 0.9;
    if (!inside) continue;
    if (i % 3 === 0) {
      rect(sp, px, py, 5, 2, shadeCol(wallMean, 1.42));
      rect(sp, px + 3, py + 2, 2, 3, shadeCol(wallMean, 1.25));
    } else if (i % 3 === 1) {
      rect(sp, px, py, 2, 6, shadeCol(wallMean, 0.45));
      rect(sp, px + 2, py + 4, 3, 2, shadeCol(wallMean, 0.5));
    } else {
      rect(sp, px, py, 2, 2, [63, 98, 80]);
      rect(sp, px + 2, py + 1, 3, 2, [52, 82, 68]);
    }
  }
  // 苔斑
  for (const [mx, my, mw] of [[16, Y(40), 14], [w - 32, Y(24), 16], [24, Y(72), 12], [w - 40, Y(64), 10]]) {
    rect(sp, mx, my, mw, 3, [63, 98, 80]);
    rect(sp, mx + 3, my - 2, mw - 8, 2, [74, 112, 90]);
  }
  // 石拱（AI 部件）
  const arch = parts.dungeon_arch;
  rect(sp, 24, Y(24), 64, 70, [16, 14, 28]);
  rect(sp, 24, Y(24), 64, 2, shadeCol(wallMean, 1.3));
  if (arch) {
    pastePart(sp, arch, 28, Y(27));
    // 门前踏脚石
    rect(sp, 34, Y(93), 44, 4, [86, 91, 116]);
    rect(sp, 34, Y(93), 44, 1, [138, 146, 174]);
    rect(sp, 36, Y(97), 40, 1, [11, 10, 20]);
  }
  return { sp, padTop, padBottom };
}

// ---------------- props composition ----------------
function composeStall(index, colorHex, parts) {
  const sp = createSprite(48, 36);
  const { ground, outline } = kit.propSpriteColors;
  void ground; void outline;
  rect(sp, 3, 30, 42, 5, [4, 6, 16], 62);
  // 立柱
  const [wr, wg, wb] = hex(kit.propSpriteColors.wood_dark);
  rect(sp, 3, 12, 3, 20, [wr, wg, wb]);
  rect(sp, 42, 12, 3, 20, [wr, wg, wb]);
  rect(sp, 3, 12, 1, 20, [wr + 34, wg + 26, wb + 16]);
  rect(sp, 42, 12, 1, 20, [wr + 34, wg + 26, wb + 16]);
  // 柜台（AI 部件）
  if (parts.stall_counter) pastePart(sp, parts.stall_counter, 1, 16);
  else rect(sp, 1, 16, 46, 16, hex(kit.propSpriteColors.wood));
  // 商品点缀
  const [gr, gg, gb] = hex('#f0c75a');
  rect(sp, 12, 14, 3, 3, [gr, gg, gb]);
  rect(sp, 20, 14, 3, 3, [214, 58, 76]);
  rect(sp, 30, 14, 3, 3, [111, 211, 138]);
  // 遮阳棚（AI 部件，中性条纹染成摊位色）
  if (parts.awning) {
    const dyed = dyeNeutral(parts.awning, colorHex, { srcHue: 0 });
    pastePart(sp, dyed, 0, 0);
    // 顶部深色压条
    rect(sp, 0, 0, 48, 1, [11, 10, 20]);
  } else {
    rect(sp, 0, 2, 48, 12, hex(colorHex));
  }
  return finalizeSprite(sp, kit.propPaletteMax, { outlineColor: OUTLINE_COLOR });
}
function composeFountain(parts) {
  const sp = createSprite(56, 64);
  rect(sp, 4, 57, 48, 6, [4, 6, 16], 68);
  const basin = parts.fountain_basin;
  if (basin) pastePart(sp, basin, 4, 34);
  // 水面高光
  rect(sp, 15, 44, 5, 1, [184, 236, 255]);
  rect(sp, 36, 48, 4, 1, [184, 236, 255]);
  rect(sp, 27, 52, 3, 1, [127, 231, 255]);
  // 基座
  const [sdr, sdg, sdb] = hex(kit.propSpriteColors.stone_dark);
  const [sr, sg, sb] = hex(kit.propSpriteColors.stone);
  const [slr, slg, slb] = hex(kit.propSpriteColors.stone_light);
  rect(sp, 20, 35, 16, 10, [sdr, sdg, sdb]);
  rect(sp, 22, 32, 12, 8, [sr, sg, sb]);
  rect(sp, 22, 32, 3, 8, [slr, slg, slb]);
  rect(sp, 18, 30, 20, 3, [slr, slg, slb]);
  rect(sp, 18, 33, 20, 1, [sdr, sdg, sdb]);
  // 水晶剑（AI 部件）
  if (parts.crystal_sword) pastePart(sp, parts.crystal_sword, 21, 2);
  else {
    rect(sp, 27, 4, 2, 28, hex('#7fe7ff'));
    rect(sp, 22, 28, 12, 3, hex('#f0c75a'));
  }
  rect(sp, 27, 37, 2, 4, [184, 236, 255]);
  return finalizeSprite(sp, kit.propPaletteMax, { outlineColor: OUTLINE_COLOR });
}
function composeBoard() {
  const sp = createSprite(28, 36);
  const P = Object.fromEntries(Object.entries(kit.propSpriteColors).map(([k, v]) => [k, hex(v)]));
  rect(sp, 2, 32, 24, 4, [4, 6, 16], 62);
  // 立柱
  rect(sp, 5, 20, 3, 15, P.board_dark);
  rect(sp, 20, 20, 3, 15, P.board_dark);
  rect(sp, 5, 20, 1, 15, P.wood_light);
  rect(sp, 20, 20, 1, 15, P.wood_light);
  // 板框 + 木板面
  rect(sp, 1, 1, 26, 23, P.board_dark);
  rect(sp, 2, 2, 24, 21, P.board_wood);
  for (let y = 6; y < 22; y += 5) rect(sp, 2, y, 24, 1, P.board_dark);
  rect(sp, 0, 0, 28, 2, P.board_dark);
  rect(sp, 1, 0, 26, 1, P.wood_light);
  // 纸张告示
  const paper = (x, y, w, h) => {
    rect(sp, x - 1, y - 1, w + 2, h + 2, P.board_dark);
    rect(sp, x, y, w, h, P.paper);
    for (let yy = y + 2; yy < y + h - 1; yy += 2) rect(sp, x + 1, yy, w - 2, 1, P.paper_line);
    rect(sp, x + 1, y, 2, 2, P.ink_red);
  };
  paper(4, 4, 8, 9);
  paper(15, 5, 8, 6);
  paper(8, 15, 11, 5);
  rect(sp, 23, 3, 2, 2, P.gold);
  return finalizeSprite(sp, kit.propPaletteMax, { outlineColor: OUTLINE_COLOR });
}
function composePortal(tex) {
  const sp = createSprite(64, 40);
  const wallTex = tex ? tex.stonewall : null;
  const stone = hex(kit.propSpriteColors.stone), stoneD = hex(kit.propSpriteColors.stone_dark), stoneL = hex(kit.propSpriteColors.stone_light);
  rect(sp, 8, 28, 48, 7, [4, 6, 16], 65);
  // 圆形石台
  for (let y = 10; y < 34; y++) {
    const dy = (y - 22) / 12;
    if (Math.abs(dy) >= 1) continue;
    const half = Math.round(Math.sqrt(1 - dy * dy) * 30);
    for (let x = 32 - half; x < 32 + half; x++) {
      let f = 1.05 - 0.28 * ((y - 10) / 24) - 0.1 * ((x - (32 - half)) / (half * 2));
      if (y >= 27) f *= 0.72;
      f = Math.round(f * 12) / 12;
      if (wallTex) {
        const tw = wallTex.w * HD, th = wallTex.h * HD;
        const mx = ((Math.round(x * HD) % tw) + tw) % tw;
        const my = (((Math.round(y * HD) + 4 * HD) % th) + th) % th;
        const ti = (my * tw + mx) * 4;
        setPx(sp, x, y, [wallTex.data[ti] * f, wallTex.data[ti + 1] * f, wallTex.data[ti + 2] * f]);
      } else setPx(sp, x, y, shadeCol(stone, f));
    }
  }
  // 台沿高光/暗边
  for (let x = 6; x < 58; x++) { setPx(sp, x, 20, shadeCol(stoneL, 1.1)); setPx(sp, x, 32, [11, 10, 20]); }
  // 中心符文盘
  rect(sp, 20, 22, 24, 8, shadeCol(stoneD, 1.05));
  rect(sp, 23, 21, 18, 1, shadeCol(stoneL, 1.05));
  // 符文环（青/品红/金像素）
  const cyan = [127, 231, 255], pale = [232, 253, 255], mag = [255, 122, 217], gold = [240, 199, 90];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = Math.round(32 + Math.cos(a) * 12), y = Math.round(24 + Math.sin(a) * 5);
    rect(sp, x - 1, y - 1, 2, 2, i % 4 === 0 ? mag : i % 2 === 0 ? cyan : pale);
  }
  rect(sp, 30, 22, 5, 3, cyan);
  rect(sp, 31, 23, 2, 1, pale);
  rect(sp, 14, 24, 3, 2, gold);
  rect(sp, 47, 26, 3, 2, gold);
  rect(sp, 15, 18, 2, 2, mag);
  rect(sp, 46, 17, 2, 2, cyan);
  return finalizeSprite(sp, kit.propPaletteMax, { outlineColor: OUTLINE_COLOR });
}
function makeDirectProp(part, addShadow = true) {
  if (!part) return null;
  const sp = createSprite(part.w, part.h);
  if (addShadow) {
    // 底部轻阴影
    const sw = Math.round(part.w * 0.56), sx = Math.round((part.w - sw) / 2);
    rect(sp, sx, part.h - 3, sw, 2, [4, 6, 16], 62);
    rect(sp, sx + 3, part.h - 1, sw - 6, 1, [4, 6, 16], 46);
  }
  pastePart(sp, part, 0, 0);
  return finalizeSprite(sp, kit.propPaletteMax, { outlineColor: OUTLINE_COLOR });
}

// ---------------- contact sheet ----------------
function wrapText(ctx, text, x, y, maxW, lineH, font) {
  ctx.font = font;
  const chars = String(text).split('');
  let line = '', yy = y;
  for (const ch of chars) {
    if (ctx.measureText(line + ch).width > maxW && line) { ctx.fillText(line, x, yy); yy += lineH; line = ch; }
    else line += ch;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lineH;
}
async function buildContactSheet(tilesetImg, titleImg, buildingSprites, propSprites, parts) {
  const Wc = 1640;
  const c = createCanvas(Wc, 4200);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#10111f';
  ctx.fillRect(0, 0, Wc, c.height);
  const font = (px, weight = 600) => `${weight} ${px}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
  const drawImg = (img, x, y, scale) => {
    const full = createCanvas(img.w, img.h);
    const fx = full.getContext('2d');
    const id = fx.createImageData(img.w, img.h);
    id.data.set(img.data);
    fx.putImageData(id, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(full, 0, 0, img.w, img.h, x, y, Math.round(img.w * scale), Math.round(img.h * scale));
  };
  let y = 0;
  // header
  ctx.fillStyle = '#171a31';
  ctx.fillRect(0, 0, Wc, 58);
  ctx.fillStyle = '#f0c75a';
  ctx.font = font(24, 800);
  ctx.fillText('《像素尽头》AI 环境美术验收联系表', 24, 24);
  ctx.fillStyle = '#a9b0cc';
  ctx.font = font(12, 500);
  ctx.fillText('豆包 Seedream 5.0 Flash · 2026-12-21 · 地形瓦块拼装 + 建筑/道具部件拼装 + 标题全景（原始大图只留 .verify，不入库）', 24, 46);
  y = 76;

  // ---- tileset ----
  const section = (label) => {
    ctx.fillStyle = '#f0c75a';
    ctx.font = font(17, 800);
    ctx.fillText(label, 24, y + 16);
    y += 28;
  };
  section(`1. 地形 tileset（8×4 = 24 格，${TILE}×${TILE}/格 = 16×16 逻辑 ×${HD}）1.5× 预览 + 代表性图块 8×8 平铺检查`);
  drawImg(tilesetImg, 24, y, 1.5);
  ctx.fillStyle = '#c8cde6'; ctx.font = font(11, 600);
  ctx.fillText(`tileset.png ${tilesetImg.w}×${tilesetImg.h}（3× HD 原尺寸）`, 24, y + 300);
  const tileLabels = [
    [0, '草地 0'], [3, '森林腐叶 3'], [4, '土路 4'], [6, '石板 6'], [16, '遗迹石板 16'], [10, '浅水 10'], [12, '木桥 12'], [18, '未加载 A 18'],
  ];
  const gridX = 720;
  const tc = createCanvas(tilesetImg.w, tilesetImg.h);
  {
    const tcx = tc.getContext('2d');
    const id2 = tcx.createImageData(tilesetImg.w, tilesetImg.h);
    id2.data.set(tilesetImg.data);
    tcx.putImageData(id2, 0, 0);
  }
  for (let k = 0; k < tileLabels.length; k++) {
    const [idx, label] = tileLabels[k];
    const col = k % 4, row = Math.floor(k / 4);
    const gx = gridX + col * 226, gy = y + row * 252;
    ctx.fillStyle = '#0b0c17'; ctx.fillRect(gx - 2, gy - 2, 224, 224);
    // 8×8 tiling：48px 源瓦片 → 28px 显示（检查接缝；仍为硬像素）
    const tx = (idx % 8) * TILE, ty = Math.floor(idx / 8) * TILE;
    ctx.imageSmoothingEnabled = false;
    for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
      ctx.drawImage(tc, tx, ty, TILE, TILE, gx + px * 28, gy + py * 28, 28, 28);
    }
    ctx.fillStyle = '#e7e3f5'; ctx.font = font(11, 600);
    ctx.fillText(`${label} · ${kit.noMirrorTiles.includes(idx) ? '原样' : '镜像无缝'}`, gx, gy + 240);
  }
  y += 2 * 252 + 8;

  // ---- title + concept ----
  section(`2. 标题全景（${titleImg.w}×${titleImg.h} = 480×270 ×${HD}，0.5× 预览）+ 世界全图概念稿（蓝图）+ 连拍 8×8 平铺小样`);
  drawImg(titleImg, 24, y, 0.5);
  ctx.fillStyle = '#c8cde6'; ctx.font = font(11, 600);
  ctx.fillText(`title.png ${titleImg.w}×${titleImg.h} → 720×405 预览（HD 3×）`, 24, y + 426);
  // concept
  const conceptPath = path.join(SHOTS, 'ai-env-concept.png');
  if (fs.existsSync(conceptPath)) {
    const concept = await readImg(conceptPath);
    drawImg(concept, 770, y, 360 / 1024);
    ctx.fillText('concept-world.png（美术蓝图，非游戏地面）', 770, y + 366);
  }
  // 组合 8×8 平铺场景小样（草地/土路/石板/水混合排列，检查接缝）
  {
    const px = 1150, py = y, cell = 2;
    const map = [
      [0,0,0,4,6,6,10,10],
      [0,1,4,4,6,6,10,11],
      [0,2,4,13,6,6,10,11],
      [3,3,4,13,16,16,6,10],
      [3,3,4,14,16,22,6,10],
      [3,20,4,15,16,16,12,10],
      [0,0,4,4,6,6,12,10],
      [18,19,23,0,0,3,3,10],
    ];
    const tcm = createCanvas(tilesetImg.w, tilesetImg.h);
    const tcx = tcm.getContext('2d');
    const id2 = tcx.createImageData(tilesetImg.w, tilesetImg.h);
    id2.data.set(tilesetImg.data);
    tcx.putImageData(id2, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const scale = 3;
    for (let r = 0; r < 8; r++) for (let cc = 0; cc < 8; cc++) {
      const idx = map[r][cc];
      const tx = (idx % 8) * TILE, ty = Math.floor(idx / 8) * TILE;
      ctx.drawImage(tcm, tx, ty, TILE, TILE, px + cc * 16 * scale, py + r * 16 * scale, 16 * scale, 16 * scale);
    }
    ctx.fillStyle = '#e7e3f5'; ctx.font = font(11, 600);
    ctx.fillText('8×8 混合平铺小样（3×）· 检查接缝/色调', px, py + 8 * 16 * scale + 18);
  }
  y += 470;

  // ---- shelf packer for sprites ----
  const packSection = (label, entries, scale, startY) => {
    const pad = 18, labelH = 26, maxW = Wc - 48;
    let cx = 24, cy = startY;
    let rowH = 0;
    ctx.fillStyle = '#f0c75a'; ctx.font = font(17, 800);
    ctx.fillText(label, 24, cy + 16);
    cy += 30;
    for (const e of entries) {
      if (!e.img) continue;
      const dw = e.img.w * scale, dh = e.img.h * scale;
      if (cx + dw > 24 + maxW) { cx = 24; cy += rowH + labelH + pad; rowH = 0; }
      // backdrop checker-ish
      ctx.fillStyle = '#171a2b';
      ctx.fillRect(cx - 6, cy - 6, dw + 12, dh + 12);
      ctx.fillStyle = '#22263f';
      for (let yy = cy - 6; yy < cy + dh + 6; yy += 12) for (let xx = cx - 6; xx < cx + dw + 6; xx += 12) {
        if (((xx + yy) / 12) % 2 === 0) ctx.fillRect(Math.max(cx - 6, xx), yy, Math.min(12, cx + dw + 6 - Math.max(cx - 6, xx)), Math.min(12, cy + dh + 6 - yy));
      }
      drawImg(e.img, cx, cy, scale);
      ctx.fillStyle = '#e7e3f5'; ctx.font = font(11, 600);
      ctx.fillText(`${e.label}${e.sub ? ` · ${e.sub}` : ''}`, cx, cy + dh + 16);
      cx += dw + pad + 12;
      rowH = Math.max(rowH, dh);
    }
    return cy + rowH + labelH + pad + 8;
  };

  const buildingEntries = [];
  for (const [key, rec] of Object.entries(buildingSprites)) {
    if (key === 'houses') {
      rec.forEach((h0, i) => buildingEntries.push({ label: `house_${i}`, sub: `${h0.img.w}×${h0.img.h}`, img: h0.img }));
    } else {
      buildingEntries.push({ label: key, sub: `${rec.img.w}×${rec.img.h}`, img: rec.img });
    }
  }
  y = packSection(`3. 建筑部件拼装成品（1× 原生 HD；屋顶/墙 HD 纹理 + AI 门窗/招牌/盾徽/旗帜/烟囱）`, buildingEntries, 1, y);

  const propEntries = [];
  for (const [key, rec] of Object.entries(propSprites)) {
    if (Array.isArray(rec)) rec.forEach((r, i) => propEntries.push({ label: `${key}${r.length > 1 || key === 'tree' || key === 'pillar' || key === 'stall' ? `_${i}` : ''}`, sub: `${r.img.w}×${r.img.h}`, img: r.img }));
    else propEntries.push({ label: key, sub: `${rec.img.w}×${rec.img.h}`, img: rec.img });
  }
  y = packSection('4. 场景道具拼装成品（1× 原生 HD；树/断柱/栅栏/木桶/铁砧/招牌/水井/石碑/喷泉/告示板/摊位/魔法灯/传送门）', propEntries, 1, y);

  // 部件表：img.w/h 为逻辑尺寸，data 为 HD 像素缓冲；统一转成 HD 元数据后原生 1× 展示
  const partEntries2 = Object.entries(parts).map(([name, img]) => ({ label: name, sub: `${img.w * HD}×${img.h * HD}`, img: { w: img.w * HD, h: img.h * HD, data: img.data } }));
  y = packSection(`5. AI 原始部件切图（1× 原生 HD；chroma key 后裁 bbox → 面积缩放到 逻辑×${HD} → 共用调色板量化）`, partEntries2, 1, y);

  // crop final height
  const finalH = Math.min(c.height, y + 20);
  const cropped = createCanvas(Wc, finalH);
  const cctx = cropped.getContext('2d');
  cctx.drawImage(c, 0, 0);
  fs.writeFileSync(CONTACT_PATH, cropped.toBuffer('image/png'));
  return { width: Wc, height: finalH };
}

// ======================= MAIN =======================
async function main() {
  const report = {
    schema: 'pixel-isekai.ai-env-build-report.v1',
    generatedAt: new Date().toISOString(),
    rawDir: envCfg.rawDir,
    outDir: envCfg.outDir,
    tiles: { sheets: [], palette: [], tileSources: {}, missing: [] },
    textures: { list: [] },
    title: null,
    parts: [],
    partsMissing: [],
    buildings: {},
    props: {},
    warnings: [],
  };

  // 1) tiles / textures / title
  const tiles = await buildTileset(report);
  const textures = await buildTextures(report);
  const titleImg = await buildTitle(report);

  // 2) parts
  const parts = await buildParts(report);

  // 3) buildings
  const buildingSprites = {};
  const runtimeBuildings = {};
  for (const name of ['guild', 'smithy', 'tavern']) {
    const r = kit.buildings[name];
    const { sp, padTop, padBottom } = composeHouseLike(name, r, parts, textures, name.length);
    const { img, palette } = finalizeSprite(sp, kit.spritePaletteMax, { outlineColor: OUTLINE_COLOR });
    const file = `buildings/${name}.png`;
    savePng(path.join(OUT, file), img);
    buildingSprites[name] = { img, padTop, padBottom, file, palette: palette.length };
    runtimeBuildings[name] = { file, ox: 0, oy: -padTop };
    report.buildings[name] = { file, size: [img.w, img.h], offset: [0, -padTop], palette: palette.length, sourceParts: [r.roof, r.wall, r.door, 'chimney', ...r.windows, r.decor === 'guild' ? 'shield+banner' : r.decor === 'smithy' ? 'sign_anvil' : r.decor === 'tavern' ? 'sign_deer+lantern' : 'accent'] };
  }
  {
    const r = kit.buildings.tower;
    const { sp, padTop, padBottom } = composeTower(parts, textures, r);
    const { img, palette } = finalizeSprite(sp, kit.spritePaletteMax, { outlineColor: OUTLINE_COLOR });
    const file = 'buildings/tower.png';
    savePng(path.join(OUT, file), img);
    buildingSprites.tower = { img, padTop, padBottom, file, palette: palette.length };
    runtimeBuildings.tower = { file, ox: 0, oy: -padTop };
    report.buildings.tower = { file, size: [img.w, img.h], offset: [0, -padTop], palette: palette.length, sourceParts: ['stonewall', 'roof_purple', 'window_warm', 'window_dark', 'door_wood', 'crystal'] };
  }
  {
    const r = kit.buildings.dungeon;
    const { sp, padTop, padBottom } = composeDungeon(parts, textures, r);
    const { img, palette } = finalizeSprite(sp, kit.spritePaletteMax, { outlineColor: OUTLINE_COLOR });
    const file = 'buildings/dungeon.png';
    savePng(path.join(OUT, file), img);
    buildingSprites.dungeon = { img, padTop, padBottom, file, palette: palette.length };
    runtimeBuildings.dungeon = { file, ox: 0, oy: -padTop };
    report.buildings.dungeon = { file, size: [img.w, img.h], offset: [0, -padTop], palette: palette.length, sourceParts: ['stoneblocks', 'dungeon_arch'] };
  }
  buildingSprites.houses = [];
  const runtimeHouses = [];
  kit.buildings.houses.forEach((r, i) => {
    const { sp, padTop, padBottom } = composeHouseLike(`house_${i}`, r, parts, textures, i);
    const { img, palette } = finalizeSprite(sp, kit.spritePaletteMax, { outlineColor: OUTLINE_COLOR });
    const file = `buildings/house_${i}.png`;
    savePng(path.join(OUT, file), img);
    buildingSprites.houses.push({ img, padTop, padBottom, file, palette: palette.length });
    runtimeHouses.push({ file, ox: 0, oy: -padTop });
    report.buildings[`house_${i}`] = { file, size: [img.w, img.h], offset: [0, -padTop], palette: palette.length, roof: r.roof, wall: r.wall };
  });

  // 4) props
  const propSprites = {};
  const runtimeProps = {};
  const saveProp = (key, sprite, file, ox, oy, reportInfo = {}) => {
    savePng(path.join(OUT, file), sprite.img);
    propSprites[key] = sprite;
    runtimeProps[key] = { file, ox, oy, ...reportInfo };
    report.props[key] = { file, size: [sprite.img.w, sprite.img.h], offset: [ox, oy], ...reportInfo };
  };
  // direct props (arrays)
  for (const [kind, list] of Object.entries(kit.propDirect)) {
    const entries = [];
    list.forEach((d, i) => {
      const part = parts[d.part];
      if (!part) return;
      const addShadow = d.part !== 'fence';
      const built = makeDirectProp(part, addShadow);
      if (!built) return;
      const file = `props/${kind}${list.length > 1 ? `_${i}` : ''}.png`;
      savePng(path.join(OUT, file), built.img);
      entries.push({ img: built.img, file, ox: d.ox, oy: d.oy });
    });
    if (entries.length) {
      propSprites[kind] = entries;
      runtimeProps[kind] = entries.map((e) => ({ file: e.file, ox: e.ox, oy: e.oy }));
      report.props[kind] = entries.map((e) => ({ file: e.file, size: [e.img.w, e.img.h], offset: [e.ox, e.oy] }));
    }
  }
  // stalls
  {
    const arr = [];
    kit.stallColors.forEach((color, i) => {
      const { img, palette } = composeStall(i, color, parts);
      const file = `props/stall_${i}.png`;
      savePng(path.join(OUT, file), img);
      arr.push({ img, file, ox: 0, oy: -3 });
      report.props[`stall_${i}`] = { file, size: [img.w, img.h], offset: [0, -3], color, palette: palette.length };
    });
    propSprites.stalls = arr;
    runtimeProps.stalls = arr.map((e) => ({ file: e.file, ox: e.ox, oy: e.oy }));
  }
  // fountain
  {
    const { img, palette } = composeFountain(parts);
    const file = 'props/fountain.png';
    savePng(path.join(OUT, file), img);
    propSprites.fountain = { img, file, ox: -28, oy: -56 };
    runtimeProps.fountain = [{ file, ox: -28, oy: -56 }];
    report.props.fountain = { file, size: [img.w, img.h], offset: [-28, -56], palette: palette.length };
  }
  // board
  {
    const { img, palette } = composeBoard();
    const file = 'props/board.png';
    savePng(path.join(OUT, file), img);
    propSprites.board = { img, file, ox: -14, oy: -33 };
    runtimeProps.board = [{ file, ox: -14, oy: -33 }];
    report.props.board = { file, size: [img.w, img.h], offset: [-14, -33], palette: palette.length };
  }
  // portal
  {
    const { img, palette } = composePortal(textures);
    const file = 'props/portal.png';
    savePng(path.join(OUT, file), img);
    propSprites.portal = { img, file, ox: -32, oy: -22 };
    runtimeProps.portal = [{ file, ox: -32, oy: -22 }];
    report.props.portal = { file, size: [img.w, img.h], offset: [-32, -22], palette: palette.length };
  }
  // lamp / bush / handcart / lantern (used or available)
  if (parts.lamp) {
    const built = makeDirectProp(parts.lamp, true);
    propSprites.lamp = { img: built.img, file: 'props/lamp.png', ox: -8, oy: -17 };
    savePng(path.join(OUT, 'props/lamp.png'), built.img);
    report.props.lamp = { file: 'props/lamp.png', size: [built.img.w, built.img.h], offset: [-8, -17] };
  }
  if (parts.bush) {
    const built = makeDirectProp(parts.bush, true);
    propSprites.bush = { img: built.img, file: 'props/bush.png', ox: -11, oy: -15 };
    savePng(path.join(OUT, 'props/bush.png'), built.img);
  }
  if (parts.handcart) {
    const built = makeDirectProp(parts.handcart, true);
    propSprites.handcart = { img: built.img, file: 'props/handcart.png', ox: -13, oy: -17 };
    savePng(path.join(OUT, 'props/handcart.png'), built.img);
  }
  if (parts.boulder) {
    const built = makeDirectProp(parts.boulder, true);
    propSprites.boulder = { img: built.img, file: 'props/boulder.png', ox: -12, oy: -15 };
    savePng(path.join(OUT, 'props/boulder.png'), built.img);
  }

  // 5) runtime env.json
  const runtime = {
    schema: 'pixel-isekai.ai-env-runtime.v2-hd',
    generatedAt: report.generatedAt,
    hdScale: HD,
    logicalTileSize: 16,
    title: 'title.png',
    tileset: 'tileset.png',
    buildings: runtimeBuildings,
    houses: runtimeHouses,
    stalls: runtimeProps.stalls,
    props: {
      tree: runtimeProps.tree,
      pillar: runtimeProps.pillar,
      fence: runtimeProps.fence,
      barrel: runtimeProps.barrel,
      crate: runtimeProps.crate,
      anvil: runtimeProps.anvil,
      sign: runtimeProps.sign,
      well: runtimeProps.well,
      grave: runtimeProps.grave,
      fountain: runtimeProps.fountain,
      board: runtimeProps.board,
      portal: runtimeProps.portal,
    },
    lamp: propSprites.lamp ? { file: propSprites.lamp.file, ox: -8, oy: -17 } : null,
    portal: { file: 'props/portal.png', ox: -32, oy: -22 },
  };
  fs.writeFileSync(path.join(OUT, 'env.json'), JSON.stringify(runtime, null, 2) + '\n');
  report.runtimeManifest = rel(path.join(OUT, 'env.json'));
  report.runtimeManifestSha256 = sha256File(path.join(OUT, 'env.json'));

  // 6) scripts/ai-art/env-manifest.json（prompt/来源/sha256/产物）
  let genLog = { runs: [] };
  try { genLog = JSON.parse(fs.readFileSync(path.join(ROOT, '.verify/ai-env/generation-log.json'), 'utf8')); } catch { /* ignore */ }
  const sources = envCfg.items.map((it) => {
    const src = path.resolve(ROOT, it.source);
    const run = genLog.runs.find((r) => r.key === it.id) || null;
    return {
      id: it.id, kind: it.kind, source: it.source, exists: fs.existsSync(src),
      sha256: fs.existsSync(src) ? sha256File(src) : null,
      bytes: fs.existsSync(src) ? fs.statSync(src).size : null,
      provider: run?.provider ?? 'doubao',
      fallbackFromDoubao: run?.fallbackFromDoubao ?? false,
      generatedAt: run?.generatedAt ?? null,
      prompt: it.prompt,
    };
  });
  const manifest = {
    schema: 'pixel-isekai.ai-env-manifest.v2-hd',
    hd: { scale: HD, tileSize: TILE, sampling: 'raw 2048→area average→50% mirror for seamless tiles→≤64 color quantization; buildings/props HD textures & parts composited on 3× pixel buffer' },
    model: envCfg.model,
    fallbackModel: envCfg.fallbackModel,
    generatedDate: envCfg.generatedDate,
    rawDir: envCfg.rawDir,
    outDir: envCfg.outDir,
    runtimeManifest: rel(path.join(OUT, 'env.json')),
    tileset: { file: rel(path.join(OUT, 'tileset.png')), size: [128 * HD, 64 * HD], tileSize: TILE, sha256: report.tiles.sha256, palette: report.tiles.palette, tileSources: report.tiles.tileSources },
    title: { ...report.title, file: rel(path.join(OUT, 'title.png')) },
    buildings: report.buildings,
    props: report.props,
    sources,
    buildScript: 'scripts/ai-art/env-build.mjs',
    kit: 'scripts/ai-art/env-kit.json',
    generateScript: 'scripts/ai-art/env-generate.mjs',
    config: 'scripts/ai-art/env.json',
    warnings: report.warnings,
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
  report.manifest = rel(MANIFEST_PATH);
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');

  // 7) contact sheet
  const tsMeta = fs.existsSync(path.join(OUT, 'tileset.png')) ? await readImg(path.join(OUT, 'tileset.png')) : { w: 128 * HD, h: 64 * HD, data: new Uint8ClampedArray(128 * HD * 64 * HD * 4) };
  const titleMeta = await readImg(path.join(OUT, 'title.png'));
  const contact = await buildContactSheet(
    { w: tsMeta.w, h: tsMeta.h, data: tsMeta.data },
    { w: titleMeta.w, h: titleMeta.h, data: titleMeta.data },
    buildingSprites, propSprites, parts
  );
  report.contactSheet = { file: rel(CONTACT_PATH), size: [contact.width, contact.height] };
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');

  console.log(`built env art → ${rel(OUT)} (HD ${HD}×: tileset ${128*HD}x${64*HD}, title ${480*HD}x${270*HD}, ${Object.keys(buildingSprites).length + kit.buildings.houses.length} building groups, ${Object.keys(propSprites).length} prop groups)`);
  if (report.warnings.length) console.warn('warnings:', report.warnings);
  console.log(`contact: ${rel(CONTACT_PATH)} ${contact.width}x${contact.height}`);
}
main().catch((err) => { console.error(err); process.exit(1); });
