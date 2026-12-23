#!/usr/bin/env node
// 《像素尽头》AI 角色美术后处理脚本（可复跑）。
//
// 输入：scripts/ai-art/characters.json 指定的原始豆包 4×4 行走 sheet / 4×2 表情 sheet
//       （默认位于 .verify/ai-art/raw/，大文件不入库）。
// 输出（高清 3×）：
//   public/assets/ai/sprites/<sprite>.png   1152×384（16列×4行，72×96/帧，脚底基线 y=84）
//   public/assets/ai/portraits-hd/<id>.png  512×512 高清对话头像（透明背景、完整头肩像，不裁脸）
//   public/assets/ai/hero-fullbody.png      主角高清全身立绘（高 1024，透明背景）
//   public/assets/ai/portraits.png          160×160（旧版 4×4，40×40/格；仅保留作小图标/缺图回退）
//   .shots/ai-art-contact-sheet.png         验收联系表
//   scripts/ai-art/manifest.json            角色配置/来源/最终文件清单
//   .verify/ai-art/build-report.json        校验与处理报告
//
// 流程：HSV 色相 + 亮度 chroma key（magenta / green）→ 清除阴影与背景毛边 → 连通域去噪
//       → 边缘限域去溢色 → 网格切格 + 包围盒居中校验 → 面积均值缩到 72×96（3×）
//       → 每角色 ≤32 色 median-cut + k-means 量化 → 拼 1152×384 精灵表
//       → 行顺序 down/up/left/right（left 由 right 镜像）→ 待机/攻击/施法/受击补齐
//       → 表情表选中格完整头肩重新构图到 512×512 透明 PNG（portraits-hd）。
//
// 用法：node scripts/ai-art/build.mjs [--only id1,id2] [--strict]
// 依赖：@napi-rs/canvas（解析自 CAH 仓库，可用 CAH_REPO_ROOT 覆盖）。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAH_ROOT = process.env.CAH_REPO_ROOT || '/Users/mizy/projects/claude-agent-hub';
const require = createRequire(path.join(CAH_ROOT, 'package.json'));
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/ai-art/characters.json'), 'utf8'));
const RAW_DIR = path.resolve(ROOT, config.rawDir);
const OUT_SPRITES = path.resolve(ROOT, config.outSpriteDir);
const OUT_PORTRAITS = path.resolve(ROOT, config.outPortraitFile);
const OUT_PORTRAITS_HD = path.resolve(ROOT, config.outPortraitHdDir);
const OUT_FULLBODY = path.resolve(ROOT, config.outFullbodyFile);
const PORTRAIT_BASE = path.resolve(ROOT, config.outPortraitBase);
const CONTACT_SHEET = path.resolve(ROOT, config.contactSheet);
const REPORT_PATH = path.resolve(ROOT, '.verify/ai-art/build-report.json');
const MANIFEST_PATH = path.resolve(ROOT, 'scripts/ai-art/manifest.json');
const SHOTS = path.dirname(CONTACT_SHEET);

/** 高清资产倍率：1 逻辑像素 = HD 个资产像素（3× = 1440×810 下 1:1 硬像素） */
const HD = config.hd?.scale ?? 3;
const FRAME_W = 24 * HD, FRAME_H = 32 * HD, COLS = 16, ROWS = 4, FEET_Y = 28 * HD;
const PORTRAIT = 40; // 旧版小头像表（40×40 格），只作小图标/特殊剧情头像回退
const HD_PORTRAIT = config.hd?.portraitSize ?? 512;
const FULLBODY_H = config.hd?.fullbodyHeight ?? 1024;
const DIRS = ['down', 'up', 'left', 'right'];
const DIR_VEC = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(',').map((s) => s.trim()).filter(Boolean)) : null;
const strict = args.includes('--strict');

fs.mkdirSync(OUT_SPRITES, { recursive: true });
fs.mkdirSync(path.dirname(OUT_PORTRAITS), { recursive: true });
fs.mkdirSync(OUT_PORTRAITS_HD, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });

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

// ---------------- downsample ----------------
/** 面积均值降到 HD 帧（72×96）；透明度二值（覆盖不足阈值即透明），保留大色块和细节层次 */
function downsampleFrame(cell, scale) {
  const { data, w, h, bbox } = cell;
  const outW = Math.max(1, Math.round(bbox.w * scale));
  const outH = Math.max(1, Math.round(bbox.h * scale));
  const ox = Math.round((FRAME_W - outW) / 2);
  const oy = FEET_Y - outH;
  const frame = new Uint8ClampedArray(FRAME_W * FRAME_H * 4);
  for (let ty = 0; ty < outH; ty++) {
    const dy = oy + ty;
    if (dy < 0 || dy >= FRAME_H) continue;
    const sy0 = bbox.y0 + (ty * bbox.h) / outH;
    const sy1 = bbox.y0 + ((ty + 1) * bbox.h) / outH;
    const iy0 = Math.floor(sy0), iy1 = Math.max(iy0 + 1, Math.ceil(sy1));
    for (let tx = 0; tx < outW; tx++) {
      const dx = ox + tx;
      if (dx < 0 || dx >= FRAME_W) continue;
      const sx0 = bbox.x0 + (tx * bbox.w) / outW;
      const sx1 = bbox.x0 + ((tx + 1) * bbox.w) / outW;
      const ix0 = Math.floor(sx0), ix1 = Math.max(ix0 + 1, Math.ceil(sx1));
      let sr = 0, sg = 0, sb = 0, n = 0, total = 0;
      for (let sy = iy0; sy < iy1 && sy < h; sy++) {
        for (let sx = ix0; sx < ix1 && sx < w; sx++) {
          const i = (sy * w + sx) * 4;
          total++;
          if (data[i + 3] >= 128) {
            sr += data[i]; sg += data[i + 1]; sb += data[i + 2]; n++;
          }
        }
      }
      if (n === 0 || n / total < 0.36) continue;
      const di = (dy * FRAME_W + dx) * 4;
      frame[di] = Math.round(sr / n);
      frame[di + 1] = Math.round(sg / n);
      frame[di + 2] = Math.round(sb / n);
      frame[di + 3] = 255;
    }
  }
  return frame;
}

/**
 * 将选定表情格的完整人物 bbox 等比放入 size×size 透明方图：
 * - 只做整体居中 + 留 3.5% 边距，不切头部、不裁下巴、不裁帽子；
 * - 缩小用面积均值（保留笔画/色彩层次），放大用最近邻（保持硬像素）；
 * - alpha 二值化（<128 透明），避免重采样产生半透明毛边。
 */
