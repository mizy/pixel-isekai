import { H, W } from '../../data';
import { drawText, textWidth } from '../components/paint';

export interface QuestGuide {
  /** 目标在当前相机画面中的逻辑坐标（480×270） */
  sx: number;
  sy: number;
  /** 玩家 → 目标方向角（弧度） */
  angle: number;
  distTiles: number;
  onScreen: boolean;
  color: string;
}

export function questGuideView(guide: Readonly<Omit<QuestGuide, 'color'>> | null): QuestGuide | null {
  return guide && { ...guide, color: '#ffd45a' };
}

// ---------- 任务方向指引（屏幕内标记 / 边缘箭头 + 距离） ----------
export function drawQuestGuide(
  ctx: CanvasRenderingContext2D,
  g: QuestGuide,
  time: number,
  width: number = W,
  height: number = H,
): void {
  const pulse = 0.75 + 0.25 * Math.sin(time * 6);
  if (g.onScreen) {
    const x = Math.round(g.sx);
    const y = Math.round(g.sy - 48 + Math.round(Math.sin(time * 5) * 2));
    if (Math.hypot(g.sx - width / 2, g.sy - height / 2) < 26) return;
    ctx.fillStyle = '#0b0c1a';
    ctx.fillRect(x - 6, y - 2, 12, 6);
    ctx.fillRect(x - 4, y + 4, 8, 2);
    ctx.fillRect(x - 2, y + 6, 4, 2);
    ctx.fillStyle = '#ffd45a';
    ctx.fillRect(x - 4, y, 8, 4);
    ctx.fillRect(x - 3, y + 4, 6, 2);
    ctx.fillRect(x - 1, y + 6, 2, 1);
    if (g.distTiles > 2) {
      drawText(ctx, `${g.distTiles} 格`, x, y - 14, 10, '#ffe89a', 'center', 700);
    }
    return;
  }
  // 安全区：避开左上状态/地盘面板、右侧小地图/任务栏、底部交互提示与按键条
  const x0 = 18;
  const x1 = width - (height > width ? 18 : 142);
  const y0 = height > width ? height * 0.22 : 114;
  const y1 = height - (height > width ? 130 : 84);
  const ex = Math.max(x0, Math.min(x1, g.sx));
  const ey = Math.max(y0, Math.min(y1, g.sy));
  const exr = Math.round(ex);
  const eyr = Math.round(ey);
  // 像素风箭头（旋转三角 + 黑描边）
  ctx.save();
  ctx.translate(exr, eyr);
  ctx.rotate(g.angle);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#0b0c1a';
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-8, -8);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = g.color;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-5, -5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // 距离标签（朝画面内侧偏移，避免贴边）
  const label = height > width ? `${g.distTiles} 格` : `任务目标 ${g.distTiles} 格`;
  const tw = textWidth(ctx, label, 10, 700) + 14;
  const inward = -34;
  const lx = Math.max(6, Math.min(width - tw - 6, Math.round(ex + Math.cos(g.angle) * inward - tw / 2)));
  const ly = Math.max(y0 - 12, Math.min(y1 - 12, Math.round(ey + Math.sin(g.angle) * inward - 9)));
  ctx.fillStyle = 'rgba(10,11,26,0.86)';
  ctx.fillRect(lx, ly, tw, 17);
  ctx.fillStyle = 'rgba(240,199,90,0.6)';
  ctx.fillRect(lx, ly, tw, 1);
  drawText(ctx, label, lx + tw / 2, ly + 3, 10, '#ffe89a', 'center', 700, false);
}
