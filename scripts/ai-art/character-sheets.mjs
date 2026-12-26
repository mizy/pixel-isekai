
import { HD, FRAME_W, FRAME_H, COLS, ROWS, FEET_Y, PORTRAIT, HD_PORTRAIT, DIRS, DIR_VEC } from './character-settings.mjs';
import { strongKeyLike, estimateBgHue, gridCells, keyCell, quickInspect } from './character-keying.mjs';
import { downsampleFrame, makeSquarePortrait, copyFrame, mirrorFrame, shiftFrameKeepBaseline, tintFrame, drawOrb, castOrbPos, buildFreq, quantize, sanitizePalette, mapPixelsToPalette, paletteHex, validateWalkCell, validateFaceCells } from './character-frames.mjs';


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
export { buildSpriteSheet, buildActionSheet, buildPortrait, buildFullbody };