function makeSquarePortrait(keyed, size) {
  const { data, w, h, bbox } = keyed;
  const out = new Uint8ClampedArray(size * size * 4);
  if (!bbox.count) return out;
  const margin = Math.max(1, Math.round(size * 0.035));
  const avail = Math.max(1, size - margin * 2);
  const scale = Math.min(avail / bbox.w, avail / bbox.h);
  const ow = Math.max(1, Math.min(size, Math.round(bbox.w * scale)));
  const oh = Math.max(1, Math.min(size, Math.round(bbox.h * scale)));
  const ox = Math.round((size - ow) / 2);
  const oy = Math.round((size - oh) / 2);
  if (scale >= 0.999) {
    // 放大/近似 1:1：最近邻保持硬像素边缘
    for (let ty = 0; ty < oh; ty++) {
      const sy = Math.min(h - 1, bbox.y0 + Math.floor((ty * bbox.h) / oh));
      const dy = oy + ty;
      for (let tx = 0; tx < ow; tx++) {
        const sx = Math.min(w - 1, bbox.x0 + Math.floor((tx * bbox.w) / ow));
        const si = (sy * w + sx) * 4;
        if (data[si + 3] < 128) continue;
        const di = (dy * size + ox + tx) * 4;
        out[di] = data[si]; out[di + 1] = data[si + 1]; out[di + 2] = data[si + 2]; out[di + 3] = 255;
      }
    }
    return out;
  }
  // 缩小：面积均值 + 覆盖率阈值
  for (let ty = 0; ty < oh; ty++) {
    const dy = oy + ty;
    const sy0 = bbox.y0 + (ty * bbox.h) / oh;
    const sy1 = bbox.y0 + ((ty + 1) * bbox.h) / oh;
    const iy0 = Math.floor(sy0), iy1 = Math.max(iy0 + 1, Math.ceil(sy1));
    for (let tx = 0; tx < ow; tx++) {
      const dx = ox + tx;
      const sx0 = bbox.x0 + (tx * bbox.w) / ow;
      const sx1 = bbox.x0 + ((tx + 1) * bbox.w) / ow;
      const ix0 = Math.floor(sx0), ix1 = Math.max(ix0 + 1, Math.ceil(sx1));
      let sr = 0, sg = 0, sb = 0, n = 0, total = 0;
      for (let sy = iy0; sy < iy1 && sy < h; sy++) {
        for (let sx = ix0; sx < ix1 && sx < w; sx++) {
          const i = (sy * w + sx) * 4;
          total++;
          if (data[i + 3] >= 128) { sr += data[i]; sg += data[i + 1]; sb += data[i + 2]; n++; }
        }
      }
      if (n === 0 || n / total < 0.34) continue;
      const di = (dy * size + dx) * 4;
      out[di] = Math.round(sr / n);
      out[di + 1] = Math.round(sg / n);
      out[di + 2] = Math.round(sb / n);
      out[di + 3] = 255;
    }
  }
  return out;
}

// ---------------- frame ops ----------------
function copyFrame(f) {
  return new Uint8ClampedArray(f);
}
function mirrorFrame(f) {
  const out = new Uint8ClampedArray(FRAME_W * FRAME_H * 4);
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      const si = (y * FRAME_W + x) * 4;
      const di = (y * FRAME_W + (FRAME_W - 1 - x)) * 4;
      out[di] = f[si]; out[di + 1] = f[si + 1]; out[di + 2] = f[si + 2]; out[di + 3] = f[si + 3];
    }
  }
  return out;
}
function shiftFrame(f, dx, dy) {
  const out = new Uint8ClampedArray(FRAME_W * FRAME_H * 4);
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || nx >= FRAME_W || ny < 0 || ny >= FRAME_H) continue;
      const si = (y * FRAME_W + x) * 4;
      const di = (ny * FRAME_W + nx) * 4;
      out[di] = f[si]; out[di + 1] = f[si + 1]; out[di + 2] = f[si + 2]; out[di + 3] = f[si + 3];
    }
  }
  return out;
}
/** 位移但保证脚底不越过基线：底边始终 ≤ FEET_Y-1（HD 下 y=83，基线 y=84） */
function shiftFrameKeepBaseline(f, dx, dy) {
  let maxY = -1, minY = FRAME_H;
  for (let y = 0; y < FRAME_H; y++) {
    for (let x = 0; x < FRAME_W; x++) {
      if (f[(y * FRAME_W + x) * 4 + 3]) { if (y > maxY) maxY = y; if (y < minY) minY = y; }
    }
  }
  if (maxY < 0) return copyFrame(f);
  // 接地帧脚底始终贴基线：垂直前冲/后仰位移由归一化抵消，只保留水平位移
  let ny = dy + (FEET_Y - 1 - (maxY + dy));
  if (minY + ny < 0) ny = -minY;
  return shiftFrame(f, dx, ny);
}
function tintFrame(f, rgb, alpha) {
  const out = copyFrame(f);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    out[i] = Math.min(255, Math.round(out[i] * (1 - alpha) + rgb[0] * alpha));
    out[i + 1] = Math.min(255, Math.round(out[i + 1] * (1 - alpha) + rgb[1] * alpha));
    out[i + 2] = Math.min(255, Math.round(out[i + 2] * (1 - alpha) + rgb[2] * alpha));
  }
  return out;
}
function setPx(f, x, y, r, g, b) {
  if (x < 0 || x >= FRAME_W || y < 0 || y >= FRAME_H) return;
  const i = (y * FRAME_W + x) * 4;
  f[i] = r; f[i + 1] = g; f[i + 2] = b; f[i + 3] = 255;
}
function drawOrb(f, cx, cy, rad) {
  const cyan = [127, 231, 255], pale = [232, 253, 255], white = [255, 255, 255];
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d > rad) continue;
      const c = d === rad ? cyan : (d === 0 ? white : pale);
      setPx(f, cx + dx, cy + dy, c[0], c[1], c[2]);
    }
  }
}
function castOrbPos(dir, f) {
  // 逻辑坐标 × HD，光球半径同样 × HD，保证 3× 资产下仍是硬像素圆
  const S = HD;
  const grow = f === 0 ? 0 : f === 1 ? 1 : f === 2 ? 1 : 2;
  const rad = (1 + (f % 2)) * S;
  if (dir === 'down') return [12 * S, (19 + (f >= 2 ? 1 : 0)) * S, rad];
  if (dir === 'up') return [12 * S, (4 - (f >= 2 ? 1 : 0)) * S, rad];
  if (dir === 'right') return [(16 + grow) * S, 13 * S, rad];
  return [(7 - grow) * S, 13 * S, rad];
}

