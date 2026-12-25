// node scripts/pack-cast-back.mjs <4x4 背面原图.png> [输出 webp]
// 品红底 → 透明；按投影找 4x4 角色格；统一比例、脚底对齐到 96px 格的第 94 行。
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

const input = process.argv[2];
const output = process.argv[3] || 'public/assets/web/dawn-cast-back.webp';
if (!input) throw Error('用法：node scripts/pack-cast-back.mjs <原图.png> [输出.webp]');

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const dataUrl = 'data:image/png;base64,' + readFileSync(input).toString('base64');
  const result = await page.evaluate(async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const W = img.naturalWidth,
      H = img.naturalHeight;
    const src = document.createElement('canvas');
    src.width = W;
    src.height = H;
    const sg = src.getContext('2d');
    sg.drawImage(img, 0, 0);
    const px = sg.getImageData(0, 0, W, H);
    const d = px.data;
    // 品红去背：HSV 色相 + 亮度；边缘按品红程度给半透明并去溢色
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
    sg.putImageData(px, 0, 0);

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
    const heights = cells.map((c) => c.y1 - c.y0).sort((a, b) => a - b);
    const median = (heights[7] + heights[8]) / 2;
    const scale = 76 / median; // 与 pack-dawn 的 ca.76px 全身一致
    const out = document.createElement('canvas');
    out.width = out.height = 384;
    const og = out.getContext('2d');
    og.imageSmoothingEnabled = true;
    og.imageSmoothingQuality = 'high';
    cells.forEach((c, i) => {
      const col = i % 4,
        row = (i / 4) | 0;
      const w = (c.x1 - c.x0) * scale,
        h = (c.y1 - c.y0) * scale;
      const dx = col * 96 + 48 - w / 2;
      const dy = row * 96 + 94 - h;
      og.drawImage(src, c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0, dx, dy, w, h);
    });
    return { url: out.toDataURL('image/webp', 0.93), cells, scale };
  }, dataUrl);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(output, Buffer.from(result.url.split(',')[1], 'base64'));
  console.log('packed', output, 'scale', result.scale.toFixed(3), 'cells', result.cells.length);
} finally {
  await browser.close();
}
