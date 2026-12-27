import { plaque } from '../hud/vitals';
import type { Assets } from '../../assets';
import { COLOR } from '../../data';
import { drawText, wrapText } from '../components/paint';

export type KnownPoiView = Readonly<{ count: number; name: string; direction: string }>;
type Tracker = Readonly<{ questTitle: string; questLines: readonly string[]; questProgress: string; knownPoi?: KnownPoiView | null }>;

export function drawQuestTracker(ctx: CanvasRenderingContext2D, _a: Assets, d: Tracker, compact: boolean) {
  if (compact) {
    const qt = wrapText(ctx, d.questTitle, 86, 9, 600).slice(0, 1)[0] ?? d.questTitle;
    drawText(ctx, qt, 426, 106, 9, COLOR.cyan, 'center', 600, false);
    if (d.knownPoi) {
      drawText(ctx, `可选待访 ${d.knownPoi.count} 处`, 426, 119, 9, COLOR.gold, 'center', 700, false);
      drawText(ctx, d.knownPoi.name, 426, 131, 9, COLOR.text, 'center', 700, false);
      drawText(ctx, d.knownPoi.direction, 426, 143, 8, COLOR.textDim, 'center', 600, false);
    }
    return;
  }
  const questLines = d.knownPoi ? [`可选待访 ${d.knownPoi.count} 处`, d.knownPoi.name, d.knownPoi.direction] : d.questLines.slice(0, 2);
  const lines = questLines.flatMap(line => wrapText(ctx, line, 112, 9, 500).slice(0, 2));
  const progress = wrapText(ctx, d.questProgress, 112, 9, 700).slice(0, 2);
  const title = wrapText(ctx, d.questTitle, 112, 10, 700)[0] ?? d.questTitle;
  plaque(ctx, 348, 126, 126, 31 + (lines.length + progress.length) * 11);
  drawText(ctx, title, 355, 132, 10, COLOR.cyan, 'left', 700, false);
  ctx.fillStyle = '#655473';
  ctx.fillRect(355, 145, 112, 1);
  let y = 149;
  for (const line of lines) {
    drawText(ctx, line, 355, y, 9, COLOR.text, 'left', 500, false);
    y += 11;
  }
  for (const part of progress) {
    drawText(ctx, part, 355, y + 2, 9, COLOR.gold, 'left', 700, false);
    y += 11;
  }
}
