import { plaque } from '../hud/vitals';
import type { Assets } from '../../assets';
import { COLOR } from '../../data';
import { drawText, wrapText } from '../components/paint';

export type KnownPoiView = Readonly<{ count: number; name: string; direction: string }>;
type Tracker = Readonly<{ valleyDirection?: string; questTitle: string; questLines: readonly string[]; questProgress: string; knownPoi?: KnownPoiView | null }>;

export function drawQuestTracker(ctx: CanvasRenderingContext2D, _a: Assets, d: Tracker, compact: boolean, mapCaption?: string, shift=0) {
  if (compact) {
    const qt = wrapText(ctx, mapCaption ?? d.questTitle, 86, 9, 600)[0] ?? d.questTitle;
    drawText(ctx, qt, 426, (106)-shift, 9, COLOR.cyan, 'center', 600, false);
    const both = d.knownPoi && d.valleyDirection;
    if (d.knownPoi) {
      drawText(ctx, `可选待访 ${d.knownPoi.count} 处`, 426, (both ? 116 : 119)-shift, 9, COLOR.gold, 'center', 700, false);
      drawText(ctx, d.knownPoi.name, 426, (both ? 126 : 131)-shift, 9, COLOR.text, 'center', 700, false);
      drawText(ctx, d.knownPoi.direction, 426, (both ? 136 : 143)-shift, 8, COLOR.textDim, 'center', 600, false);
    }
    if (both) {
      drawText(ctx, '第二章 星门 ' + d.valleyDirection, 426, (146)-shift, 8, COLOR.cyan, 'center', 700, false);
    } else if (d.valleyDirection) {
      const y = 118-shift;
      drawText(ctx, '第二章 · 失色河谷', 426, y, 9, COLOR.gold, 'center', 700, false);
      drawText(ctx, '星门 ' + d.valleyDirection, 426, y + 11, 9, COLOR.cyan, 'center', 600, false);
    }
    return;
  }
  const questLines = d.knownPoi ? [`可选待访 ${d.knownPoi.count} 处`, d.knownPoi.name, d.knownPoi.direction] : d.questLines.slice(0, 2);
  const lines = questLines.flatMap(line => wrapText(ctx, line, 112, 9, 500).slice(0, 2));
  if (d.valleyDirection) lines.unshift('第二章 · 失色河谷', '星界传送门 ' + d.valleyDirection);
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
