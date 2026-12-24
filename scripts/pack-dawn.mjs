// node scripts/pack-dawn.mjs  原稿留在 .verify/atlas，不随游戏分发。
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const input = Object.fromEntries(
    ['cast', 'hero', 'skill', 'decor'].map((n) => [
      n,
      'data:image/png;base64,' + readFileSync('.verify/atlas/' + n + '.png').toString('base64'),
    ]),
  );
  const output = await page.evaluate(async (files) => {
    const out = {};
    for (const [id, url] of Object.entries(files)) {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (img.width !== 1254 || img.height !== 1254) throw Error('Unexpected original size ' + id);
      const canvas = document.createElement('canvas');
      const size = id === 'decor' ? 160 : 96;
      canvas.width = canvas.height = 4 * size;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      const rows = {
        cast: [0, 311, 628, 940, 1254],
        hero: [0, 311, 620, 925, 1254],
        skill: [0, 307, 632, 939, 1254],
        decor: [0, 335, 607, 951, 1254],
      }[id];
      for (let i = 0; i < 16; i++) {
        const col = i % 4,
          row = i >> 2;
        const cuts =
          id === 'hero' && row === 3
            ? [0, 300, 586, 948, 1254]
            : id === 'decor' && row === 3
              ? [0, 299, 621, 950, 1254]
              : [0, 314, 627, 941, 1254];
        const left = cuts[col],
          right = cuts[col + 1],
          top = rows[row],
          bottom = rows[row + 1];
        // 依据各自落脚点校正站位，剑尖不参与计算角色中心。
        const cx =
          id === 'hero'
            ? [161, 475, 787, 1100, 153, 461, 775, 1090, 161, 475, 780, 1100, 147, 443, 715, 1044][i]
            : id === 'skill'
              ? [166, 465, 774, 1091, 159, 469, 782, 1090, 156, 468, 780, 1094, 144, 444, 762, 1089][i]
              : (left + right) / 2;
        const foot =
          id === 'hero'
            ? [304, 302, 302, 302, 611, 611, 612, 612, 919, 918, 916, 918, 1233, 1233, 1232, 1232][i]
            : id === 'skill'
              ? [305, 305, 305, 304, 614, 614, 614, 620, 925, 925, 925, 925, 1235, 1204, 1169, 1235][i]
              : id === 'cast'
                ? [304, 616, 931, 1243][row]
                : bottom;
        const scale = id === 'decor' ? 0.47 : id === 'cast' ? 0.245 : id === 'skill' ? 0.251 : 0.237;
        ctx.save();
        ctx.translate(col * size + size / 2, (row + 1) * size - 2);
        ctx.beginPath();
        ctx.rect(-size / 2, -size + 2, size, size);
        ctx.clip();
        ctx.drawImage(
          img,
          left,
          top,
          right - left,
          bottom - top,
          (left - cx) * scale,
          (top - foot) * scale,
          (right - left) * scale,
          (bottom - top) * scale,
        );
        ctx.restore();
      }
      out[id] = canvas.toDataURL('image/webp', 0.93);
    }
    return out;
  }, input);
  for (const [id, url] of Object.entries(output))
    writeFileSync('public/assets/web/dawn-' + id + '.webp', Buffer.from(url.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
