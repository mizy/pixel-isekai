import { WOLF_POUNCE as P, type Monster } from '../../data';
import { drawText } from '../../ui';

export function wolfWarning(ctx: CanvasRenderingContext2D, m: Readonly<Monster>, camX: number, camY: number) {
  const x = m.targetX - camX,
    y = m.targetY - camY;
  if (m.castT <= 0 && m.attackT <= P.landing) {
    if (m.attackCd > P.cooldown - P.recovery && !m.attackT)
      drawText(ctx, '反击', m.x - camX + 29, m.y - camY - 9, 10, '#90ffcb', 'center', 800);
    return;
  }
  const flight = P.animation - P.landing;
  const left = m.castT > 0 ? m.castT + flight : m.attackT - P.landing;
  const progress = Math.max(0, 1 - left / (P.windup + flight));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(m.x - camX, m.y - camY);
  ctx.lineTo(x, y);
  ctx.strokeStyle = '#ffb080';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, P.radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240,65,40,0.32)';
  ctx.fill();
  ctx.strokeStyle = '#fff0c4';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, P.radius - 2, -Math.PI / 2, Math.PI * (2 * progress - 0.5));
  ctx.strokeStyle = '#ff6646';
  ctx.lineWidth = 3;
  ctx.stroke();
  const label = m.wolfKing ? (m.secondPounce ? '二扑 · 再闪' : '一扑 · 侧闪') : '扑击 · 侧闪';
  drawText(ctx, label, x, y + P.radius + 2, 10, '#ffe4a2', 'center', 800);
  ctx.restore();
}
