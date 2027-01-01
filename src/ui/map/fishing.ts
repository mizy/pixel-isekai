import type { Assets } from '../../assets';
import { COLOR, W, H } from '../../data';
import { drawInnerBox, drawPanel, drawText } from '../components/paint';

export type FishingView = Readonly<{
  name: string;
  first: boolean;
  phase: 'waiting' | 'bite' | 'early' | 'late' | 'caught';
  progress: number;
  biteAt: number;
}>;
const REEL = Object.freeze({ x: 70, y: 187, w: 210, h: 54 });
const LEAVE = Object.freeze({ x: 286, y: 187, w: 124, h: 54 });
function inside(p: {x: number; y: number}, r: {x: number; y: number; w: number; h: number}): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}
export function fishingIntent(pressed: (key: string) => boolean, click: {x: number; y: number} | null) {
  if (pressed('escape') || (click && inside(click, LEAVE))) return 'leave';
  if (pressed('e') || pressed('enter') || pressed('space') || (click && inside(click, REEL))) return 'reel';
  return null;
}

export function drawFishing(ctx: CanvasRenderingContext2D, a: Assets, view: FishingView, touch: boolean): void {
  const miss = view.phase === 'early' || view.phase === 'late';
  const bite = view.phase === 'bite';
  ctx.fillStyle = 'rgba(5,7,18,0.72)';
  ctx.fillRect(0, 0, W, H);
  drawPanel(ctx, a.panel, 48, 16, 384, 246);
  drawText(ctx, view.name, W / 2, 34, 17, COLOR.gold, 'center', 800);
  drawText(ctx, '观察水面 · 看到咬钩再收竿', W / 2, 57, 11, COLOR.text, 'center');
  drawText(ctx, view.first ? '首次：月光草 ×1 + 铜币 ×2' : '再次：月光草 ×1（首次铜币已领取）', W / 2, 70, 9, COLOR.textDim, 'center');
  // Simple pixel-art float over the moonlit ripples; the explicit state label
  // means no reliance on color or animation alone.
  drawInnerBox(ctx, 70, 83, 340, 53);
  ctx.fillStyle = '#234d68'; ctx.fillRect(71, 89, 338, 46);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = '#397c95';
    ctx.fillRect(82 + i * 67, 111 + (i % 2) * 10, 40, 2);
  }
  const floatY = bite ? 109 : 95;
  ctx.fillStyle = '#f8e5aa'; ctx.fillRect(239, floatY - 5, 2, 15);
  ctx.fillStyle = '#ed7f72'; ctx.fillRect(235, floatY, 10, 5);
  ctx.fillStyle = '#fff4cf'; ctx.fillRect(237, floatY + 5, 6, 4);
  if (bite) {
    ctx.strokeStyle = '#a8eaff'; ctx.lineWidth = 1;
    ctx.strokeRect(224, 106, 32, 13);
    ctx.strokeRect(214, 103, 52, 19);
  }
  const words = view.phase === 'early' ? '太早收竿了 · 没有消耗' :
    view.phase === 'late' ? '鱼漂安静了 · 没有消耗' :
    bite ? '咬钩了！现在收竿' : '鱼漂平静，稍等片刻…';
  drawText(ctx, words, W / 2, 143, 14, bite ? '#a7e888' : COLOR.text, 'center', 800);
  const bx = 74, bw = 332, by = 168;
  ctx.fillStyle = '#29334d'; ctx.fillRect(bx, by, bw, 13);
  ctx.fillStyle = '#3f795f'; ctx.fillRect(bx + bw * view.biteAt, by, bw * (1 - view.biteAt), 13);
  ctx.fillStyle = '#fff3bd'; ctx.fillRect(bx + Math.min(bw - 3, bw * view.progress), by - 2, 3, 17);
  drawInnerBox(ctx, REEL.x, REEL.y, REEL.w, REEL.h, bite || miss ? 0.94 : 0.72);
  ctx.strokeStyle = bite || miss ? '#a7e888' : '#7da4bf'; ctx.strokeRect(REEL.x, REEL.y, REEL.w, REEL.h);
  drawText(ctx, (miss ? '再试一次' : '收竿') + (touch ? '' : ' [E]'), REEL.x + REEL.w / 2, REEL.y + 20, 13, COLOR.text, 'center', 700);
  drawInnerBox(ctx, LEAVE.x, LEAVE.y, LEAVE.w, LEAVE.h, 0.72);
  drawText(ctx, '离开' + (touch ? '' : ' [Esc]'), LEAVE.x + LEAVE.w / 2, LEAVE.y + 20, 13, COLOR.text, 'center', 700);
  drawText(ctx, '仅成功后本钓点冷却 2 游戏小时', W / 2, 244, 9, COLOR.textDim, 'center');
}
