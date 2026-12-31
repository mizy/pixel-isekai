import { paintFerryman } from '../components/ferryman';
import { paintCat } from '../components/cat';
import { drawActor } from '../../animation';
import type { Assets } from '../../assets';
import { CAST_CELL, drawHdPortrait, drawPortrait, portraitHdImage } from '../../assets';
import type { DialogueState } from '../../data';
import { COLOR } from '../../data';
import { drawCastPortrait, drawInnerBox, drawPanel, drawText, textWidth, wrapText } from '../components/paint';

// ---------- 对话框（80×80 高清头像 + 12px 正文） ----------
export function drawDialogue(ctx: CanvasRenderingContext2D, a: Assets, dlg: DialogueState, time: number, touch = false, playback: 'manual'|'auto'='manual'): void {
  const line = dlg.lines[dlg.index];
  if (!line) return;
  const x = 8;
  const y = 174;
  const w = 464;
  const tall = touch && ctx.canvas?.height > ctx.canvas?.width * 1.35;
  const h = tall ? 140 : 90;
  drawPanel(ctx, a.panel, x, y, w, h);
  // 角色走统一图集，场景头像仍取原独立资源。
  const ax = x + 8;
  const ay = y + 8;
  drawInnerBox(ctx, ax - 3, ay - 3, 86, 86, 0.88);
  ctx.fillStyle = 'rgba(34,42,84,0.92)';
  ctx.fillRect(ax - 1, ay - 1, 82, 82);
  const glow = ctx.createLinearGradient(0, ay, 0, ay + 80);
  glow.addColorStop(0, 'rgba(127,231,255,0.22)');
  glow.addColorStop(1, 'rgba(26,28,51,0.05)');
  ctx.fillStyle = glow;
  ctx.fillRect(ax, ay, 80, 80);
  const hd = portraitHdImage(a, line.portrait);
  const cell = CAST_CELL[line.portrait];
  // HD 头肩半身像优先；缺图时退回 cast 全身格，再退回程序化/旧小表。
  if(line.speaker==='窗台上的小满'){
    ctx.save();
    ctx.translate(ax+42,ay+64);
    ctx.scale(4,4);
    paintCat(ctx,0,0,time);
    ctx.restore();
  } else if(line.speaker==='摆渡人'){
    ctx.save();ctx.translate(ax+40,ay+71);ctx.scale(2.4,2.4);paintFerryman(ctx,0,0);ctx.restore();
  } else if (hd) {
    drawHdPortrait(ctx, hd, ax, ay, 80);
  } else if (a.cast && cell !== undefined) {
    drawCastPortrait(ctx, a.cast, cell, ax, ay, 80);
  } else {
    // 图集不可用时沿用同一角色的像素造型。
    ctx.imageSmoothingEnabled = false;
    if (cell !== undefined)
      drawActor(ctx, cell, ax + 40, ay + 75, { sheets: a.actors, dir: 'down', time, phase: 0, stride: 0, moving: false }, 2.25);
    else drawPortrait(ctx, a.portraits, line.portrait % 16, ax + 12, ay + 12, 56);
  }
  ctx.strokeStyle = COLOR.gold;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ax - 2.5, ay - 2.5, 84, 84);

  // 名牌（头像右侧上方，不遮挡头像）
  const nw = Math.max(78, textWidth(ctx, line.speaker, 12, 700) + 26);
  drawPanel(ctx, a.panel, x + 100, y - 10, nw, 24);
  drawText(ctx, line.speaker, x + 100 + nw / 2, y - 4, 12, COLOR.gold, 'center', 700);

  // 竖屏对白加大字号，长句按面板高度折行。
  const textX = x + 100;
  const maxW = w - 100 - 16;
  let fs = tall ? 18 : 12;
  let lh = tall ? 23 : 16;
  let wrapped = wrapText(ctx, line.text, maxW, fs, 600);
  if (wrapped.length > (tall ? 5 : 4)) {
    fs = 11;
    lh = 14;
    wrapped = wrapText(ctx, line.text, maxW, fs, 600);
  }
  const maxLines = Math.floor((h - 15) / lh);
  const shownLines = wrapped.slice(0, maxLines);
  const visible = line.text.slice(0, Math.floor(dlg.charT * 36));
  let ly = y + 20;
  let remaining = visible.length;
  for (const l of shownLines) {
    const show = l.slice(0, Math.max(0, remaining));
    remaining -= l.length;
    drawText(ctx, show, textX, ly, fs, COLOR.text, 'left', 600);
    ly += lh;
  }
  if(playback==='auto'){
    drawText(ctx,'自动播放',x+w-12,y+7,10,COLOR.textDim,'right',500);
    return;
  }
  // 继续指示
  const done = visible.length >= line.text.length;
  if (done && Math.floor(time * 3) % 2 === 0) {
    drawText(ctx, '▼', x + w - 18, y + h - 20, 12, COLOR.gold, 'center', 700);
  }
  drawText(ctx, touch ? '点击屏幕继续' : 'E / 空格 继续 · Esc 补全本句', x + w - 12, y + 7, 10, COLOR.textDim, 'right', 500);
}

/** 键盘推进优先，只有没有推进键时才向输入层取点击。 */
export function dialogueIntent(pressed: (key: string) => boolean, clicked: () => boolean) {
  if (pressed('e') || pressed('space') || pressed('enter') || clicked()) return 'next';
  return pressed('escape') ? 'complete' : 'wait';
}
