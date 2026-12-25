// node scripts/pack-cast-back.mjs [4x4 背面原图.png] [输出 webp]
// 品红底 → 透明；按投影找 4x4 角色格；按正面 dawn-cast 同格可见身高与脚底行对齐（当前中位 72px，脚底 93/94，格 96，脚底锚在 94）。
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';

const input = process.argv[2] || '/tmp/cah-back/doubao-result-1.png';
const output = process.argv[3] || 'public/assets/web/dawn-cast-back.webp';
const front = 'public/assets/web/dawn-cast.webp';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const backUrl = 'data:image/png;base64,' + readFileSync(input).toString('base64');
  const frontUrl = 'data:image/webp;base64,' + readFileSync(front).toString('base64');
  const result = await page.evaluate(async ({ backUrl, frontUrl }) => {
    const load = async (url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      return { c, g, W: c.width, H: c.height };
    };

    // 正面图集：逐格量出可见身高与脚底行（alpha > 90）。
    const fimg = await load(frontUrl);
    if (fimg.W !== fimg.H || fimg.W % 4) throw Error('正面图集需要为 4x4 方格：' + fimg.W + 'x' + fimg.H);
    const fCell = fimg.W / 4;
    const fd = fimg.g.getImageData(0, 0, fimg.W, fimg.H).data;
    const frontCells = [];
    for (let i = 0; i < 16; i++) {
      const ox = (i % 4) * fCell,
        oy = ((i / 4) | 0) * fCell;
      let top = fCell,
        bottom = -1;
      for (let y = 0; y < fCell; y++)
        for (let x = 0; x < fCell; x++)
          if (fd[((oy + y) * fimg.W + ox + x) * 4 + 3] > 90) {
            if (y < top) top = y;
            if (y > bottom) bottom = y;
          }
      if (bottom < 0) throw Error('正面角标格为空：' + i);
      frontCells.push({ top, bottom, h: bottom - top + 1 });
    }
    const sortedFH = frontCells.map((c) => c.h).sort((a, b) => a - b);
    const frontMedian = (sortedFH[7] + sortedFH[8]) / 2;

    // 背面原图：品红去背（HSV 色相 + 亮度；边缘按品红程度给半透明并去溢色）。
    const img = await load(backUrl);
    const { W, H } = img;
    const px = img.g.getImageData(0, 0, W, H);
    const d = px.data;
    const solid = new Uint8Array(W * H);
    for (let i = 0, p = 0; p < W * H; p++, i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const mag = Math.min(r, b) - g;
      if (mag > 90) {
        d[i + 3] = 0;
      } else if (mag > 32) {
        const keep = (90 - mag) / 58;
        d[i + 3] = Math.round(255 * keep);
        const lift = Math.round((Math.min(r, b) - g) * 0.5);
        d[i + 1] = Math.min(255, g + lift);
        solid[p] = keep > 0.5 ? 1 : 0;
      } else solid[p] = 1;
    }
    img.g.putImageData(px, 0, 0);
    const src = img.c;

    const runs = (arr, minLen = 8) => {
      const out = [];
      let start = -1;
      for (let i = 0; i <= arr.length; i++) {
        const on = i < arr.length && arr[i];
        if (on && start < 0) start = i;
        if (!on && start >= 0) {
          if (i - start >= minLen) out.push([start, i - 1]);
          start = -1;
        }
      }
      return out;
    };
    const rowOn = new Uint8Array(H);
    for (let y = 0; y < H; y++) {
      let n = 0;
      for (let x = 0; x < W; x++) if (solid[y * W + x]) n++;
      if (n > 4) rowOn[y] = 1;
    }
    const rows = runs(rowOn);
    if (rows.length !== 4) throw Error('需要 4 行角色，实际 ' + rows.length);
    const cells = [];
    for (const [y0, y1] of rows) {
      const colOn = new Uint8Array(W);
      for (let y = y0; y <= y1; y++)
        for (let x = 0; x < W; x++) if (solid[y * W + x]) colOn[x] = 1;
      const cols = runs(colOn);
      if (cols.length !== 4) throw Error(`该行需要 4 个角色，实际 ${cols.length}`);
      for (const [x0, x1] of cols) {
        let top = y1, bottom = y0, left = x1, right = x0;
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++)
            if (solid[y * W + x]) {
              if (y < top) top = y;
              if (y > bottom) bottom = y;
              if (x < left) left = x;
              if (x > right) right = x;
            }
        cells.push({ x0: left, y0: top, x1: right + 1, y1: bottom + 1 });
      }
    }
    if (cells.length !== 16) throw Error('角色格数不是 16：' + cells.length);

    const out = document.createElement('canvas');
    out.width = out.height = 384;
    const og = out.getContext('2d');
    og.imageSmoothingEnabled = true;
    og.imageSmoothingQuality = 'high';
    const target = [];
    cells.forEach((c, i) => {
      const col = i % 4,
        row = (i / 4) | 0;
      const f = frontCells[i];
      const scale = f.h / (c.y1 - c.y0);
      const w = (c.x1 - c.x0) * scale,
        h = (c.y1 - c.y0) * scale;
      const dx = col * 96 + 48 - w / 2;
      // 脚底沿用正面同格的脚底行（93 或 94，脚底锚 94）。
      const dy = row * 96 + f.bottom + 1 - h;
      og.drawImage(src, c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0, dx, dy, w, h);
      target.push({ i, frontH: f.h, frontBottom: f.bottom, scale: +scale.toFixed(3) });
    });

    // 自检：重读产物，量每格可见身高与脚底行，与正面同格比较。
    const outData = og.getImageData(0, 0, 384, 384).data;
    const measured = [];
    for (let i = 0; i < 16; i++) {
      const ox = (i % 4) * 96,
        oy = ((i / 4) | 0) * 96;
      let top = 96,
        bottom = -1;
      for (let y = 0; y < 96; y++)
        for (let x = 0; x < 96; x++)
          if (outData[((oy + y) * 384 + ox + x) * 4 + 3] > 90) {
            if (y < top) top = y;
            if (y > bottom) bottom = y;
          }
      measured.push({ i, h: bottom - top + 1, bottom, frontH: frontCells[i].h, frontBottom: frontCells[i].bottom });
    }
    const backSorted = measured.map((m) => m.h).sort((a, b) => a - b);
    return {
      url: out.toDataURL('image/webp', 0.93),
      frontMedian,
      backMedian: (backSorted[7] + backSorted[8]) / 2,
      maxHeightDiff: Math.max(...measured.map((m) => Math.abs(m.h - m.frontH))),
      maxFootDiff: Math.max(...measured.map((m) => Math.abs(m.bottom - m.frontBottom))),
      measured,
      target,
    };
  }, { backUrl, frontUrl });
  writeFileSync(output, Buffer.from(result.url.split(',')[1], 'base64'));
  console.log(
    'packed',
    output,
    'frontMedian',
    result.frontMedian,
    'backMedian',
    result.backMedian,
    'maxHeightDiff',
    result.maxHeightDiff,
    'maxFootDiff',
    result.maxFootDiff,
  );
  console.log(result.measured.map((m) => `${m.i}:h${m.h}/f${m.frontH},b${m.bottom}/f${m.frontBottom}`).join(' '));
} finally {
  await browser.close();
}