// ---------------- palette quantization ----------------
function colorKey(r, g, b) { return (r << 16) | (g << 8) | b; }
function buildFreq(pixels) {
  const freq = new Map();
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const key = colorKey(pixels[i], pixels[i + 1], pixels[i + 2]);
    freq.set(key, (freq.get(key) || 0) + 1);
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
    if (split <= 0) split = 1;
    if (split >= sorted.length) split = sorted.length - 1;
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
function quantize(freq, k) {
  const entries = [];
  for (const [key, w] of freq) entries.push({ r: (key >> 16) & 255, g: (key >> 8) & 255, b: key & 255, w });
  entries.sort((a, b) => (b.w - a.w) || (a.r - b.r) || (a.g - b.g) || (a.b - b.b));
  let palette = medianCut(entries, k);
  // 去重
  const seen = new Set();
  palette = palette.filter((c) => {
    const key = colorKey(c[0], c[1], c[2]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // Lloyd 迭代
  for (let iter = 0; iter < 10 && palette.length > 0; iter++) {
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
function sanitizePalette(palette, mode, bgHue) {
  const good = palette.filter((c) => !strongKeyLike(c[0], c[1], c[2], mode, bgHue));
  if (good.length === 0) return palette;
  return palette.map((c) => {
    if (!strongKeyLike(c[0], c[1], c[2], mode, bgHue)) return c;
    let bi = 0, bd = Infinity;
    for (let i = 0; i < good.length; i++) {
      const d = (good[i][0] - c[0]) ** 2 + (good[i][1] - c[1]) ** 2 + (good[i][2] - c[2]) ** 2;
      if (d < bd) { bd = d; bi = i; }
    }
    return good[bi];
  });
}
function mapPixelsToPalette(pixels, palette) {
  const cache = new Map();
  const nearest = (r, g, b) => {
    const key = colorKey(r, g, b);
    if (cache.has(key)) return cache.get(key);
    let bi = 0, bd = Infinity;
    for (let i = 0; i < palette.length; i++) {
      const p = palette[i];
      const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
      if (d < bd) { bd = d; bi = i; }
    }
    cache.set(key, bi);
    return bi;
  };
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) { pixels[i] = pixels[i + 1] = pixels[i + 2] = pixels[i + 3] = 0; continue; }
    const p = palette[nearest(pixels[i], pixels[i + 1], pixels[i + 2])];
    pixels[i] = p[0]; pixels[i + 1] = p[1]; pixels[i + 2] = p[2]; pixels[i + 3] = 255;
  }
}
function paletteHex(palette) {
  return palette.map((c) => `#${[(c[0]), (c[1]), (c[2])].map((v) => v.toString(16).padStart(2, '0')).join('')}`);
}

// ---------------- validation helpers ----------------
function validateWalkCell(cell, idx) {
  const { bbox, w, h, stats } = cell;
  const reasons = [];
  const ratio = bbox.count / (w * h);
  if (bbox.count === 0) reasons.push('empty');
  if (ratio < 0.02) reasons.push(`fgRatio too low ${ratio.toFixed(4)}`);
  if (ratio > 0.95) reasons.push(`fgRatio too high ${ratio.toFixed(4)}`);
  if (!reasons.length) {
    if (bbox.w / w < 0.12) reasons.push(`bbox too narrow ${bbox.w}/${w}`);
    if (bbox.w / w > 0.97) reasons.push(`bbox too wide ${bbox.w}/${w}`);
    if (bbox.h / h < 0.28) reasons.push(`bbox too short ${bbox.h}/${h}`);
    if (bbox.h / h > 0.97) reasons.push(`bbox too tall ${bbox.h}/${h}`);
    const minMarginX = Math.max(2, Math.round(w * 0.008));
    const minMarginY = Math.max(2, Math.round(h * 0.008));
    if (bbox.x0 < minMarginX || w - 1 - bbox.x1 < minMarginX) reasons.push('touches left/right cell edge');
    if (bbox.y0 < minMarginY || h - 1 - bbox.y1 < minMarginY) reasons.push('touches top/bottom cell edge');
    const cx = (bbox.x0 + bbox.x1) / 2;
    if (Math.abs(cx - w / 2) > w * 0.16) reasons.push(`off-center cx=${cx.toFixed(1)}`);
  }
  return {
    index: idx,
    row: Math.floor(idx / 4),
    col: idx % 4,
    bbox: { x: bbox.x0, y: bbox.y0, w: bbox.w, h: bbox.h },
    fgRatio: +ratio.toFixed(4),
    centerOffsetX: +((bbox.x0 + bbox.x1) / 2 - w / 2).toFixed(1),
    stats,
    ok: reasons.length === 0,
    reasons,
  };
}
function validateFaceCells(quickCells, cw, ch, pick) {
  const checks = quickCells.map((q, idx) => {
    const b = q.bbox;
    const reasons = [];
    if (!b.count) reasons.push('empty');
    else {
      if (b.w / cw < 0.15) reasons.push('too narrow');
      // 头肩像允许肩部占满整格宽度（AI 常把胸像画到格边）
      if (b.w / cw > 1.02) reasons.push('too wide');
      if (b.h / ch < 0.2) reasons.push('too short');
      const cx = (b.x0 + b.x1) / 2;
      if (Math.abs(cx - cw / 2) > cw * 0.2) reasons.push('off-center');
    }
    return { index: idx, bbox: b, fgRatio: +q.ratio.toFixed(4), ok: reasons.length === 0, reasons };
  });
  const candidates = [pick, 0, 1, 2, 3, 4, 5, 6, 7];
  const chosen = candidates.find((i) => checks[i]?.ok);
  return { checks, chosen: chosen === undefined ? null : chosen };
}

// ---------------- build walk sheet ----------------
function buildSpriteSheet(char, rawWalk, mode, fallbackHue) {
  const full = rawWalk;
  const bgHue = estimateBgHue(full.data, full.width, full.height, mode, fallbackHue);
  const { cw, ch, cells } = gridCells(full, 4, 4);
  const cellResults = cells.map((c, idx) => {
    const keyed = keyCell(c.raw, c.w, c.h, mode, bgHue);
    return { ...keyed, row: c.row, col: c.col, validation: validateWalkCell(keyed, idx) };
  });
  const validations = cellResults.map((c) => c.validation);
  const invalid = validations.filter((v) => !v.ok);
  if (invalid.length > 0) {
    const err = new Error(`walk grid validation failed (${invalid.length}/16 cells): ` +
      invalid.map((v) => `r${v.row}c${v.col}[${v.reasons.join(',')}]`).join('; '));
    err.validation = { bgHue, cells: validations };
    throw err;
  }
  const maxW = Math.max(...cellResults.map((c) => c.bbox.w));
  const maxH = Math.max(...cellResults.map((c) => c.bbox.h));
  // 逻辑安全区 22×28 → HD 66×84，脚底基线 FEET_Y-1
  const maxOutW = 22 * HD, maxOutH = 28 * HD;
  const scale = Math.min(maxOutW / maxW, maxOutH / maxH);
  const small = [];
  for (let r = 0; r < 4; r++) {
    const row = [];
    for (let c = 0; c < 4; c++) {
      const keyed = cellResults[r * 4 + c];
      const frame = downsampleFrame(keyed, scale);
      const opaque = countOpaque(frame);
      if (opaque < 25 * HD * HD) throw new Error(`downsampled frame r${r}c${c} too small (${opaque}px)`);
      row.push(frame);
    }
    small.push(row);
  }
  const rightRow = small[2]; // 输入第 3 行 = 面向右
  const leftRow = rightRow.map(mirrorFrame);
  const dirWalk = {
    down: small[0],
    up: small[3],
    left: leftRow,
    right: rightRow,
  };
  const allFrames = [];
  for (const dir of DIRS) {
    const walk4 = dirWalk[dir];
    const v = DIR_VEC[dir];
    const cols = [];
    // 0-3 walk
    for (let i = 0; i < 4; i++) cols.push(copyFrame(walk4[i]));
    // 4-5 idle = walk 0/2
    cols.push(copyFrame(walk4[0]), copyFrame(walk4[2]));
    // 6-9 attack = walk 0-3 + 前冲位移（逻辑 1/2px × HD）
    const atkOffsets = [0, 1, 2, 1];
    for (let i = 0; i < 4; i++) cols.push(shiftFrameKeepBaseline(walk4[i], v[0] * atkOffsets[i] * HD, v[1] * atkOffsets[i] * HD));
    // 10-13 cast = walk 0/2/0/2 + 前方光球
    const castBase = [0, 2, 0, 2];
    for (let f = 0; f < 4; f++) {
      const fr = copyFrame(walk4[castBase[f]]);
      const [ox, oy, rad] = castOrbPos(dir, f);
      drawOrb(fr, ox, oy, rad);
      cols.push(fr);
    }
    // 14-15 hurt = walk0 后仰 + 红 tint（底边不越过基线）
    cols.push(tintFrame(shiftFrameKeepBaseline(walk4[0], -v[0] * HD, -v[1] * HD), [255, 86, 86], 0.46));
    cols.push(tintFrame(copyFrame(walk4[0]), [255, 86, 86], 0.28));
    if (cols.length !== COLS) throw new Error('column count mismatch');
    allFrames.push(...cols);
  }
  if (allFrames.length !== ROWS * COLS) throw new Error('frame count mismatch');
  // 统一调色板 ≤ paletteMax
  const joined = new Uint8ClampedArray(FRAME_W * FRAME_H * 4 * allFrames.length);
  allFrames.forEach((f, i) => joined.set(f, i * FRAME_W * FRAME_H * 4));
  const freq = buildFreq(joined);
  const k = char.paletteMax ?? 32;
  let palette = quantize(freq, k);
  palette = sanitizePalette(palette, mode, bgHue);
  if (palette.length > k) palette = palette.slice(0, k);
  mapPixelsToPalette(joined, palette);
  // 写回 frames
  allFrames.forEach((_, i) => {
    const off = i * FRAME_W * FRAME_H * 4;
    allFrames[i].set(joined.subarray(off, off + FRAME_W * FRAME_H * 4));
  });
  // 残留强 key 像素检查
  let residualKey = 0;
  const sheet = new Uint8ClampedArray(FRAME_W * COLS * FRAME_H * ROWS * 4);
  allFrames.forEach((f, idx) => {
    const row = Math.floor(idx / COLS), col = idx % COLS;
    for (let y = 0; y < FRAME_H; y++) {
      for (let x = 0; x < FRAME_W; x++) {
        const si = (y * FRAME_W + x) * 4;
        const di = ((row * FRAME_H + y) * (FRAME_W * COLS) + col * FRAME_W + x) * 4;
        sheet[di] = f[si]; sheet[di + 1] = f[si + 1]; sheet[di + 2] = f[si + 2]; sheet[di + 3] = f[si + 3];
        if (f[si + 3] && f[si + 3] >= 128 && strongKeyLike(f[si], f[si + 1], f[si + 2], mode, bgHue)) residualKey++;
      }
    }
  });
  // 基线/帧完整性校验
  const frameChecks = [];
  let baselineErrors = 0;
  for (let idx = 0; idx < allFrames.length; idx++) {
    const f = allFrames[idx];
    const opaque = countOpaque(f);
    let maxY = -1, minY = FRAME_H;
    for (let y = 0; y < FRAME_H; y++) {
      for (let x = 0; x < FRAME_W; x++) {
        if (f[(y * FRAME_W + x) * 4 + 3]) { if (y > maxY) maxY = y; if (y < minY) minY = y; }
      }
    }
    const row = Math.floor(idx / COLS), col = idx % COLS;
    const isHurt = col >= 14;
    // 受击帧后仰可能让最底行不变；允许 maxY 在 26..27
    if (maxY !== FEET_Y - 1) baselineErrors++;
    frameChecks.push({ row, col, opaque, minY, maxY });
  }
  if (baselineErrors > 0) {
    throw new Error(`baseline errors: ${baselineErrors} frames not ending at y=${FEET_Y - 1}`);
  }
  if (residualKey > 0) {
    throw new Error(`residual key-colored pixels after quantization: ${residualKey}`);
  }
  return {
    sheet,
    width: FRAME_W * COLS,
    height: FRAME_H * ROWS,
    bgHue: +bgHue.toFixed(1),
    validation: { cells: validations, maxW, maxH, scale: +scale.toFixed(5), frameChecks },
    palette: paletteHex(palette),
    residualKey,
  };
}

// ---------------- v1.6 build action sheet（4×4：行=down/up/left/right，列=普攻1/普攻2/普攻3/跳斩） ----------------
function buildActionSheet(char, raw, mode, fallbackHue) {
  const bgHue = estimateBgHue(raw.data, raw.width, raw.height, mode, fallbackHue);
  const { cells } = gridCells(raw, 4, 4);
  const cellResults = cells.map((c, idx) => {
    const keyed = keyCell(c.raw, c.w, c.h, mode, bgHue);
    return { ...keyed, row: c.row, col: c.col, validation: validateWalkCell(keyed, idx) };
  });
  const invalid = cellResults.filter((c) => !c.validation.ok);
  if (invalid.length > 0) {
    const err = new Error(
      `action grid validation failed (${invalid.length}/16 cells): ` +
        invalid.map((v) => `r${v.row}c${v.col}[${v.validation.reasons.join(',')}]`).join('; ')
    );
    err.validation = { bgHue, cells: cellResults.map((c) => c.validation) };
    throw err;
  }
  const maxW = Math.max(...cellResults.map((c) => c.bbox.w));
  const maxH = Math.max(...cellResults.map((c) => c.bbox.h));
  const scale = Math.min((22 * HD) / maxW, (28 * HD) / maxH);
  const allFrames = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const frame = downsampleFrame(cellResults[r * 4 + c], scale);
      const opaque = countOpaque(frame);
      if (opaque < 25 * HD * HD) throw new Error(`downsampled action frame r${r}c${c} too small (${opaque}px)`);
      allFrames.push(frame);
    }
  }
  const joined = new Uint8ClampedArray(FRAME_W * FRAME_H * 4 * allFrames.length);
  allFrames.forEach((f, i) => joined.set(f, i * FRAME_W * FRAME_H * 4));
  const freq = buildFreq(joined);
  const k = char.paletteMax ?? 32;
  let palette = quantize(freq, k);
  palette = sanitizePalette(palette, mode, bgHue);
  if (palette.length > k) palette = palette.slice(0, k);
  mapPixelsToPalette(joined, palette);
  allFrames.forEach((_, i) => {
    const off = i * FRAME_W * FRAME_H * 4;
    allFrames[i].set(joined.subarray(off, off + FRAME_W * FRAME_H * 4));
  });
  let residualKey = 0;
  const cols = 4, rows = 4;
  const sheet = new Uint8ClampedArray(FRAME_W * cols * FRAME_H * rows * 4);
  allFrames.forEach((f, idx) => {
    const row = Math.floor(idx / cols), col = idx % cols;
    for (let y = 0; y < FRAME_H; y++) {
      for (let x = 0; x < FRAME_W; x++) {
        const si = (y * FRAME_W + x) * 4;
        const di = ((row * FRAME_H + y) * (FRAME_W * cols) + col * FRAME_W + x) * 4;
        sheet[di] = f[si]; sheet[di + 1] = f[si + 1]; sheet[di + 2] = f[si + 2]; sheet[di + 3] = f[si + 3];
        if (f[si + 3] && f[si + 3] >= 128 && strongKeyLike(f[si], f[si + 1], f[si + 2], mode, bgHue)) residualKey++;
      }
    }
  });
  if (residualKey > 0) throw new Error(`residual key-colored pixels in action sheet: ${residualKey}`);
  return {
    sheet,
    width: FRAME_W * cols,
    height: FRAME_H * rows,
    bgHue: +bgHue.toFixed(1),
    palette: paletteHex(palette),
    residualKey,
    validation: {
      cells: cellResults.map((c) => c.validation),
      maxW,
      maxH,
      scale: +scale.toFixed(5),
      layout: { rows: ['down', 'up', 'left', 'right'], cols: ['combo1', 'combo2', 'combo3', 'jump_slash'] },
    },
  };
}

// ---------------- build portraits (legacy 40 + HD 512) ----------------
function quantizePortrait(data, w, h, char, mode, bgHue, k) {
  if (w <= 64) removeIsolated(data, w, h);
  const freq = buildFreq(data);
  let palette = quantize(freq, k);
  palette = sanitizePalette(palette, mode, bgHue);
  if (palette.length > k) palette = palette.slice(0, k);
  mapPixelsToPalette(data, palette);
  let residualKey = 0, opaque = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    opaque++;
    if (strongKeyLike(data[i], data[i + 1], data[i + 2], mode, bgHue)) residualKey++;
  }
  return { palette: paletteHex(palette), opaque, residualKey };
}

function buildPortrait(char, rawFaces, mode, fallbackHue) {
  const full = rawFaces;
  const bgHue = estimateBgHue(full.data, full.width, full.height, mode, fallbackHue);
  const { cw, ch, cells } = gridCells(full, 4, 2);
  const quicks = cells.map((c) => quickInspect(c.raw, c.w, c.h, mode, bgHue));
  const facePick = char.faces.pick ?? 0;
  const validation = validateFaceCells(quicks, cw, ch, facePick);
  const chosen = validation.chosen;
  if (chosen === null) {
    const err = new Error('face sheet: no valid expression cell: ' +
      validation.checks.map((c) => `#${c.index}[${c.reasons.join(',') || 'ok'}] ${c.bbox.w}x${c.bbox.h}`).join('; '));
    err.validation = { bgHue: +bgHue.toFixed(1), checks: validation.checks };
    throw err;
  }
  const cell = cells[chosen];
  const keyed = keyCell(cell.raw, cell.w, cell.h, mode, bgHue, { keepRatio: 0.01 });
  const b = keyed.bbox;
  if (!b.count) throw new Error('face sheet: chosen cell empty after key');
  const k = char.paletteMax ?? 32;
  // 旧版小头像 40×40（保留作小图标/特殊剧情回退；同样是完整头肩构图，不裁脸）
  const portrait = makeSquarePortrait(keyed, PORTRAIT);
  const small = quantizePortrait(portrait, PORTRAIT, PORTRAIT, char, mode, bgHue, Math.min(k, 24));
  // 高清对话头像 512×512（透明背景、完整头肩像、保留原图细节）
  const hdPortrait = makeSquarePortrait(keyed, HD_PORTRAIT);
  const hd = quantizePortrait(hdPortrait, HD_PORTRAIT, HD_PORTRAIT, char, mode, bgHue, k);
  if (hd.opaque < 10000) throw new Error(`hd portrait too empty (${hd.opaque}px)`);
  if (hd.residualKey > 0) throw new Error(`hd portrait residual key pixels: ${hd.residualKey}`);
  return {
    data: portrait,
    hdData: hdPortrait,
    chosen,
    bgHue: +bgHue.toFixed(1),
    sourceBbox: { x: b.x0, y: b.y0, w: b.w, h: b.h },
    sourceCellSize: [cell.w, cell.h],
    validation,
    palette: small.palette,
    hdPalette: hd.palette,
    opaque: hd.opaque,
    residualKey: hd.residualKey,
  };
}

/** 主角全身立绘：2048 豆包原图 → 去底/去溢色/连通域 → 等比高 1024 → ≤32 色量化 */
function buildFullbody(raw, mode, bgHue, targetH) {
  const keyed = keyCell(raw.data, raw.width, raw.height, mode, bgHue, { keepRatio: 0.004, minArea: 160 });
  const b = keyed.bbox;
  if (!b.count) throw new Error('fullbody: empty after key');
  const outH = targetH;
  const outW = Math.max(1, Math.round((b.w / b.h) * outH));
  const { data: src, w, h } = keyed;
  const out = new Uint8ClampedArray(outW * outH * 4);
  const sxScale = b.w / outW, syScale = b.h / outH;
  for (let ty = 0; ty < outH; ty++) {
    const sy0 = b.y0 + ty * syScale, sy1 = b.y0 + (ty + 1) * syScale;
    const iy0 = Math.floor(sy0), iy1 = Math.max(iy0 + 1, Math.ceil(sy1));
    for (let tx = 0; tx < outW; tx++) {
      const sx0 = b.x0 + tx * sxScale, sx1 = b.x0 + (tx + 1) * sxScale;
      const ix0 = Math.floor(sx0), ix1 = Math.max(ix0 + 1, Math.ceil(sx1));
      let sr = 0, sg = 0, sb = 0, n = 0, total = 0;
      for (let sy = iy0; sy < iy1 && sy < h; sy++) {
        for (let sx = ix0; sx < ix1 && sx < w; sx++) {
          const i = (sy * w + sx) * 4;
          total++;
          if (src[i + 3] >= 128) { sr += src[i]; sg += src[i + 1]; sb += src[i + 2]; n++; }
        }
      }
      if (n === 0 || n / total < 0.34) continue;
      const di = (ty * outW + tx) * 4;
      out[di] = Math.round(sr / n); out[di + 1] = Math.round(sg / n); out[di + 2] = Math.round(sb / n); out[di + 3] = 255;
    }
  }
  const k = 32;
  const freq = buildFreq(out);
  let palette = quantize(freq, k);
  palette = sanitizePalette(palette, mode, bgHue);
  if (palette.length > k) palette = palette.slice(0, k);
  mapPixelsToPalette(out, palette);
  let residualKey = 0, opaque = 0;
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    opaque++;
    if (strongKeyLike(out[i], out[i + 1], out[i + 2], mode, bgHue)) residualKey++;
  }
  if (opaque < 50000) throw new Error(`fullbody too empty (${opaque}px)`);
  if (residualKey > 0) throw new Error(`fullbody residual key pixels: ${residualKey}`);
  return { data: out, width: outW, height: outH, palette: paletteHex(palette), opaque, residualKey, rawSize: [raw.width, raw.height], sourceBbox: { x: b.x0, y: b.y0, w: b.w, h: b.h } };
}
function removeIsolated(f, w, h) {
  const copy = new Uint8ClampedArray(f);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!copy[i + 3]) continue;
      let n = 0;
      if (x > 0 && copy[i - 4 + 3]) n++;
      if (x < w - 1 && copy[i + 4 + 3]) n++;
      if (y > 0 && copy[i - w * 4 + 3]) n++;
      if (y < h - 1 && copy[i + w * 4 + 3]) n++;
      if (n === 0) f[i] = f[i + 1] = f[i + 2] = f[i + 3] = 0;
    }
  }
}
function countOpaque(f) {
  let n = 0;
  for (let i = 0; i < f.length; i += 4) if (f[i + 3] >= 128) n++;
  return n;
}

