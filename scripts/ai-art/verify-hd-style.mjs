// 高清资产风格样张与新旧对照图的生成。
// 公开入口：generateHdStyleSamples({ root, shotsDir, fs, createCanvas, loadImage })
// 输入：仓库根目录、截图输出目录以及文件系统/画布/图片加载依赖。
// 输出：按生成顺序返回写入 shotsDir 的 PNG 文件名。
// 副作用：写入 hd-style-sample.png 与 hd-compare.png；不读写报告状态。
import path from 'node:path';

export async function generateHdStyleSamples(deps) {
  const styleSample = await buildStyleSample(deps);
  const compare = await buildCompare(deps);
  return [styleSample, compare];
}

// ===================== 风格样张联系表（主角 + 米拉） =====================
async function buildStyleSample({ root, shotsDir, fs, createCanvas, loadImage }) {
  const Wc = 1400, Hc = 900;
  const c = createCanvas(Wc, Hc);
  const x = c.getContext('2d');
  x.fillStyle = '#14162a';
  x.fillRect(0, 0, Wc, Hc);
  x.imageSmoothingEnabled = false;
  const font = (px, w = 600) => `${w} ${px}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
  x.fillStyle = '#f0c75a';
  x.font = font(24, 800);
  x.fillText('《像素尽头》主角 & 米拉 · 墨稿绘本像素风样张（豆包 Seedream 5.0 Flash）', 28, 40);
  x.fillStyle = '#c6cce8';
  x.font = font(13, 500);
  x.fillText('HD 头像 512×512 / 行走表 72×96 帧（1152×384）/ 主角全身立绘高 1024 / 粗靛蓝墨线 + 平涂 2–3 阶色块 + 青·品红故障点缀', 28, 64);

  const heroPortrait = await loadImage(path.join(root, 'public/assets/ai/portraits-hd/hero.png'));
  const miraPortrait = await loadImage(path.join(root, 'public/assets/ai/portraits-hd/mira.png'));
  const fullbody = await loadImage(path.join(root, 'public/assets/ai/hero-fullbody.png'));
  const heroSheet = await loadImage(path.join(root, 'public/assets/ai/sprites/hero.png'));
  const miraSheet = await loadImage(path.join(root, 'public/assets/ai/sprites/mira.png'));

  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.drawImage(heroPortrait, 40, 100, 230, 230);
  x.drawImage(miraPortrait, 300, 100, 230, 230);
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#f5f3ea';
  x.font = font(15, 700);
  x.fillText('主角 · 头像 512', 40, 350);
  x.fillText('米拉 · 头像 512', 300, 350);

  // 主角全身立绘（保持比例，高 430）
  const fbScale = 430 / fullbody.height;
  x.fillStyle = '#0f1120';
  x.fillRect(560, 96, 240, 445);
  x.drawImage(fullbody, 0, 0, fullbody.width, fullbody.height, 560 + (240 - fullbody.width * fbScale) / 2, 100, fullbody.width * fbScale, 430);
  x.fillStyle = '#f5f3ea';
  x.fillText('主角 · 全身立绘（高 1024，透明 PNG）', 560, 556);

  // 米拉行走 4 帧（放大 1.6×）
  const drawStrip = (sheet, sx0, y0, scale, row = 0) => {
    for (let f = 0; f < 4; f++) {
      const dx = sx0 + f * 72 * scale;
      x.fillStyle = '#0f1120';
      x.fillRect(dx, y0, 72 * scale, 96 * scale);
      x.drawImage(sheet, f * 72, row * 96, 72, 96, dx, y0, 72 * scale, 96 * scale);
    }
  };
  drawStrip(heroSheet, 40, 400, 1.55, 0);
  x.fillStyle = '#7fe7ff';
  x.font = font(14, 700);
  x.fillText('主角 · 行走 4 帧（down，72×96 帧）', 40, 560);

  drawStrip(miraSheet, 300, 400, 1.55, 0);
  x.fillStyle = '#7fe7ff';
  x.fillText('米拉 · 行走 4 帧（down，72×96 帧）', 300, 560);

  // 下方：主角四方向 + 米拉四方向（1:1 帧 72×96 放大 1.2×）
  const drawDirs = (sheet, x0, y0, label) => {
    const s = 1.2;
    for (let r = 0; r < 4; r++) {
      const dx = x0 + r * 72 * s;
      x.fillStyle = '#0f1120';
      x.fillRect(dx, y0, 72 * s, 96 * s);
      x.drawImage(sheet, 0, r * 96, 72, 96, dx, y0, 72 * s, 96 * s);
    }
    x.fillStyle = '#c6cce8';
    x.font = font(13, 600);
    x.fillText(label, x0, y0 + 96 * s + 20);
  };
  drawDirs(heroSheet, 60, 620, '主角 · 下 / 上 / 左 / 右（左为右帧镜像）');
  drawDirs(miraSheet, 520, 620, '米拉 · 下 / 上 / 左 / 右（左为右帧镜像）');

  // 说明
  x.fillStyle = '#c6cce8';
  x.font = font(13, 500);
  x.fillText('统一：靛蓝描边 / 左上光源 / 平涂 2–3 阶色块 / 主角蓝+青、米拉蓝+金识别钩子 / 24–32 色量化', 960, 130);
  x.fillText('主角立绘含墨水瓶挂坠与短剑；斗篷下摆保留未填色格与墨滴，呼应「没画完的稿」。', 960, 158);
  x.fillText('头像与行走表使用同一套原始豆包 2048 图，按完整头肩 / 完整格重新构图，', 960, 186);
  x.fillText('不再压到 40×40 / 24×32；运行时 3× backing 1:1 或整数倍最近邻输出。', 960, 214);
  const file = 'hd-style-sample.png';
  fs.writeFileSync(path.join(shotsDir, file), c.toBuffer('image/png'));
  return file;
}

// ===================== 旧 24×32 / 16×16 vs 新高清资产对照图 =====================
async function buildCompare({ root, shotsDir, fs, createCanvas, loadImage }) {
  const Wc = 1480, Hc = 1420;
  const c = createCanvas(Wc, Hc);
  const x = c.getContext('2d');
  x.fillStyle = '#111322';
  x.fillRect(0, 0, Wc, Hc);
  const font = (px, w = 600) => `${w} ${px}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
  x.fillStyle = '#f0c75a';
  x.font = font(26, 800);
  x.fillText('《像素尽头》旧 480×270 低清渲染 vs 新 3× HD 渲染 / HD 资产对照', 28, 44);
  x.fillStyle = '#c6cce8';
  x.font = font(13, 500);
  x.fillText('左：旧 24×32 / 16×16 资产 + 480×270 canvas 最近邻放大（模拟）　右：新 72×96 / 48×48 资产 + 1440×810（3×）原生 backing', 28, 68);

  // 同一屏对照（白天广场）
  const town = await loadImage(path.join(shotsDir, 'hd-town-day.png'));
  const tmpOld = createCanvas(480, 270);
  const tox = tmpOld.getContext('2d');
  tox.imageSmoothingEnabled = false;
  tox.drawImage(town, 0, 0, 1440, 810, 0, 0, 480, 270);
  x.imageSmoothingEnabled = false;
  x.drawImage(tmpOld, 0, 0, 480, 270, 30, 90, 720, 405);
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.drawImage(town, 0, 0, 1440, 810, 770, 90, 680, 382.5);
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#ffb3b3';
  x.font = font(15, 700);
  x.fillText('旧：480×270 canvas + nearest 放大（文字糊成方块）', 30, 520);
  x.fillStyle = '#9af0a0';
  x.fillText('新：1440×810 backing（3×）+ 原生物理像素文字', 770, 492);

  // 100% 局部放大：同一区域（主角附近）
  const oldRegion = createCanvas(120, 90);
  oldRegion.getContext('2d').drawImage(tmpOld, 150, 110, 120, 90, 0, 0, 120, 90);
  x.drawImage(oldRegion, 0, 0, 120, 90, 30, 570, 480, 360);
  x.drawImage(town, 450, 330, 360, 270, 540, 570, 480, 360);
  x.fillStyle = '#ffb3b3';
  x.font = font(14, 700);
  x.fillText('旧 · 局部 4×（逻辑像素 120×90 → 480×360）', 30, 952);
  x.fillStyle = '#9af0a0';
  x.fillText('新 · 同一区域原生 360×270 → 480×360（保留笔画与色块）', 540, 952);

  // 旧 24×32 主角帧（从 2048 原图按旧规格面积均值重做，仅作对照）
  const rawWalk = await loadImage(path.join(root, '.verify/ai-art/raw/hero-walk.png'));
  const cellC = createCanvas(512, 512);
  const ccx = cellC.getContext('2d');
  ccx.drawImage(rawWalk, 0, 0, 512, 512, 0, 0, 512, 512);
  const cd = ccx.getImageData(0, 0, 512, 512);
  let x0 = 512, y0 = 512, x1 = 0, y1 = 0, cnt = 0;
  for (let yy = 0; yy < 512; yy++) for (let xx = 0; xx < 512; xx++) {
    const i = (yy * 512 + xx) * 4;
    const r = cd.data[i], g = cd.data[i + 1], b = cd.data[i + 2];
    const isBg = r > 150 && b > 150 && g < 130;
    if (isBg) { cd.data[i + 3] = 0; continue; }
    cd.data[i + 3] = 255;
    cnt++;
    if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
  }
  const oldFrame = createCanvas(24, 32);
  const ofx = oldFrame.getContext('2d');
  ofx.imageSmoothingEnabled = true;
  ofx.imageSmoothingQuality = 'high';
  if (cnt) {
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const sc = Math.min(22 / bw, 28 / bh);
    const dw = Math.round(bw * sc), dh = Math.round(bh * sc);
    ofx.drawImage(cellC, x0, y0, bw, bh, Math.round((24 - dw) / 2), 28 - dh, dw, dh);
  }
  const newSheet = await loadImage(path.join(root, 'public/assets/ai/sprites/hero.png'));
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#171a2c';
  x.fillRect(30, 1020, 280, 370);
  x.drawImage(oldFrame, 0, 0, 24, 32, 50, 1050, 240, 320);
  x.fillStyle = '#ffb3b3';
  x.font = font(14, 700);
  x.fillText('旧主角帧 24×32 → 10× 最近邻（240×320）', 40, 1400);
  x.fillStyle = '#171a2c';
  x.fillRect(350, 1020, 280, 370);
  x.drawImage(newSheet, 0, 0, 72, 96, 370, 1050, 240, 320);
  x.fillStyle = '#9af0a0';
  x.fillText('新主角帧 72×96 → 3.33×（同 240×320 展示）', 360, 1400);

  // 地形瓦片对照
  const rawTile = await loadImage(path.join(root, '.verify/ai-env/raw/tiles-grass.png'));
  const oldTile = createCanvas(16, 16);
  const otx = oldTile.getContext('2d');
  otx.imageSmoothingEnabled = true;
  otx.imageSmoothingQuality = 'high';
  otx.drawImage(rawTile, 0, 0, 512, 512, 0, 0, 16, 16);
  const newTiles = await loadImage(path.join(root, 'public/assets/ai/env/tileset.png'));
  x.fillStyle = '#171a2c';
  x.fillRect(700, 1020, 300, 370);
  x.drawImage(oldTile, 0, 0, 16, 16, 730, 1050, 240, 240);
  x.fillStyle = '#ffb3b3';
  x.font = font(14, 700);
  x.fillText('旧地形 16×16（最近邻 15×）', 740, 1320);
  x.fillStyle = '#171a2c';
  x.fillRect(1040, 1020, 300, 370);
  x.drawImage(newTiles, 0, 0, 48, 48, 1070, 1050, 240, 240);
  x.fillStyle = '#9af0a0';
  x.fillText('新地形 48×48（5×，原始大图重采样）', 1070, 1320);

  // 旧 40×40 头像 vs 新 512 头像（米拉）
  const oldPortraits = await loadImage(path.join(root, 'public/assets/ui/portraits.png'));
  const newMira = await loadImage(path.join(root, 'public/assets/ai/portraits-hd/mira.png'));
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#171a2c';
  x.fillRect(30, 600 + 620 - 600, 0, 0);
  // 顶部右侧头像小对照（放在标题行下方右端）
  x.fillStyle = '#ffb3b3';
  x.font = font(13, 700);
  x.fillText('旧 40×40 头像（对话已弃用）', 1060, 100);
  x.fillStyle = '#0f1120';
  x.fillRect(1060, 110, 150, 150);
  x.drawImage(oldPortraits, 2 * 40, 0, 40, 40, 1070, 120, 130, 130);
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.fillStyle = '#0f1120';
  x.fillRect(1230, 110, 150, 150);
  x.drawImage(newMira, 1240, 120, 130, 130);
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#9af0a0';
  x.font = font(13, 700);
  x.fillText('新 512 头像（对话 80×80）', 1224, 100);

  const file = 'hd-compare.png';
  fs.writeFileSync(path.join(shotsDir, file), c.toBuffer('image/png'));
  return file;
}
