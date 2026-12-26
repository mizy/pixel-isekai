import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createImageIO } from './env-image.mjs';
import { buildFreq, mapToPalette, quantizeOne, quantizePalette } from './env-palette.mjs';
import { createContactSheetComposer } from './env-contact-sheet.mjs';



const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAH_ROOT = process.env.CAH_REPO_ROOT || path.resolve(ROOT, '..', 'claude-agent-hub');
const require = createRequire(path.join(CAH_ROOT, 'package.json'));
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { readImg, savePng, cropImg, sliceCells, bboxOf, trimAlpha, resizeArea, nearestResize } =
  createImageIO({ createCanvas, loadImage });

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
const { buildContactSheet } = createContactSheetComposer({
  createCanvas,
  readImage: readImg,
  writePng: (file, canvas) => fs.writeFileSync(file, canvas.toBuffer('image/png')),
  fileExists: (file) => fs.existsSync(file),
  contactPath: CONTACT_PATH,
  conceptPath: path.join(SHOTS, 'ai-env-concept.png'),
  tileSize: TILE,
  hd: HD,
  noMirrorTiles: kit.noMirrorTiles,
});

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
export { ROOT, readImg, savePng, cropImg, sliceCells, trimAlpha, resizeArea, nearestResize, envCfg, kit, RAW, OUT, SHOTS, MANIFEST_PATH, REPORT_PATH, CONTACT_PATH, strict, HD, OUTLINE_COLOR, TILE, buildContactSheet, clamp, rel, sha256File, hex, hexOf, hash2, rgbToHsv, hueDistance, keyCell, createSprite, setPx, rect, darkenRect, pastePart, paintTex, meanColor, shadeCol, finalizeSprite };