// ---------------- contact sheet ----------------
async function buildContactSheet(results, portraitDataFull) {
  const chars = config.characters.filter((c) => results[c.id]?.sprite || results[c.id]?.portrait);
  if (!chars.length) return;
  const rowH = 170, headerH = 36, width = 1180;
  const height = headerH + chars.length * rowH + 10;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#171a2c';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#f2f0e6';
  ctx.font = '600 12px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillText('《像素尽头》AI 角色美术验收联系表（豆包 Seedream 5.0 Flash · 高清 3×）', 10, 20);
  ctx.font = '500 10px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#a9b0cc';
  ctx.fillText('头像 512→120', 12, 33);
  ctx.fillText('↓ 下 / ↑ 上 / ← 左 / → 右（72×96 帧）', 250, 33);
  ctx.fillText('下 行走 4 帧 (72×96 1:1)', 575, 33);
  ctx.fillText('攻 / 法 / 伤 (72×96)', 900, 33);

  const portraitCanvas = createCanvas(160, 160);
  const pctx = portraitCanvas.getContext('2d');
  const tint = pctx.createImageData(160, 160);
  tint.data.set(portraitDataFull);
  pctx.putImageData(tint, 0, 0);
  const hdImgs = {};
  for (const char of chars) {
    const file = path.join(OUT_PORTRAITS_HD, `${char.id}.png`);
    if (fs.existsSync(file)) { try { hdImgs[char.id] = await loadImage(file); } catch { /* ignore */ } }
  }

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    const res = results[char.id];
    const y = headerH + i * rowH;
    ctx.fillStyle = i % 2 === 0 ? '#1c2036' : '#191d31';
    ctx.fillRect(0, y, width, rowH - 4);
    ctx.fillStyle = '#f2f0e6';
    ctx.font = '600 12px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.fillText(`${char.name} · ${char.id} · sprite=${char.sprite} · portrait ${char.portraitIndex} · ${char.bg}`, 10, y + 20);
    // 头像：优先 512×512 HD 头像（对话实际使用），缺图回退旧 40×40 表
    ctx.fillStyle = '#0f1120';
    ctx.fillRect(10, y + 24, 124, 124);
    if (hdImgs[char.id]) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(hdImgs[char.id], 10, y + 26, 120, 120);
      ctx.imageSmoothingEnabled = false;
    } else if (res?.portrait) {
      const pcol = char.portraitIndex % 4, prow = Math.floor(char.portraitIndex / 4);
      ctx.drawImage(portraitCanvas, pcol * 40, prow * 40, 40, 40, 10, y + 26, 120, 120);
    } else {
      ctx.fillStyle = '#ff8fa3';
      ctx.fillText('无头像', 42, y + 90);
    }
    ctx.fillStyle = '#7fe7ff';
    ctx.font = '500 9px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.fillText(`pick=${res?.portraitInfo?.chosen ?? '?'} ${char.bg}`, 10, y + 158);

    if (!res?.sprite) {
      ctx.fillStyle = '#ff8fa3';
      ctx.font = '600 12px "PingFang SC", sans-serif';
      ctx.fillText('无精灵表', 260, y + 80);
      continue;
    }
    const sw = COLS * FRAME_W, sh = ROWS * FRAME_H;
    const spriteCanvas = createCanvas(sw, sh);
    const sctx = spriteCanvas.getContext('2d');
    const im = sctx.createImageData(sw, sh);
    im.data.set(res.sheetData);
    sctx.putImageData(im, 0, 0);
    ctx.fillStyle = '#0f1120';
    // 4 方向首帧（walk col 0）按输出行序 down/up/left/right；72×96 → 96×128
    const dirs = ['down', 'up', 'left', 'right'];
    dirs.forEach((dir, row) => {
      const x = 145 + row * 104;
      ctx.fillRect(x, y + 24, 96, 134);
      ctx.drawImage(spriteCanvas, 0, row * FRAME_H, FRAME_W, FRAME_H, x, y + 26, 96, 128);
      ctx.fillStyle = '#a9b0cc';
      ctx.font = '500 9px "PingFang SC", sans-serif';
      ctx.fillText(dir, x + 4, y + 161);
    });
    // 下行走 4 帧 1:1
    for (let f = 0; f < 4; f++) {
      const x = 575 + f * 76;
      ctx.fillStyle = '#0f1120';
      ctx.fillRect(x, y + 24, 72, 104);
      ctx.drawImage(spriteCanvas, f * FRAME_W, 0, FRAME_W, FRAME_H, x, y + 28, 72, 96);
    }
    // attack f2 / cast f2 / hurt f0
    const extras = [
      { col: 8, label: '攻击' },
      { col: 12, label: '施法' },
      { col: 14, label: '受击' },
    ];
    extras.forEach((e, j) => {
      const x = 900 + j * 88;
      ctx.fillStyle = '#0f1120';
      ctx.fillRect(x, y + 24, 72, 104);
      ctx.drawImage(spriteCanvas, e.col * FRAME_W, 0, FRAME_W, FRAME_H, x, y + 28, 72, 96);
      ctx.fillStyle = '#a9b0cc';
      ctx.font = '500 9px "PingFang SC", sans-serif';
      ctx.fillText(e.label, x + 4, y + 161);
    });
  }
  fs.writeFileSync(CONTACT_SHEET, canvas.toBuffer('image/png'));
}

