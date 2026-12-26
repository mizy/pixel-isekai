// node scripts/pack-cast-portraits.mjs [4x4 半身像原稿.png] [输出目录] [联系表.png] [原稿元数据.json]
// 品红底 → 透明；按投影找 4x4 半身像格；按各格 bbox 等比居中放入 512x512 透明方图（3.5% 边距）。
// 格序固定为 src/v1-assets.ts 的 CAST_CELL：0 现代装主角(16)、1 冒险装主角(0)、2 米拉(8)、3 罗兰(2)、
// 4 格伦(1)、5 露娜(4)、6 罗莎(5)、7 艾拉(6)、8 巴洛(9)、9 莉莉(10)、10 薇拉(17)、11 芬(18)、
// 12 托姆(19)、13 老皮(20)、14 妮可(21)、15 贝恩(22)。
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

const input = process.argv[2] || '/tmp/cah-portraits/r2/doubao-result-1.png';
const outDir = process.argv[3] || 'public/assets/ai/portraits-hd';
const sheetPath = process.argv[4] || '';
const metaPath = process.argv[5] || '';
const IDS = [
  'hero-civil', 'hero', 'mira', 'roland', 'geln', 'luna', 'rosa', 'aila',
  'balo', 'lily', 'vera', 'ranger', 'tom', 'pip', 'nico', 'bain',
];
const SIZE = 512;

if (!existsSync(input)) throw Error('找不到半身像原稿：' + input);
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const inputUrl = 'data:image/png;base64,' + readFileSync(input).toString('base64');
  const result = await page.evaluate(async ({ inputUrl, IDS, SIZE }) => {
    const img = new Image();
    img.src = inputUrl;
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
    // 品红去背：HSV 色相 + 亮度；边缘按品红程度给半透明并去溢色。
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
    if (rows.length !== 4) throw Error('需要 4 行半身像，实际 ' + rows.length);
    const cells = [];
    for (const [y0, y1] of rows) {
      const colOn = new Uint8Array(W);
      for (let y = y0; y <= y1; y++)
        for (let x = 0; x < W; x++) if (solid[y * W + x]) colOn[x] = 1;
      const cols = runs(colOn);
      if (cols.length !== 4) throw Error(`该行需要 4 个半身像，实际 ${cols.length}`);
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
    if (cells.length !== 16) throw Error('半身像格数不是 16：' + cells.length);

    const pad = Math.round(SIZE * 0.035);
    const fit = SIZE - pad * 2;
    const ids = {};
    const stats = [];
    for (let i = 0; i < 16; i++) {
      const c = cells[i];
      const cw = c.x1 - c.x0,
        ch = c.y1 - c.y0;
      const scale = Math.min(fit / cw, fit / ch);
      const dw = cw * scale,
        dh = ch * scale;
      const out = document.createElement('canvas');
      out.width = out.height = SIZE;
      const og = out.getContext('2d');
      og.imageSmoothingEnabled = true;
      og.imageSmoothingQuality = 'high';
      og.drawImage(src, c.x0, c.y0, cw, ch, (SIZE - dw) / 2, (SIZE - dh) / 2, dw, dh);
      ids[IDS[i]] = out.toDataURL('image/png');
      stats.push({ id: IDS[i], srcW: cw, srcH: ch, dw: Math.round(dw), dh: Math.round(dh), scale: +scale.toFixed(3) });
    }

    // 联系表：4x4 终稿（黑底便于看透明边）。可选。
    let sheet = '';
    if (IDS.length === 16) {
      const cell = 256;
      const sheetCanvas = document.createElement('canvas');
      sheetCanvas.width = sheetCanvas.height = cell * 4;
      const shg = sheetCanvas.getContext('2d');
      shg.fillStyle = '#151827';
      shg.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);
      for (let i = 0; i < 16; i++) {
        const im = new Image();
        im.src = ids[IDS[i]];
        await im.decode();
        shg.drawImage(im, (i % 4) * cell, ((i / 4) | 0) * cell, cell, cell);
      }
      sheet = sheetCanvas.toDataURL('image/png');
    }
    return { ids, stats, sheet };
  }, { inputUrl, IDS, SIZE });

  const hashes = {};
  for (const id of IDS) {
    const buf = Buffer.from(result.ids[id].split(',')[1], 'base64');
    writeFileSync(`${outDir}/${id}.png`, buf);
    hashes[id] = createHash('sha256').update(buf).digest('hex');
  }
  if (sheetPath) {
    mkdirSync(sheetPath.replace(/\/[^/]+$/, ''), { recursive: true });
    writeFileSync(sheetPath, Buffer.from(result.sheet.split(',')[1], 'base64'));
  }
  const inputHash = createHash('sha256').update(readFileSync(input)).digest('hex');
  const meta = { input, inputHash, ring: IDS, hashes, stats: result.stats };
  if (metaPath) writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
  console.log('packed', IDS.length, 'portraits from', input, 'srcHash', inputHash);
  for (const s of result.stats) console.log(s.id, s.srcW + 'x' + s.srcH, '->', s.dw + 'x' + s.dh, 'scale', s.scale, hashes[s.id].slice(0, 12));
  if (sheetPath) console.log('contact sheet', sheetPath);
} finally {
  await browser.close();
}
