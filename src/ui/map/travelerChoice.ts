import type { Assets } from '../../assets';
import { COLOR, H, W } from '../../data';
import { drawInnerBox, drawPanel, drawText } from '../components/paint';

export type TravelerChoiceView = Readonly<{ potions: number; message: string }>;
const HELP = Object.freeze({ x: 56, y: 76, w: 368, h: 57 });
const DIRECT = Object.freeze({ x: 56, y: 140, w: 368, h: 57 });
const LATER = Object.freeze({ x: 56, y: 207, w: 368, h: 54 });
function inside(p: {x: number; y: number}, r: {x: number; y: number; w: number; h: number}) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}
export function travelerChoiceIntent(pressed: (key: string) => boolean, click: {x: number; y: number} | null) {
  if (pressed('escape') || (click && inside(click, LATER))) return 'later';
  if (pressed('1') || (click && inside(click, HELP))) return 'help';
  if (pressed('2') || (click && inside(click, DIRECT))) return 'direct';
  return null;
}
export function drawTravelerChoice(ctx: CanvasRenderingContext2D, a: Assets, view: TravelerChoiceView, touch: boolean) {
  ctx.fillStyle = 'rgba(5,7,18,0.68)';ctx.fillRect(0, 0, W, H);
  drawPanel(ctx, a.panel, 34, 8, 412, 258);
  drawText(ctx, '林中岔路 · 旅人的请求', W/2, 18, 16, COLOR.gold, 'center', 800);
  drawText(ctx, '受伤的旅人在夜色中犹豫。你怎么做？', W/2, 41, 11, COLOR.text, 'center');
  drawText(ctx, '已有回复药水 ×' + view.potions + ' · 选择后保存，不可重选', W/2, 56, 10, COLOR.textDim, 'center');
  const helpColor = view.potions > 0 ? '#a7e888' : '#8994ad';
  drawInnerBox(ctx, HELP.x, HELP.y, HELP.w, HELP.h, 0.85);
  ctx.strokeStyle = helpColor; ctx.strokeRect(HELP.x, HELP.y, HELP.w, HELP.h);
  drawText(ctx, (touch ? '' : '[1] ') + '分他一瓶药，彼此照应', HELP.x + 12, HELP.y + 6, 13, helpColor, 'left', 800);
  drawText(ctx, '消耗回复药水 ×1；旅人留下照应路人', HELP.x + 12, HELP.y + 25, 10, COLOR.text);
  drawText(ctx, '之后可回来免费补满生命与魔力一次', HELP.x + 12, HELP.y + 40, 10, COLOR.textDim);
  drawInnerBox(ctx, DIRECT.x, DIRECT.y, DIRECT.w, DIRECT.h, 0.8);
  ctx.strokeStyle = '#8abfe3';ctx.strokeRect(DIRECT.x, DIRECT.y, DIRECT.w, DIRECT.h);
  drawText(ctx, (touch ? '' : '[2] ') + '指出回镇方向，保留药水', DIRECT.x + 12, DIRECT.y + 6, 13, '#b6dcff', 'left', 800);
  drawText(ctx, '旅人循官道离开，原地留下路标', DIRECT.x + 12, DIRECT.y + 25, 10, COLOR.text);
  drawText(ctx, '不花道具，但没有之后的补给', DIRECT.x + 12, DIRECT.y + 40, 10, COLOR.textDim);
  drawInnerBox(ctx, LATER.x, LATER.y, LATER.w, LATER.h, 0.75);
  drawText(ctx, '暂不决定' + (touch ? '' : ' [Esc]'), W/2, LATER.y + 8, 12, COLOR.text, 'center');
  drawText(ctx, view.message || '离开后仍可回来选择', W/2, LATER.y + 30, 10, view.message ? '#ffbe90' : COLOR.textDim, 'center');
}