// ---------------- main ----------------
const report = { generatedAt: new Date().toISOString(), model: config.model, characters: {}, errors: [], contactSheet: rel(CONTACT_SHEET) };
const results = {};
let portraitBaseData = null;

async function loadPortraitBase(partial) {
  let baseFile = PORTRAIT_BASE;
  if (partial && fs.existsSync(OUT_PORTRAITS)) baseFile = OUT_PORTRAITS;
  const base = await readImageData(baseFile);
  if (base.width !== 160 || base.height !== 160) throw new Error(`portrait base is not 160x160: ${rel(baseFile)} ${base.width}x${base.height}`);
  return base.data;
}

const chars = config.characters.filter((c) => !only || only.has(c.id));
const partial = !!only || chars.length !== config.characters.length;
portraitBaseData = await loadPortraitBase(partial);

for (const char of chars) {
  const bg = config.backgrounds[char.bg];
  const mode = bg.mode, fallbackHue = bg.hue;
  const entry = {
    id: char.id,
    name: char.name,
    sprite: char.sprite,
    portraitIndex: char.portraitIndex,
    background: char.bg,
    rawSources: {},
  };
  const walkSrc = path.resolve(ROOT, char.walk.source);
  const faceSrc = path.resolve(ROOT, char.faces.source);
  try {
    if (!fs.existsSync(walkSrc)) throw new Error(`missing walk source: ${rel(walkSrc)}`);
    if (!fs.existsSync(faceSrc)) throw new Error(`missing faces source: ${rel(faceSrc)}`);
    const rawWalk = await readImageData(walkSrc);
    const rawFaces = await readImageData(faceSrc);
    entry.rawSources = {
      walk: { path: rel(walkSrc), width: rawWalk.width, height: rawWalk.height, sha256: sha256File(walkSrc) },
      faces: { path: rel(faceSrc), width: rawFaces.width, height: rawFaces.height, sha256: sha256File(faceSrc) },
    };
    console.log(`[build] ${char.id}: walk ${rawWalk.width}x${rawWalk.height}, faces ${rawFaces.width}x${rawFaces.height}`);
    const sprite = buildSpriteSheet(char, rawWalk, mode, fallbackHue);
    const portrait = buildPortrait(char, rawFaces, mode, fallbackHue);
    const spriteOut = path.join(OUT_SPRITES, `${char.sprite}.png`);
    // 两个资产都通过校验后才落盘，避免半成品覆盖好图
    writePng(spriteOut, sprite.width, sprite.height, sprite.sheet);
    entry.sprite = {
      file: rel(spriteOut),
      width: sprite.width,
      height: sprite.height,
      paletteSize: sprite.palette.length,
      palette: sprite.palette,
      bgHue: sprite.bgHue,
      mirrored: char.mirror !== false,
      residualKey: sprite.residualKey,
      validation: sprite.validation,
      sha256: sha256File(spriteOut),
    };
    // 合入 portraits
    const idx = char.portraitIndex;
    const col = idx % 4, row = Math.floor(idx / 4);
    for (let y = 0; y < PORTRAIT; y++) {
      for (let x = 0; x < PORTRAIT; x++) {
        const si = (y * PORTRAIT + x) * 4;
        const di = ((row * PORTRAIT + y) * 160 + col * PORTRAIT + x) * 4;
        portraitBaseData[di] = portrait.data[si];
        portraitBaseData[di + 1] = portrait.data[si + 1];
        portraitBaseData[di + 2] = portrait.data[si + 2];
        portraitBaseData[di + 3] = portrait.data[si + 3];
      }
    }
    // 高清对话头像 512×512 → public/assets/ai/portraits-hd/<id>.png
    const hdPortraitOut = path.join(OUT_PORTRAITS_HD, `${char.id}.png`);
    writePng(hdPortraitOut, HD_PORTRAIT, HD_PORTRAIT, portrait.hdData);
    entry.portrait = {
      file: rel(OUT_PORTRAITS),
      index: idx,
      size: PORTRAIT,
      paletteSize: portrait.palette.length,
      palette: portrait.palette,
      bgHue: portrait.bgHue,
      chosenCell: portrait.chosen,
      sourceBbox: portrait.sourceBbox,
      sourceCellSize: portrait.sourceCellSize,
      residualKey: portrait.residualKey,
    };
    entry.hdPortrait = {
      file: rel(hdPortraitOut),
      size: [HD_PORTRAIT, HD_PORTRAIT],
      paletteSize: portrait.hdPalette.length,
      palette: portrait.hdPalette,
      chosenCell: portrait.chosen,
      sourceBbox: portrait.sourceBbox,
      opaquePixels: portrait.opaque,
      residualKey: portrait.residualKey,
      sha256: sha256File(hdPortraitOut),
    };
    results[char.id] = {
      sprite: true,
      portrait: true,
      sheetData: sprite.sheet,
      portraitInfo: { chosen: portrait.chosen },
    };
    // v1.6：可选动作表（豆包生成后接入；缺失时游戏回退旧 16 列精灵表）
    if (char.actions) {
      const actSrc = path.resolve(ROOT, char.actions.source);
      if (fs.existsSync(actSrc)) {
        try {
          const rawAct = await readImageData(actSrc);
          const act = buildActionSheet(char, rawAct, mode, fallbackHue);
          const actOut = path.join(OUT_SPRITES, `${char.sprite}-actions.png`);
          writePng(actOut, act.width, act.height, act.sheet);
          entry.actions = {
            file: rel(actOut),
            width: act.width,
            height: act.height,
            paletteSize: act.palette.length,
            palette: act.palette,
            bgHue: act.bgHue,
            residualKey: act.residualKey,
            validation: act.validation,
            sha256: sha256File(actOut),
          };
          results[char.id].actions = true;
          writePng(path.join(SHOTS, `ai-art-${char.id}-actions.png`), act.width, act.height, act.sheet);
          console.log(`  -> ${rel(actOut)} ${act.width}x${act.height} (actions), palette ${act.palette.length}`);
        } catch (err) {
          entry.actionsError = err.message;
          report.errors.push({ id: `${char.id}-actions`, error: err.message });
          console.error(`[ERROR] ${char.id}-actions: ${err.message}`);
        }
      } else {
        console.log(`[skip-actions] ${char.id}: missing ${rel(actSrc)}`);
      }
    }
    // 单独预览图（便于排查）：1152×384 精灵表 + 40×40 旧头像 + 512×512 HD 头像
    writePng(path.join(SHOTS, `ai-art-${char.id}-sheet.png`), sprite.width, sprite.height, sprite.sheet);
    writePng(path.join(SHOTS, `ai-art-${char.id}-portrait.png`), PORTRAIT, PORTRAIT, portrait.data);
    fs.writeFileSync(path.join(SHOTS, `ai-art-${char.id}-portrait-hd.png`), createPngBuffer(HD_PORTRAIT, HD_PORTRAIT, portrait.hdData));
    console.log(`  -> ${rel(spriteOut)} ${sprite.width}x${sprite.height}, palette ${sprite.palette.length}, scale ${sprite.validation.scale}, portrait #${idx} pick=${portrait.chosen}, hd 512 palette ${portrait.hdPalette.length}`);
  } catch (err) {
    entry.error = err.message;
    if (err.validation) entry.validation = err.validation;
    report.errors.push({ id: char.id, error: err.message });
    console.error(`[ERROR] ${char.id}: ${err.message}`);
    // 保留已有成品不动（不要用坏图覆盖好图）
  }
  report.characters[char.id] = entry;
}

