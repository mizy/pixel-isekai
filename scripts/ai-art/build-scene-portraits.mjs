#!/usr/bin/env node
// 非角色对话头像（旧卷轴 = 12，世界边缘 = 13）的 512×512 高清像素徽记。
// 这些说话者不在 9 位角色里，但对话不再回退 40×40 小头像表，统一输出 512 透明 PNG。
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CAH_ROOT = process.env.CAH_REPO_ROOT || '/Users/mizy/projects/claude-agent-hub';
const require = createRequire(path.join(CAH_ROOT, 'package.json'));
const { createCanvas } = require('@napi-rs/canvas');
const OUT = path.join(ROOT, 'public/assets/ai/portraits-hd');
fs.mkdirSync(OUT, { recursive: true });

const SIZE = 512;
const GRID = 32;
const PX = SIZE / GRID;
const INK = '#161433';
const CYAN = '#7fe7ff';
const MAG = '#ff7ad9';
const GOLD = '#f0c75a';
const PARCH = '#f2e7c9';
const PARCH_D = '#d6c18c';
const PARCH_L = '#fff8e4';
const LINE = '#6b5a3c';
const RED = '#c93345';

function makeIcon(filename, draw) {
  const c = createCanvas(SIZE, SIZE);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const px = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x * PX, y * PX, w * PX, h * PX); };
  draw(px);
  fs.writeFileSync(path.join(OUT, filename), c.toBuffer('image/png'));
  console.log('wrote', path.relative(ROOT, path.join(OUT, filename)));
}

// 旧卷轴：靛蓝描边 + 羊皮纸 + 墨线 + 红蜡封 + 青/品红故障像素
makeIcon('scene-12.png', (px) => {
  // 背衬暗角（半透明硬像素）
  px(6, 4, 20, 1, 'rgba(22,20,51,0.35)');
  px(5, 5, 22, 22, 'rgba(22,20,51,0.35)');
  px(6, 27, 20, 1, 'rgba(22,20,51,0.35)');
  // 卷轴主体
  px(8, 6, 16, 20, INK);
  px(9, 6, 14, 20, PARCH);
  px(9, 6, 14, 2, PARCH_L);
  px(9, 24, 14, 2, PARCH_D);
  // 上下卷轴杆
  px(6, 5, 20, 3, INK);
  px(7, 6, 18, 1, PARCH_L);
  px(6, 24, 20, 3, INK);
  px(7, 25, 18, 1, PARCH_D);
  px(5, 5, 2, 3, GOLD);
  px(25, 5, 2, 3, GOLD);
  px(5, 24, 2, 3, GOLD);
  px(25, 24, 2, 3, GOLD);
  // 墨线文字（像未写完的稿）
  for (let i = 0; i < 5; i++) {
    const w = i % 2 === 0 ? 10 : 7;
    px(11, 9 + i * 3, w, 1, LINE);
  }
  px(18, 19, 3, 1, LINE);
  // 红蜡封墨滴
  px(18, 18, 3, 3, INK);
  px(19, 19, 1, 1, RED);
  px(17, 21, 1, 1, RED);
  // 未填色格 & 故障像素
  px(10, 12, 2, 2, CYAN);
  px(23, 14, 1, 1, MAG);
  px(23, 15, 1, 1, MAG);
  px(11, 20, 2, 1, 'rgba(22,20,51,0.35)');
  // 卷轴外的小墨滴
  px(24, 27, 2, 2, INK);
  px(24, 27, 1, 1, CYAN);
  px(6, 8, 1, 3, INK);
  px(25, 8, 1, 3, INK);
});

// 世界边缘：未加载棋盘格撕口 + 青/品红故障像素 + 金色「第 0 笔」落线
makeIcon('scene-13.png', (px) => {
  px(2, 2, 28, 28, 'rgba(22,20,51,0.28)');
  // 棋盘格边缘
  for (let y = 4; y < 28; y += 2) {
    for (let x = 4; x < 28; x += 2) {
      const odd = ((x - 4) / 2 + (y - 4) / 2) % 2 === 0;
      px(x, y, 2, 2, odd ? '#0c0b16' : '#191730');
    }
  }
  // 撕口（锯齿状深入）
  const tear = [9, 8, 10, 7, 9, 8, 11, 8, 9, 7, 9, 8];
  for (let y = 0; y < 32; y++) {
    const t = tear[y % tear.length];
    px(t, y, 1, 1, CYAN);
    px(t + 1, y, 1, 1, '#2a2540');
    if (y % 3 === 0) px(t - 1, y, 1, 1, 'rgba(255,255,255,0.55)');
  }
  // 撕裂的空白（右侧露出更深底色 + 品红/青错位）
  px(14, 4, 14, 24, '#0a0914');
  px(14, 4, 14, 1, INK);
  px(14, 27, 14, 1, INK);
  px(14, 4, 1, 24, INK);
  px(27, 4, 1, 24, INK);
  // 故障像素条
  px(16, 8, 6, 1, MAG);
  px(18, 11, 7, 1, CYAN);
  px(15, 14, 4, 1, MAG);
  px(20, 17, 5, 1, CYAN);
  px(17, 20, 8, 1, MAG);
  px(16, 23, 3, 1, CYAN);
  // 落下的「第 0 笔」金线
  px(21, 6, 1, 5, GOLD);
  px(22, 10, 1, 1, GOLD);
  px(23, 11, 1, 1, '#fff6c8');
  px(24, 12, 1, 1, GOLD);
  // 青色与品红高光
  px(10, 6, 1, 1, '#ffffff');
  px(26, 24, 2, 2, MAG);
  px(5, 26, 2, 1, CYAN);
});
