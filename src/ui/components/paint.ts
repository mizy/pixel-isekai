// 统一 UI 绘制基元：9-slice 面板、文本、进度条、头像裁剪与图标，绘制在 480×270 逻辑画布上。
// 公开入口：drawPanel / drawInnerBox / drawCastPortrait / drawText / wrapText / textWidth / drawBar / drawInkIcon / drawItemIcon。
// 状态归属：无状态，纯绘制副作用（写入传入的 2D context）。
import { drawIcon } from '../../assets';
import { COLOR, FONT_STACK } from '../../data';

// ---------- 9-slice 面板 ----------
export function drawPanel(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 1,
): void {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.imageSmoothingEnabled = false;
  const b = 8;
  const s = 24;
  const cw = Math.max(0, w - b * 2);
  const ch = Math.max(0, h - b * 2);
  // 四角
  ctx.drawImage(img, 0, 0, b, b, x, y, b, b);
  ctx.drawImage(img, s - b, 0, b, b, x + w - b, y, b, b);
  ctx.drawImage(img, 0, s - b, b, b, x, y + h - b, b, b);
  ctx.drawImage(img, s - b, s - b, b, b, x + w - b, y + h - b, b, b);
  // 四边
  if (cw > 0) {
    ctx.drawImage(img, b, 0, s - b * 2, b, x + b, y, cw, b);
    ctx.drawImage(img, b, s - b, s - b * 2, b, x + b, y + h - b, cw, b);
  }
  if (ch > 0) {
    ctx.drawImage(img, 0, b, b, s - b * 2, x, y + b, b, ch);
    ctx.drawImage(img, s - b, b, b, s - b * 2, x + w - b, y + b, b, ch);
  }
  // 中心
  if (cw > 0 && ch > 0) ctx.drawImage(img, b, b, s - b * 2, s - b * 2, x + b, y + b, cw, ch);
  ctx.globalAlpha = prev;
}

export function drawInnerBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.55,
): void {
  ctx.fillStyle = `rgba(8,9,22,${alpha})`;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(127,231,255,0.12)';
  ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x, y + h - 1, w, 1);
}

/** 从 4×4 高清图集中裁出单格头像（内缩 2px 去缝），平滑缩放到指定尺寸。 */
export function drawCastPortrait(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cell: number,
  x: number,
  y: number,
  size: number,
): void {
  const w = img.naturalWidth / 4,
    h = img.naturalHeight / 4;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (cell % 4) * w + 2, Math.floor(cell / 4) * h + 2, w - 4, h - 4, x, y, size, size);
  ctx.restore();
}

// ---------- 文本 ----------
export function drawText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  size = 10,
  color: string = COLOR.text,
  align: 'left' | 'center' | 'right' = 'left',
  weight = 600,
  outline = true,
): void {
  ctx.font = FONT_STACK.font(size, weight);
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  x = Math.round(x);
  y = Math.round(y);
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, Math.round(size / 4));
    ctx.strokeStyle = 'rgba(7,8,18,0.92)';
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.textAlign = 'left';
}

export function wrapText(
  ctx: CanvasRenderingContext2D,
  str: string,
  maxW: number,
  size: number,
  weight = 500,
): string[] {
  ctx.font = FONT_STACK.font(size, weight);
  return wrapMeasuredText(str, maxW, (line) => ctx.measureText(line).width);
}

export function wrapMeasuredText(str: string, maxW: number, measure: (line: string) => number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const ch of str) {
    if (ch === '\n') {
      lines.push(cur);
      cur = '';
      continue;
    }
    const test = cur + ch;
    if (measure(test) > maxW && cur.length > 0) {
      lines.push(cur);
      cur = ch;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function textWidth(ctx: CanvasRenderingContext2D, str: string, size: number, weight = 600): number {
  ctx.font = FONT_STACK.font(size, weight);
  return ctx.measureText(str).width;
}

// ---------- 进度条 ----------
export function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  c1: string,
  c2: string,
  label: string,
  markerEvery = 0,
): void {
  const r = Math.max(0, Math.min(1, ratio));
  ctx.fillStyle = '#0b0c1a';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#2c3052';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1a1c33';
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  const fw = Math.round((w - 2) * r);
  if (fw > 0) {
    ctx.fillStyle = c2;
    ctx.fillRect(x + 1, y + 1, fw, h - 2);
    ctx.fillStyle = c1;
    ctx.fillRect(x + 1, y + 1, fw, Math.max(1, Math.floor((h - 2) / 2)));
  }
  if (markerEvery > 0) {
    ctx.fillStyle = 'rgba(6,7,16,0.55)';
    for (let mx = markerEvery; mx < w; mx += markerEvery) ctx.fillRect(x + mx, y + 1, 1, h - 2);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x, y, w, 1);
  drawText(ctx, label, x + 4, y + Math.max(0, Math.floor((h - 10) / 2) - 1), 10, '#ffffff', 'left', 700);
}

/** 程序化绘制的「墨」图标（16x16，无独立素材文件） */
export function drawInkIcon(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  const s = scale;
  x = Math.round(x);
  y = Math.round(y);
  // 底
  ctx.fillStyle = '#141628';
  ctx.fillRect(x, y, 16 * s, 16 * s);
  ctx.fillStyle = '#2b2f52';
  ctx.fillRect(x, y, 16 * s, 1 * s);
  ctx.fillStyle = '#0c0d1a';
  ctx.fillRect(x, y + 15 * s, 16 * s, 1 * s);
  // 墨滴（深靛 + 蓝紫高光）
  ctx.fillStyle = '#1b1f4a';
  ctx.fillRect(x + 6 * s, y + 2 * s, 4 * s, 3 * s);
  ctx.fillRect(x + 4 * s, y + 5 * s, 8 * s, 3 * s);
  ctx.fillRect(x + 3 * s, y + 8 * s, 10 * s, 5 * s);
  ctx.fillRect(x + 5 * s, y + 13 * s, 6 * s, 1 * s);
  ctx.fillStyle = '#3b47a0';
  ctx.fillRect(x + 5 * s, y + 6 * s, 4 * s, 2 * s);
  ctx.fillRect(x + 4 * s, y + 8 * s, 5 * s, 3 * s);
  ctx.fillStyle = '#7a6cff';
  ctx.fillRect(x + 5 * s, y + 6 * s, 2 * s, 2 * s);
  ctx.fillRect(x + 4 * s, y + 9 * s, 2 * s, 2 * s);
  ctx.fillStyle = '#dff6ff';
  ctx.fillRect(x + 5 * s, y + 6 * s, 1 * s, 1 * s);
  ctx.fillStyle = '#ff7ad9';
  ctx.fillRect(x + 11 * s, y + 11 * s, 2 * s, 2 * s);
  ctx.fillRect(x + 2 * s, y + 12 * s, 1 * s, 1 * s);
}

export function drawItemIcon(
  ctx: CanvasRenderingContext2D,
  icons: HTMLImageElement,
  index: number,
  x: number,
  y: number,
): void {
  if (index === 100) drawInkIcon(ctx, x, y);
  else drawIcon(ctx, icons, index, x, y);
}