writePng(OUT_PORTRAITS, 160, 160, portraitBaseData);
report.portraitsFile = rel(OUT_PORTRAITS);
report.portraitsHdDir = rel(OUT_PORTRAITS_HD);

// 主角全身立绘（2048 豆包原图 → 透明 PNG，高 1024，≤32 色）
{
  const extra = (config.extras ?? []).find((it) => it.id === 'hero-fullbody');
  const rawFile = path.resolve(ROOT, extra?.source ?? '.verify/ai-art/raw/hero-fullbody.png');
  if (fs.existsSync(rawFile)) {
    try {
      const raw = await readImageData(rawFile);
      const bg = config.backgrounds[extra?.bg ?? 'magenta'];
      const bgHue = estimateBgHue(raw.data, raw.width, raw.height, bg.mode, bg.hue);
      const fb = buildFullbody(raw, bg.mode, bgHue, FULLBODY_H);
      writePng(OUT_FULLBODY, fb.width, fb.height, fb.data);
      writePng(path.join(SHOTS, 'ai-art-hero-fullbody-hd.png'), fb.width, fb.height, fb.data);
      report.heroFullbody = {
        file: rel(OUT_FULLBODY),
        rawSource: rel(rawFile),
        rawSize: fb.rawSize,
        outSize: [fb.width, fb.height],
        sourceBbox: fb.sourceBbox,
        paletteSize: fb.palette.length,
        palette: fb.palette,
        opaquePixels: fb.opaque,
        residualKey: fb.residualKey,
        sha256: sha256File(OUT_FULLBODY),
      };
      console.log(`  -> ${rel(OUT_FULLBODY)} ${fb.width}x${fb.height}, palette ${fb.palette.length}`);
    } catch (err) {
      report.errors.push({ id: 'hero-fullbody', error: err.message });
      console.error(`[ERROR] hero-fullbody: ${err.message}`);
    }
  } else {
    report.errors.push({ id: 'hero-fullbody', error: `missing ${rel(rawFile)}` });
  }
}

