// Contact-sheet compositing for the environment art pipeline.
//
// Public entry:
//   createContactSheetComposer({
//     createCanvas, readImage, writePng, fileExists, contactPath, conceptPath,
//     tileSize, hd, noMirrorTiles,
//   })
//
// Inputs: prebuilt tileset/title images, building/prop sprite maps and raw
// part images. Output: { width, height } after writing one PNG to contactPath.
// Canvas/image decoding and file output are injected by the CLI owner.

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

export function createContactSheetComposer({
  createCanvas,
  readImage,
  writePng,
  fileExists,
  contactPath,
  conceptPath,
  tileSize,
  hd,
  noMirrorTiles,
}) {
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
    section(`1. 地形 tileset（8×4 = 24 格，${tileSize}×${tileSize}/格 = 16×16 逻辑 ×${hd}）1.5× 预览 + 代表性图块 8×8 平铺检查`);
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
      const tx = (idx % 8) * tileSize, ty = Math.floor(idx / 8) * tileSize;
      ctx.imageSmoothingEnabled = false;
      for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
        ctx.drawImage(tc, tx, ty, tileSize, tileSize, gx + px * 28, gy + py * 28, 28, 28);
      }
      ctx.fillStyle = '#e7e3f5'; ctx.font = font(11, 600);
      ctx.fillText(`${label} · ${noMirrorTiles.includes(idx) ? '原样' : '镜像无缝'}`, gx, gy + 240);
    }
    y += 2 * 252 + 8;

    // ---- title + concept ----
    section(`2. 标题全景（${titleImg.w}×${titleImg.h} = 480×270 ×${hd}，0.5× 预览）+ 世界全图概念稿（蓝图）+ 连拍 8×8 平铺小样`);
    drawImg(titleImg, 24, y, 0.5);
    ctx.fillStyle = '#c8cde6'; ctx.font = font(11, 600);
    ctx.fillText(`title.png ${titleImg.w}×${titleImg.h} → 720×405 预览（HD 3×）`, 24, y + 426);
    // concept
    if (fileExists(conceptPath)) {
      const concept = await readImage(conceptPath);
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
        const tx = (idx % 8) * tileSize, ty = Math.floor(idx / 8) * tileSize;
        ctx.drawImage(tcm, tx, ty, tileSize, tileSize, px + cc * 16 * scale, py + r * 16 * scale, 16 * scale, 16 * scale);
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
    const partEntries2 = Object.entries(parts).map(([name, img]) => ({ label: name, sub: `${img.w * hd}×${img.h * hd}`, img: { w: img.w * hd, h: img.h * hd, data: img.data } }));
    y = packSection(`5. AI 原始部件切图（1× 原生 HD；chroma key 后裁 bbox → 面积缩放到 逻辑×${hd} → 共用调色板量化）`, partEntries2, 1, y);

    // crop final height
    const finalH = Math.min(c.height, y + 20);
    const cropped = createCanvas(Wc, finalH);
    const cctx = cropped.getContext('2d');
    cctx.drawImage(c, 0, 0);
    writePng(contactPath, cropped);
    return { width: Wc, height: finalH };
  }

  return { buildContactSheet, wrapText };
}
