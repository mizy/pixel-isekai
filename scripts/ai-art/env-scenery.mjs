import fs from 'node:fs';
import path from 'node:path';
import { buildFreq, mapToPalette, quantizeOne, quantizePalette } from './env-palette.mjs';
import { createBuildingComposers } from './env-buildings.mjs';
import { readImg, savePng, cropImg, sliceCells, trimAlpha, resizeArea, nearestResize, envCfg, kit, RAW, OUT, SHOTS, strict, HD, OUTLINE_COLOR, TILE, clamp, rel, sha256File, hex, hexOf, hash2, rgbToHsv, hueDistance, keyCell, createSprite, setPx, rect, darkenRect, pastePart, paintTex, meanColor, shadeCol, finalizeSprite } from './env-materials.mjs';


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

const { composeHouseLike, composeTower, composeDungeon } = createBuildingComposers({
  createSprite, setPx, rect, darkenRect, pastePart, paintTex,
  meanColor, shadeCol, clamp, hash2, hex,
});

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
export { buildTileset, buildTextures, buildTitle, buildParts, composeHouseLike, composeTower, composeDungeon, composeStall, composeFountain, composeBoard, composePortal, makeDirectProp };