// 联系表：读取磁盘上的最终成品，确保贴近实际游戏加载结果
const contactResults = {};
for (const char of config.characters) {
  const res = results[char.id];
  const spriteFile = path.join(OUT_SPRITES, `${char.sprite}.png`);
  if (res?.sprite && fs.existsSync(spriteFile)) {
    const data = await readImageData(spriteFile);
    contactResults[char.id] = { ...res, sheetData: data.data };
  } else if (res?.portrait) {
    contactResults[char.id] = res;
  } else if (!only) {
    contactResults[char.id] = {};
  }
}
await buildContactSheet(contactResults, portraitBaseData);

fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');

// manifest：合并已存在的 manifest（支持 --only 局部重跑），写入完整角色清单
let prevManifest = { characters: {} };
try { prevManifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')); } catch { /* ignore */ }
let genLog = { runs: [] };
try { genLog = JSON.parse(fs.readFileSync(path.join(ROOT, '.verify/ai-art/generation-log.json'), 'utf8')); } catch { /* ignore */ }
let extraLog = { runs: [] };
try { extraLog = JSON.parse(fs.readFileSync(path.join(ROOT, '.verify/ai-art/extra-generation-log.json'), 'utf8')); } catch { /* ignore */ }
const folderLog = (extraLog.runs || []).find((r) => r.key === 'hero-fullbody');
const manifest = {
  schema: 'pixel-isekai.ai-art-manifest.v2-hd',
  title: '《像素尽头》角色美术 AI 生成清单（高清 3× + 512 头像 + 全身立绘）',
  model: config.model,
  fallbackModel: config.fallbackModel,
  generatedDate: config.generatedDate,
  tool: 'Doubao web UI via pnpm doubao:image (Seedream 5.0 Flash); fallback codebuddy:image only on refusal',
  scripts: {
    config: 'scripts/ai-art/characters.json',
    generate: 'scripts/ai-art/generate.mjs',
    generateExtra: 'scripts/ai-art/generate-extra.mjs',
    build: 'scripts/ai-art/build.mjs',
    contactSheet: config.contactSheet,
  },
  hd: {
    scale: HD,
    sampling: 'raw 2048px → area-average (Lanczos-class box) → binary alpha threshold → per-role ≤32 color median-cut + Lloyd k-means quantization; runtime draws at 1:1 at 3× backing or integer nearest upscale, imageSmoothingEnabled=false',
  },
  assetRules: {
    spriteSheet: `${FRAME_W * COLS}x${FRAME_H * ROWS} RGBA, 16 cols x 4 rows, ${FRAME_W}x${FRAME_H} per frame (logical 24x32 × ${HD})`,
    rowOrder: ['down', 'up', 'left', 'right'],
    columnLayout: { walk: '0-3', idle: '4-5', attack: '6-9', cast: '10-13', hurt: '14-15' },
    feetBaselineY: FEET_Y,
    logicalFeetBaselineY: 28,
    centerX: FRAME_W / 2,
    logicalFrame: '24x32',
    leftRight: 'left is generated by mirroring right for pixel-perfect symmetry',
    backgroundKey: 'HSV hue + luma chroma key (magenta #FF00FF or green #00FF00) with dark-shadow catch, edge despill, connected-component denoise',
    paletteMaxPerCharacter: 32,
    portraitsHd: `${HD_PORTRAIT}x${HD_PORTRAIT} RGBA transparent PNG per character (public/assets/ai/portraits-hd/<id>.png); full head-and-shoulders re-canvas without cropping face; chosen expression cell = smile (1)`,
    portraitsLegacy: '160x160, 40x40 per cell (public/assets/ai/portraits.png); kept only for small icons / special non-character fallbacks',
    fullbody: `public/assets/ai/hero-fullbody.png, transparent PNG height ${FULLBODY_H}, ≤32 colors`,
  },
  disclosure: 'AI-generated imagery (Doubao / Seedream 5.0 Flash) processed by scripts/ai-art/build.mjs. Source generation date 2026-12-21. Raw 2048px generations stay in .verify/ai-art/raw/ (not committed).',
  rawDir: config.rawDir,
  finalAssets: {
    spritesDir: config.outSpriteDir,
    portraitsHdDir: config.outPortraitHdDir,
    portraits: config.outPortraitFile,
    heroFullbody: config.outFullbodyFile,
  },
  heroFullbody: report.heroFullbody ? {
    ...report.heroFullbody,
    prompt: folderLog?.prompt ?? null,
    provider: folderLog?.provider ?? 'doubao',
    rawSource: folderLog?.source ?? report.heroFullbody.rawSource,
  } : null,
  scenePortraits: {
    script: 'scripts/ai-art/build-scene-portraits.mjs',
    size: [HD_PORTRAIT, HD_PORTRAIT],
    files: {
      '12': 'public/assets/ai/portraits-hd/scene-12.png',
      '13': 'public/assets/ai/portraits-hd/scene-13.png',
    },
    note: '程序化高清像素徽记（旧卷轴 / 世界边缘），非 AI 生图；确保对话不回退 40×40 小表。',
  },
  characters: { ...(prevManifest.characters || {}) },
};
for (const char of config.characters) {
  if (!report.characters[char.id]) continue;
  const entry = report.characters[char.id];
  const log = (genLog.runs || []).find((r) => r.character === char.id && r.asset === 'walk');
  const logFaces = (genLog.runs || []).find((r) => r.character === char.id && r.asset === 'faces');
  const logActions = (genLog.runs || []).find((r) => r.character === char.id && r.asset === 'actions');
  if (!entry.sprite && !entry.portrait) {
    // 本次失败：保留旧 manifest 条目（若存在）
    continue;
  }
  manifest.characters[char.id] = {
    name: char.name,
    nameEn: char.nameEn,
    description: char.description,
    sprite: char.sprite,
    portraitIndex: char.portraitIndex,
    background: { key: char.bg, hex: config.backgrounds[char.bg].hex },
    mirrorLeftFromRight: char.mirror !== false,
    generatedDate: config.generatedDate,
    model: config.model,
    provider: log?.provider === 'codebuddy' || logFaces?.provider === 'codebuddy' ? 'doubao + codebuddy fallback' : 'doubao',
    rawSources: entry.rawSources,
    finalFiles: {
      sprite: entry.sprite?.file ?? null,
      portraitHd: entry.hdPortrait?.file ?? null,
      portraitLegacy: `public/assets/ai/portraits.png#${char.portraitIndex}`,
      sheetSize: entry.sprite ? `${entry.sprite.width}x${entry.sprite.height}` : null,
      frameSize: `${FRAME_W}x${FRAME_H}`,
      frameCount: entry.sprite ? 64 : 0,
      paletteSize: entry.sprite?.paletteSize ?? 0,
      portraitHdSize: entry.hdPortrait ? `${entry.hdPortrait.size[0]}x${entry.hdPortrait.size[1]}` : null,
      portraitHdPaletteSize: entry.hdPortrait?.paletteSize ?? 0,
      actions: entry.actions?.file ?? null,
      actionsSize: entry.actions ? `${entry.actions.width}x${entry.actions.height}` : null,
    },
    prompts: {
      walk: log?.prompt ?? char.walk?.promptRecorded ?? null,
      faces: logFaces?.prompt ?? char.faces?.promptRecorded ?? null,
      actions: logActions?.prompt ?? null,
    },
    notes: char.walk?.regeneratedReason ?? char.walk?.status ?? null,
    qa: {
      walkCellsValid: entry.sprite?.validation?.cells?.every((c) => c.ok) ?? false,
      facesChosenCell: entry.portrait?.chosenCell ?? null,
      paletteSize: entry.sprite?.paletteSize ?? 0,
      residualKeyPixels: (entry.sprite?.residualKey ?? 0) + (entry.portrait?.residualKey ?? 0) + (entry.hdPortrait?.residualKey ?? 0),
    },
  };
}
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');

console.log(`report: ${rel(REPORT_PATH)}`);
console.log(`manifest: ${rel(MANIFEST_PATH)}`);
console.log(`contact: ${rel(CONTACT_SHEET)}`);
console.log(`portraits: ${rel(OUT_PORTRAITS)}`);
console.log(`portraits-hd: ${rel(OUT_PORTRAITS_HD)}`);
if (report.heroFullbody) console.log(`hero fullbody: ${rel(OUT_FULLBODY)} ${report.heroFullbody.outSize.join('x')}`);
if (report.errors.length) {
  console.error(`errors: ${report.errors.length}`);
  if (strict) process.exitCode = 1;
}
