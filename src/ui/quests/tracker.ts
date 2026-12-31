import { plaque } from '../hud/vitals';
import type { HudData } from '../hud/view';
import { COLOR } from '../../data';
import { drawText, wrapText } from '../components/paint';

export function drawQuestTracker(ctx: CanvasRenderingContext2D, d: HudData) {
  if (!d.questTitle) return;
  const count = d.questProgress.split('主线')[0]?.match(/\d+\s*\/\s*\d+/)?.[0];
  const title = wrapText(ctx, d.questTitle, count ? 78 : 102, 10, 700)[0];
  plaque(ctx, 348, 116, 126, 24);
  drawText(ctx, title ?? d.questTitle, 355, 122, 10, COLOR.cyan, 'left', 700, false);
  if (count) drawText(ctx, count, 457, 122, 10, COLOR.gold, 'right', 700, false);
  drawText(ctx, '›', 467, 120, 13, COLOR.text, 'right', 700, false);
}

export function questDetails(d: HudData) {
  const rows = [...d.questLines, d.questProgress];
  if (d.sideGoal) rows.push('渡口支线 · ' + (d.sideShared ? '与主线同一墨锚' : d.sideHint || '可选'), d.sideGoal);
  if (d.knownPoi) rows.push('可选待访 ' + d.knownPoi.count + ' 处', d.knownPoi.name, d.knownPoi.direction);
  if (d.valleyDirection) rows.push('第二章 星门 ' + d.valleyDirection);
  return rows.filter(Boolean);
}
