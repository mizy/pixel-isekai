
import { HD, FRAME_W, FRAME_H, FEET_Y } from './character-settings.mjs';
import { strongKeyLike } from './character-keying.mjs';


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
export { downsampleFrame, makeSquarePortrait, copyFrame, mirrorFrame, shiftFrameKeepBaseline, tintFrame, drawOrb, castOrbPos, buildFreq, quantize, sanitizePalette, mapPixelsToPalette, paletteHex, validateWalkCell, validateFaceCells };
