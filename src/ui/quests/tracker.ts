import type { Assets } from '../../assets';
import { COLOR } from '../../data';
import { drawPanel, drawText, wrapText } from '../components/paint';

type Tracker = Readonly<{ questTitle: string; questLines: readonly string[]; questProgress: string }>;

export function drawQuestTracker(ctx: CanvasRenderingContext2D, a: Assets, d: Tracker, compact: boolean) {
  if (compact) {
    const qt = wrapText(ctx, d.questTitle, 86, 9, 600).slice(0, 1)[0] ?? d.questTitle;
    drawText(ctx, qt, 426, 106, 9, COLOR.cyan, 'center', 600, false);
    return;
  }
  // 任务追踪
  drawPanel(ctx, a.panel, 342, 146, 132, 110);
  drawText(ctx, '任务追踪', 349, 151, 11, COLOR.gold, 'left', 700);
  ctx.fillStyle = 'rgba(240,199,90,0.3)';
  ctx.fillRect(349, 164, 118, 1);
  const qt = wrapText(ctx, d.questTitle, 118, 11, 700).slice(0, 1)[0] ?? d.questTitle;
  drawText(ctx, qt, 349, 167, 11, COLOR.cyan, 'left', 700);
  let qy = 181;
  for (const line of d.questLines.slice(0, 2)) {
    const wrapped = wrapText(ctx, line, 118, 10, 500);
    for (const wl of wrapped.slice(0, 2)) {
      drawText(ctx, wl, 349, qy, 10, COLOR.text, 'left', 500);
      qy += 11;
    }
  }
  const py0 = Math.max(qy + 1, 222);
  let pgy = py0;
  for (const pl of wrapText(ctx, d.questProgress, 118, 10, 700).slice(0, 2)) {
    drawText(ctx, pl, 349, pgy, 10, COLOR.gold, 'left', 700);
    pgy += 11;
  }
}
