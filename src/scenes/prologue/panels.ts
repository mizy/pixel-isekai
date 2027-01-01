// 第一幕绘制展示：现代 key art、热点、对话、回放/转场与终章裂隙闪回
import {paintChapter} from '../../animation';
import type { Assets } from '../../assets';
import { COLOR, FONT_STACK, H, W } from '../../data';
import { drawFade, drawGlitch, drawPanel, drawText, wrapText } from '../../ui';
import { drawLegacyRoom } from './room';

export type HotspotId = 'phone' | 'note' | 'window' | 'canvas';

export interface HotspotView {
  readonly id: HotspotId;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly lx: number;
  readonly ly: number;
  readonly inset?: 'phone' | 'canvas';
}

export interface DialogueView {
  readonly speaker: string;
  readonly text: string;
  readonly visibleText: string;
  readonly complete: boolean;
}

export interface RectView {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** PrologueScene 渲染所需的只读快照；绘制模块不反向引用场景类 */
export interface ProloguePresentationView {
  readonly zoom: number;
  readonly cropX: number;
  readonly selectedIndex: number;
  readonly hotspots: readonly HotspotView[];
  readonly visited: Readonly<Record<HotspotId, boolean>>;
  readonly skipRect: RectView;
  readonly phase: 'explore' | 'recap' | 'transition';
  readonly dlg: DialogueView | null;
  readonly time: number;
  readonly introT: number;
  readonly canvasBeat: number;
  readonly strokeT: number;
  readonly figureT: number;
  readonly transT: number;
  readonly transDur: number;
  readonly transSkipped: boolean;
  readonly recapT: number;
  readonly recapDur: number;
  readonly x: number;
  readonly facing: 1 | -1;
  readonly walkT: number;
  readonly moving: boolean;
}

export function drawProloguePresentation(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  touch: boolean,
  height: number,
  view: ProloguePresentationView,
): void {
  const selected = view.hotspots[view.selectedIndex]!;
  ctx.save();
  ctx.translate(0, H / 2);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-view.cropX, -H / 2);
  const art = a.modern?.keyart ?? null;
  if (art) {
    drawModernBackdrop(ctx, art, view.time);
    paintChapter(ctx,a.actors,'modern_room_curtain','down','room_curtain_breeze',view.time,W/2,H,.5);
    if(view.canvasBeat===1&&view.strokeT<1.12)
      paintChapter(ctx,a.actors,'modern_room_touch','down','prologue_touch_candidate',view.strokeT,W/2,H,.5);
  }
  else {
    drawLegacyRoom(ctx, {
      time: view.time,
      visitedPhone: view.visited.phone,
      canvasBeat: view.canvasBeat,
      strokeT: view.strokeT,
      figureT: view.figureT,
      x: view.x,
      facing: view.facing,
      walkT: view.walkT,
      moving: view.moving,
    });
  }
  if (height > H && view.phase === 'explore' && !view.dlg && view.introT <= 0) {
    ctx.strokeStyle = '#ffde76';
    ctx.lineWidth = 2 / view.zoom;
    ctx.strokeRect(selected.x, selected.y, selected.w, selected.h);
  }
  ctx.restore();
  if (view.phase === 'transition') {
    drawTransition(ctx, view);
    return;
  }
  if (view.phase === 'recap') {
    drawRecap(ctx, a, touch, view);
    return;
  }
  if (height > H) {
    if (view.introT > 0) {
      ctx.fillStyle = 'rgba(4,6,18,.54)';
      ctx.fillRect(0, (H - height) / 2, W, height);
      drawText(ctx, '没画完的稿', W / 2, 76, 36, '#ffdf8b', 'center', 800);
      drawText(ctx, '凌晨两点 · 出租屋', W / 2, 134, 18, '#fff', 'center', 600);
      drawText(ctx, '轻触画面开始', W / 2, 184, 15, COLOR.cyan, 'center', 600);
    }
    return; // 物件名、对白与操作按钮交给竖屏触控层
  }
  // 热点描边 + 标签（A/D 切换、点击或 E 交互）
  if (!view.dlg && view.introT <= 0) drawHotspots(ctx, view, touch);
  // 跳过按钮
  drawPanel(ctx, a.panel, view.skipRect.x, view.skipRect.y, view.skipRect.w, view.skipRect.h, 0.94);
  drawText(
    ctx,
    touch ? '跳过看摘要 ▶' : '跳过看摘要 (S)',
    view.skipRect.x + view.skipRect.w / 2,
    view.skipRect.y + 5,
    10,
    COLOR.gold,
    'center',
    700,
    false,
  );
  // 章节角标
  if (view.introT <= 0) {
    ctx.fillStyle = 'rgba(8,9,22,0.72)';
    ctx.fillRect(8, 8, 206, 20);
    drawText(ctx, '第一幕 · 现代｜《没画完的稿》', 14, 13, 10, '#f2f4ff', 'left', 700, false);
  }
  // 底部提示条
  if (!view.dlg && view.introT <= 0) {
    ctx.fillStyle = 'rgba(8,9,22,0.88)';
    ctx.fillRect(0, 246, W, 24);
    ctx.fillStyle = 'rgba(240,199,90,0.35)';
    ctx.fillRect(0, 246, W, 1);
    drawText(
      ctx,
      touch
        ? '点击物件 · A/D 切换 · 交互键确认 · 右上角「跳过看摘要」'
        : 'A / D 或 ←/→ 选择 · E / 空格 / 点击 交互 · S 跳过看摘要',
      8,
      253,
      10,
      '#eef1ff',
      'left',
      600,
    );
  }
  // 对话 + 可选特写（手机消息 / 屏幕里的画）
  if (view.dlg) {
    const cur = view.dlg;
    const hp = view.hotspots.find(
      (h) => (cur.speaker === '手机' && h.id === 'phone') || (cur.speaker === '画布' && h.id === 'canvas'),
    );
    if (hp?.inset && a.modern) {
      const crop = hp.inset === 'phone' ? a.modern.phone : a.modern.canvas;
      if (crop) drawCloseup(ctx, a, crop, hp.inset === 'phone' ? '手机消息' : '屏幕里没画完的画');
    }
    drawDialogue(ctx, a, touch, view);
  }
  // 开场章节卡
  if (view.introT > 0) {
    const p = Math.min(1, (2.4 - view.introT) / 0.35) * Math.min(1, view.introT / 0.3);
    ctx.fillStyle = `rgba(5,6,16,${(0.8 * p).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = p;
    drawText(ctx, '第 一 幕 · 现 代', W / 2, 76, 16, COLOR.cyan, 'center', 700);
    drawText(ctx, '《没画完的稿》', W / 2, 100, 28, '#ffe89a', 'center', 800);
    drawText(ctx, '凌晨两点 · 出租屋 · 一稿未完成的像素画', W / 2, 140, 11, '#f0ecfa', 'center', 600);
    ctx.fillStyle = 'rgba(240,199,90,0.4)';
    ctx.fillRect(W / 2 - 90, 160, 180, 1);
    const pulse = 0.6 + 0.4 * Math.sin(view.time * 4);
    drawText(
      ctx,
      touch ? '点击屏幕开始 · 右上角跳过看摘要' : 'E / 空格 / Enter / 点击 开始 · S 跳过看摘要',
      W / 2,
      172,
      10,
      `rgba(214,238,255,${pulse.toFixed(2)})`,
      'center',
      600,
    );
    ctx.globalAlpha = 1;
  }
}

/** 高清 key art 铺满 480×270（高质量缩放，插画不用最近邻） */
function drawModernBackdrop(ctx: CanvasRenderingContext2D, art: HTMLImageElement, time: number): void {
  const nw = art.naturalWidth || 1920;
  const nh = art.naturalHeight || 1080;
  const scale = Math.max(W / nw, H / nh);
  const dw = nw * scale;
  const dh = nh * scale;
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(art, (W - dw) / 2, (H - dh) / 2, dw, dh);
  ctx.imageSmoothingEnabled = prevSmooth;
  // 轻微暗角 + 上下暗幕，保证清晰文字与热点标签可读
  const top = ctx.createLinearGradient(0, 0, 0, 40);
  top.addColorStop(0, 'rgba(4,6,18,0.55)');
  top.addColorStop(1, 'rgba(4,6,18,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, 40);
  const bot = ctx.createLinearGradient(0, 204, 0, H);
  bot.addColorStop(0, 'rgba(4,6,18,0)');
  bot.addColorStop(1, 'rgba(4,6,18,0.5)');
  ctx.fillStyle = bot;
  ctx.fillRect(0, 204, W, H - 204);
  // 暖灯呼吸光（画中台灯位置，随夜色微微闪烁）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const flick = 0.9 + 0.1 * Math.sin(time * 2.2);
  const g = ctx.createRadialGradient(300, 54, 4, 300, 54, 96);
  g.addColorStop(0, `rgba(255,196,110,${(0.14 * flick).toFixed(3)})`);
  g.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(200, 0, 200, 160);
  ctx.restore();
}

/** 热点描边 + 铭牌（选中项高亮跳动；已查看 ✓；未看脉冲） */
function drawHotspots(ctx: CanvasRenderingContext2D, view: ProloguePresentationView, touch: boolean): void {
  view.hotspots.forEach((hp, i) => {
    const selected = i === view.selectedIndex;
    const done = view.visited[hp.id];
    const pulse = 0.55 + 0.45 * Math.sin(view.time * 4 + i * 1.3);
    const col = selected ? '255,224,120' : done ? '150,200,220' : '127,231,255';
    // 热点边框（双线，四角略突出）
    ctx.strokeStyle = `rgba(${col},${(selected ? 0.9 : done ? 0.35 : 0.5 + 0.3 * pulse).toFixed(2)})`;
    ctx.lineWidth = selected ? 2 : 1;
    ctx.strokeRect(hp.x + 0.5, hp.y + 0.5, hp.w - 1, hp.h - 1);
    ctx.strokeStyle = `rgba(${col},${(selected ? 0.5 : 0.22).toFixed(2)})`;
    ctx.strokeRect(hp.x - 2.5, hp.y - 2.5, hp.w + 5, hp.h + 5);
    // 角标菱形
    const mx = hp.x + hp.w - 5;
    const my = hp.y + 5;
    ctx.fillStyle = `rgba(${col},${(selected ? 1 : 0.6 + 0.3 * pulse).toFixed(2)})`;
    ctx.fillRect(mx - 2, my - 2, 4, 4);
    // 铭牌
    const label = `${selected && !touch ? '▶ ' : ''}${done ? '✓ ' : ''}${hp.label}`;
    ctx.font = FONT_STACK.font(10, 700);
    const tw = ctx.measureText(label).width + 16;
    const lx = Math.max(4, Math.min(W - tw - 4, hp.lx - tw / 2));
    const ly = Math.max(2, Math.min(H - 52, hp.ly));
    ctx.fillStyle = selected ? 'rgba(34,26,10,0.92)' : 'rgba(10,11,26,0.86)';
    ctx.fillRect(Math.round(lx), Math.round(ly), Math.round(tw), 17);
    ctx.fillStyle = `rgba(${col},${selected ? 0.9 : 0.5})`;
    ctx.fillRect(Math.round(lx), Math.round(ly), Math.round(tw), 1);
    ctx.fillRect(Math.round(lx), Math.round(ly) + 16, Math.round(tw), 1);
    drawText(ctx, label, lx + 8, ly + 3, 10, selected ? '#fff2c0' : '#e6ecff', 'left', 700, false);
  });
  // 当前选中物件的脉冲提示
  const hp = view.hotspots[view.selectedIndex];
  if (hp) {
    const a = 0.25 + 0.2 * Math.sin(view.time * 5);
    ctx.fillStyle = `rgba(255,224,120,${a.toFixed(2)})`;
    ctx.fillRect(hp.x + 2, hp.y - 4, hp.w - 4, 2);
    ctx.fillRect(hp.x + 2, hp.y + hp.h + 2, hp.w - 4, 2);
  }
}

/** 对话期间的特写插图（手机消息 / 屏幕里的像素画） */
function drawCloseup(ctx: CanvasRenderingContext2D, a: Assets, img: HTMLImageElement, caption: string): void {
  const x = 304;
  const y = 26;
  const w = 166;
  const h = 140;
  drawPanel(ctx, a.panel, x, y, w, h, 1);
  const iw = img.naturalWidth || 1;
  const ih = img.naturalHeight || 1;
  const boxX = x + 6;
  const boxY = y + 18;
  const boxW = w - 12;
  const boxH = h - 24;
  const s = Math.min(boxW / iw, boxH / ih);
  const dw = iw * s;
  const dh = ih * s;
  ctx.fillStyle = 'rgba(6,8,20,0.9)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
  ctx.imageSmoothingEnabled = false;
  ctx.strokeStyle = 'rgba(240,199,90,0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(boxX + 0.5, boxY + 0.5, boxW - 1, boxH - 1);
  drawText(ctx, caption, x + w / 2, y + 4, 10, COLOR.gold, 'center', 700, false);
}

/** 跳过序章后的简短回放卡（补回关键信息，不丢因果） */
function drawRecap(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  touch: boolean,
  view: ProloguePresentationView,
): void {
  ctx.fillStyle = 'rgba(5,6,16,0.8)';
  ctx.fillRect(0, 0, W, H);
  const x = 54;
  const y = 26;
  const w = 372;
  const h = 218;
  drawPanel(ctx, a.panel, x, y, w, h);
  drawText(ctx, '序 章 · 回 放 卡', W / 2, y + 8, 15, COLOR.gold, 'center', 800);
  ctx.fillStyle = 'rgba(240,199,90,0.35)';
  ctx.fillRect(x + 20, y + 30, w - 40, 1);
  drawText(ctx, '《没画完的稿》——你只记得：', x + 18, y + 36, 11, COLOR.cyan, 'left', 700);
  const lines = [
    '凌晨两点的出租屋。编辑催你 9 点前定稿，房东催房租；妈妈问你钱够不够，你回：「够用，别担心。」',
    '桌上是那幅从少年时画到现在的像素草稿：晨星镇、星辉塔、蓝斗篷的小人——总差最后一笔。',
    '2:07，一滴不属于你的墨从星辉塔尖滑落，小人动了一下。你伸手碰向屏幕……',
  ];
  let ly = y + 56;
  for (const text of lines) {
    for (const l of wrapText(ctx, text, w - 36, 10, 600).slice(0, 3)) {
      drawText(ctx, l, x + 18, ly, 10, COLOR.text, 'left', 600);
      ly += 14;
    }
    ly += 3;
  }
  drawText(ctx, '（那幅画，之后会一直等你把它画完）', W / 2, y + h - 52, 10, '#ffe89a', 'center', 600);
  // 进度条 + 继续提示
  const p = Math.min(1, view.recapT / view.recapDur);
  ctx.fillStyle = 'rgba(60,68,105,0.8)';
  ctx.fillRect(x + 24, y + h - 16, w - 48, 3);
  ctx.fillStyle = COLOR.gold;
  ctx.fillRect(x + 24, y + h - 16, (w - 48) * p, 3);
  drawText(
    ctx,
    view.recapT <= 0.45 ? '请先阅读摘要' : touch ? '点击继续 · 也会自动继续' : 'E / 空格 / Enter / 点击继续 · 自动继续',
    W / 2,
    y + h - 34,
    10,
    COLOR.textDim,
    'center',
    500,
    false,
  );
}

function drawDialogue(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  touch: boolean,
  view: ProloguePresentationView,
): void {
  const line = view.dlg!;
  const x = 12;
  const y = 174;
  const w = 456;
  const h = 90;
  drawPanel(ctx, a.panel, x, y, w, h);
  drawText(ctx, line.speaker, x + 16, y + 8, 12, COLOR.gold, 'left', 700);
  const visible = line.visibleText;
  const lines = wrapText(ctx, line.text, w - 32, 12, 600);
  let ly = y + 26;
  let remaining = visible.length;
  for (const l of lines.slice(0, 4)) {
    const show = l.slice(0, Math.max(0, remaining));
    remaining -= l.length;
    drawText(ctx, show, x + 16, ly, 12, COLOR.text, 'left', 600);
    ly += 15;
  }
  const done = line.complete;
  if (done && Math.floor(view.time * 3) % 2 === 0) {
    drawText(ctx, '▼', x + w - 18, y + h - 20, 12, COLOR.gold, 'center', 700);
  }
  drawText(
    ctx,
    touch ? (done ? '点击 / 交互键 继续' : '点击 / 交互键 补全本句') : (done ? 'E / 空格 / Enter / 点击 继续' : 'E / 空格 / Enter / 点击 补全本句'),
    x + w - 12,
    y + 9,
    10,
    COLOR.textDim,
    'right',
    500,
    false,
  );
}

function drawTransition(ctx: CanvasRenderingContext2D, view: ProloguePresentationView): void {
  const p = view.transT / view.transDur;
  const t = view.transT;
  // 黑底 + 密集故障条纹
  ctx.fillStyle = '#06070f';
  ctx.fillRect(0, 0, W, H);
  const inten = Math.min(1, p * 2.2);
  drawGlitch(ctx, inten, t * 6);
  // 跳动的色块
  for (let i = 0; i < 26; i++) {
    const seed = Math.sin(i * 51.3 + Math.floor(t * 20) * 7.7);
    const bx = Math.floor((seed * 0.5 + 0.5) * W);
    const by = Math.floor(((Math.abs(seed * 3.3) % 1) * H + t * 140 * ((i % 3) + 1)) % H);
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(255,95,210,0.7)' : i % 3 === 1 ? 'rgba(127,231,255,0.7)' : 'rgba(255,255,255,0.5)';
    ctx.fillRect(bx, by, 3 + (i % 4) * 3, 2 + (i % 2) * 2);
  }
  // 480×270 是「取景框」：每页画布 96×96 格，世界是 4×4 页（384×384 格）
  const glitchOff = Math.floor(Math.sin(t * 47) * 4);
  const showBig = p < 0.72;
  if (showBig) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = FONT_STACK.font(40, 900);
    const flick = Math.floor(t * 14) % 5 === 0;
    ctx.fillStyle = 'rgba(255,95,210,0.85)';
    ctx.fillText('480×270', W / 2 + 3 + glitchOff, 82 + (flick ? 2 : 0));
    ctx.fillStyle = 'rgba(127,231,255,0.85)';
    ctx.fillText('480×270', W / 2 - 3 - glitchOff, 82);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('480×270', W / 2, 82 + (flick ? -2 : 0));
    ctx.restore();
    if (Math.floor(t * 9) % 2 === 0) {
      drawText(ctx, '取 景 框   ·   第 一 页   ·   晨 星 镇', W / 2, 134, 11, '#7fe7ff', 'center', 700);
    }
    drawText(
      ctx,
      '取景框 480×270 · 每页 96×96 格 · 4×4 页 = 384×384 格',
      W / 2,
      152,
      10,
      '#ffd98a',
      'center',
      600,
    );
    drawText(
      ctx,
      view.transSkipped ? '（已跳过序章 · 回放卡已补全）' : '画布正在把你吸进去……',
      W / 2,
      170,
      10,
      'rgba(236,240,255,0.9)',
      'center',
      600,
    );
  }
  if (p > 0.58) {
    drawFade(ctx, Math.min(1, (p - 0.58) / 0.3), '#04050c');
  }
}
