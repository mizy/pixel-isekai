// 统一的像素 UI 层：全部绘制在 480×270 逻辑画布上，随画布整数放大。
import type { Assets } from './assets';
import { drawEntitySprite, drawIcon, drawPortrait } from './assets';
import { COLOR, FONT_STACK, H, TITLE, VERSION, W } from './config';
import type { DialogueState, Toast } from './types';

export interface UiMarker {
  x: number;
  y: number;
  color: string;
  size?: number;
  blink?: boolean;
}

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

export interface HudData {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  exp: number;
  expNext: number;
  level: number;
  clockLabel: string;
  regionName: string;
  questTitle: string;
  questLines: string[];
  questProgress: string;
  herbs: number;
  prompt: string | null;
  minimap: HTMLCanvasElement;
  playerX: number;
  playerY: number;
  worldSize: number;
  markers: UiMarker[];
  /** 仅探索态（play）显示底部按键条；其他界面/覆盖层不绘制（避免压住对话框） */
  showKeybar: boolean;
  keybarAlpha: number;
  guide: QuestGuide | null;
  /** 第三幕：墨 / 已占据点 / 夜潮提示 */
  ink: number;
  captured: number;
  strongholdTotal: number;
  territoryLine: string;
  tideLine: string;
  tideAlert: boolean;
  strongholdLine: string;
  /** 是否在触屏模式（底栏 / 提示文案用） */
  touch?: boolean;
}

export interface InventorySkillRow {
  name: string;
  icon: number;
  cost: string;
  desc: string;
  locked?: boolean;
  rank: number;
  maxRank: number;
  /** 当前可加点（技能点足够、已解锁、未满级） */
  canUpgrade?: boolean;
}

export interface InventoryView {
  tab: number;
  items: { name: string; icon: number; count: number; desc: string }[];
  skills: InventorySkillRow[];
  equips: { slot: string; name: string; icon: number; desc: string; equipped?: boolean }[];
  stats: { label: string; value: string }[];
  readHint: string | null;
  skillPoints: number;
  skillSel: number;
  skillMsg: string | null;
  touch?: boolean;
}

export interface TitleMenuItem {
  label: string;
  sub?: string;
  disabled?: boolean;
}

export interface TitleMenuView {
  sel: number;
  items: TitleMenuItem[];
}

export interface SlotsView {
  mode: 'new' | 'manage';
  slots: { summary: string | null }[];
  sel: number;
  /** 二次确认：kind=delete 删除；overwrite 覆盖并开始 */
  confirm: { kind: 'delete' | 'overwrite'; slot: number; sel: number } | null;
  msg: string;
  touch: boolean;
}

export interface AnchorView {
  name: string;
  blurb: string;
  captured: boolean;
  ink: number;
  guardsLeft: number;
  guardTotal: number;
  cost: number;
  stability: number;
  maxStability: number;
  anchorLevel: number;
  canUpgrade: boolean;
  canRepair: boolean;
  supplyWaitSec: number;
  rows: { key: string; label: string; cost: string; disabled: boolean }[];
  msg: string;
  touch: boolean;
}

export interface EndingView {
  level: number;
  captured: number;
  totalKills: number;
  tidesDefended: number;
  tidesFailed: number;
  playTime: string;
  sel: number;
  touch: boolean;
}

export interface DungeonHudView {
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  exp: number;
  expNext: number;
  level: number;
  regionName: string;
  roomName: string;
  prompt: string | null;
  showKeybar: boolean;
  keybarAlpha: number;
  boss: { name: string; hp: number; maxHp: number; phase: number } | null;
  touch: boolean;
}

/** 标题菜单与存档面板的点击热区（game.ts 的点击判定共用同一组常量） */
export const TITLE_UI = { x: 140, y: 112, w: 200, h: 24, gap: 3 } as const;
export const SLOTS_UI = {
  px: 48,
  py: 22,
  pw: 384,
  ph: 226,
  cardX: 62,
  cardY0: 56,
  cardStep: 38,
  cardW: 356,
  cardH: 32,
  mainBtnX: 312,
  delBtnX: 372,
  mainBtnW: 56,
  delBtnW: 40,
  btnH: 20,
  btnOffY: 6,
  footX: [70, 186, 302],
  footY: 196,
  footW: 108,
  footH: 24,
  confirmW: 264,
  confirmH: 108,
  confirmBtnX: 20,
  confirmBtnW: 108,
  confirmBtnY: 58,
  confirmBtnH: 22,
  confirmBtnGap: 8,
} as const;
export const ANCHOR_UI = {
  px: 100,
  py: 44,
  pw: 280,
  ph: 182,
  rowX: 116,
  rowY0: 124,
  rowStep: 26,
  rowW: 248,
  rowH: 22,
} as const;
export const ENDING_UI = { btnY: 226, btnH: 24, btnW: 132, btnGap: 14 } as const;

export interface PauseView {
  sel: number;
  clockLabel: string;
  regionName: string;
  audioOn: boolean;
  /** null = 正常暂停菜单；0 = 取消，1 = 确认返回标题 */
  confirm: number | null;
  /** 触屏模式：底部提示改为摇杆/按键文案 */
  touch?: boolean;
}

export interface ShopView {
  npcName: string;
  line: string;
  coin: number;
  potion: number;
  gel: number;
  ear: number;
  herb: number;
  msg: string;
  /** 触屏模式：隐藏数字键标记，提示改为点击行交易 */
  touch?: boolean;
}

export interface BannerView {
  title: string;
  sub: string;
  alpha: number;
}

// ---------- 9-slice 面板 ----------
export function drawPanel(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, alpha = 1): void {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.imageSmoothingEnabled = false;
  const b = 8;
  const s = 24;
  const cw = Math.max(0, w - b * 2);
  const ch = Math.max(0, h - b * 2);
  // 四角
  ctx.drawImage(img, 0, 0, b, b, x, y, b, b);
  ctx.drawImage(img, s - b, 0, b, b, x + w - b, y, b, b);
  ctx.drawImage(img, 0, s - b, b, b, x, y + h - b, b, b);
  ctx.drawImage(img, s - b, s - b, b, b, x + w - b, y + h - b, b, b);
  // 四边
  if (cw > 0) {
    ctx.drawImage(img, b, 0, s - b * 2, b, x + b, y, cw, b);
    ctx.drawImage(img, b, s - b, s - b * 2, b, x + b, y + h - b, cw, b);
  }
  if (ch > 0) {
    ctx.drawImage(img, 0, b, b, s - b * 2, x, y + b, b, ch);
    ctx.drawImage(img, s - b, b, b, s - b * 2, x + w - b, y + b, b, ch);
  }
  // 中心
  if (cw > 0 && ch > 0) ctx.drawImage(img, b, b, s - b * 2, s - b * 2, x + b, y + b, cw, ch);
  ctx.globalAlpha = prev;
}

export function drawInnerBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha = 0.55): void {
  ctx.fillStyle = `rgba(8,9,22,${alpha})`;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(127,231,255,0.12)';
  ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x, y + h - 1, w, 1);
}

// ---------- 文本 ----------
export function drawText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  size = 10,
  color: string = COLOR.text,
  align: 'left' | 'center' | 'right' = 'left',
  weight = 600,
  outline = true
): void {
  ctx.font = FONT_STACK.font(size, weight);
  ctx.textBaseline = 'top';
  ctx.textAlign = align;
  x = Math.round(x);
  y = Math.round(y);
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, Math.round(size / 4));
    ctx.strokeStyle = 'rgba(7,8,18,0.92)';
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.textAlign = 'left';
}

export function wrapText(ctx: CanvasRenderingContext2D, str: string, maxW: number, size: number, weight = 500): string[] {
  ctx.font = FONT_STACK.font(size, weight);
  const lines: string[] = [];
  let cur = '';
  for (const ch of str) {
    if (ch === '\n') {
      lines.push(cur);
      cur = '';
      continue;
    }
    const test = cur + ch;
    if (ctx.measureText(test).width > maxW && cur.length > 0) {
      lines.push(cur);
      cur = ch;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function textWidth(ctx: CanvasRenderingContext2D, str: string, size: number, weight = 600): number {
  ctx.font = FONT_STACK.font(size, weight);
  return ctx.measureText(str).width;
}

// ---------- 进度条 ----------
export function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  c1: string,
  c2: string,
  label: string,
  markerEvery = 0
): void {
  const r = Math.max(0, Math.min(1, ratio));
  ctx.fillStyle = '#0b0c1a';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#2c3052';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1a1c33';
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  const fw = Math.round((w - 2) * r);
  if (fw > 0) {
    ctx.fillStyle = c2;
    ctx.fillRect(x + 1, y + 1, fw, h - 2);
    ctx.fillStyle = c1;
    ctx.fillRect(x + 1, y + 1, fw, Math.max(1, Math.floor((h - 2) / 2)));
  }
  if (markerEvery > 0) {
    ctx.fillStyle = 'rgba(6,7,16,0.55)';
    for (let mx = markerEvery; mx < w; mx += markerEvery) ctx.fillRect(x + mx, y + 1, 1, h - 2);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(x, y, w, 1);
  drawText(ctx, label, x + 4, y + Math.max(0, Math.floor((h - 9) / 2) - 1), 8, '#ffffff', 'left', 700);
}

/** 程序化绘制的「墨」图标（16x16，无独立素材文件） */
export function drawInkIcon(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  const s = scale;
  x = Math.round(x);
  y = Math.round(y);
  // 底
  ctx.fillStyle = '#141628';
  ctx.fillRect(x, y, 16 * s, 16 * s);
  ctx.fillStyle = '#2b2f52';
  ctx.fillRect(x, y, 16 * s, 1 * s);
  ctx.fillStyle = '#0c0d1a';
  ctx.fillRect(x, y + 15 * s, 16 * s, 1 * s);
  // 墨滴（深靛 + 蓝紫高光）
  ctx.fillStyle = '#1b1f4a';
  ctx.fillRect(x + 6 * s, y + 2 * s, 4 * s, 3 * s);
  ctx.fillRect(x + 4 * s, y + 5 * s, 8 * s, 3 * s);
  ctx.fillRect(x + 3 * s, y + 8 * s, 10 * s, 5 * s);
  ctx.fillRect(x + 5 * s, y + 13 * s, 6 * s, 1 * s);
  ctx.fillStyle = '#3b47a0';
  ctx.fillRect(x + 5 * s, y + 6 * s, 4 * s, 2 * s);
  ctx.fillRect(x + 4 * s, y + 8 * s, 5 * s, 3 * s);
  ctx.fillStyle = '#7a6cff';
  ctx.fillRect(x + 5 * s, y + 6 * s, 2 * s, 2 * s);
  ctx.fillRect(x + 4 * s, y + 9 * s, 2 * s, 2 * s);
  ctx.fillStyle = '#dff6ff';
  ctx.fillRect(x + 5 * s, y + 6 * s, 1 * s, 1 * s);
  ctx.fillStyle = '#ff7ad9';
  ctx.fillRect(x + 11 * s, y + 11 * s, 2 * s, 2 * s);
  ctx.fillRect(x + 2 * s, y + 12 * s, 1 * s, 1 * s);
}

export function drawItemIcon(ctx: CanvasRenderingContext2D, icons: HTMLImageElement, index: number, x: number, y: number): void {
  if (index === 100) drawInkIcon(ctx, x, y);
  else drawIcon(ctx, icons, index, x, y);
}

// ---------- HUD ----------
export function drawHud(ctx: CanvasRenderingContext2D, a: Assets, d: HudData, time: number): void {
  // 状态面板（左上）
  drawPanel(ctx, a.panel, 6, 6, 162, 60);
  // 等级牌（等级 = 觉醒度）
  drawInnerBox(ctx, 13, 13, 28, 34, 0.5);
  drawText(ctx, '觉醒', 27, 15, 8, COLOR.gold, 'center', 700);
  drawText(ctx, String(d.level), 27, 27, 15, '#ffffff', 'center', 800);
  // 生命 / 魔力 / 经验
  drawIcon(ctx, a.icons, 0, 46, 11);
  drawBar(ctx, 64, 13, 96, 10, d.hp / d.maxHp, '#ff8b92', '#c93345', `HP ${d.hp}/${d.maxHp}`, 10);
  drawIcon(ctx, a.icons, 1, 46, 24);
  drawBar(ctx, 64, 26, 96, 10, d.mp / d.maxMp, '#9be6ff', '#3b7fd4', `MP ${d.mp}/${d.maxMp}`, 10);
  drawIcon(ctx, a.icons, 2, 47, 39);
  drawBar(ctx, 64, 40, 96, 7, d.exp / d.expNext, '#ffe89a', '#d09a3a', `EXP ${d.exp}/${d.expNext}`);

  // 地盘面板（左上，状态面板下方）：已占据点 / 墨 / 下一夜潮 / 稳定度
  drawPanel(ctx, a.panel, 6, 70, 162, 38);
  ctx.fillStyle = d.tideAlert ? '#ff6b6b' : '#3b47a0';
  ctx.fillRect(13, 79, 5, 5);
  ctx.fillStyle = d.tideAlert ? '#ffd0d0' : '#9fa8ff';
  ctx.fillRect(14, 80, 2, 2);
  drawText(ctx, d.territoryLine, 23, 76, 8, COLOR.gold, 'left', 700, false);
  if (d.tideAlert) {
    const blink = Math.floor(time * 4) % 2 === 0;
    ctx.fillStyle = blink ? 'rgba(255,107,107,0.22)' : 'rgba(255,107,107,0.08)';
    ctx.fillRect(10, 86, 154, 10);
  }
  drawText(ctx, d.tideLine, 12, 87, 8, d.tideAlert ? '#ffb3b3' : COLOR.text, 'left', d.tideAlert ? 700 : 500, false);
  drawText(ctx, d.strongholdLine, 12, 98, 8, COLOR.textDim, 'left', 500, false);

  // 小地图（右上）
  drawPanel(ctx, a.panel, 370, 6, 104, 124);
  drawText(ctx, d.regionName, 376, 12, 9, COLOR.gold, 'left', 700);
  drawText(ctx, d.clockLabel, 468, 13, 8, COLOR.textDim, 'right', 600);
  const mx = 379;
  const my = 26;
  const ms = 86;
  ctx.fillStyle = '#0a0b16';
  ctx.fillRect(mx - 1, my - 1, ms + 2, ms + 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(d.minimap, mx, my, ms, ms);
  ctx.fillStyle = 'rgba(6,7,16,0.25)';
  for (let i = 0; i < ms; i += 8) {
    ctx.fillRect(mx + i, my, 1, ms);
    ctx.fillRect(mx, my + i, ms, 1);
  }
  const sc = ms / d.worldSize;
  for (const m of d.markers) {
    // 任务点不再熄灭：改为 3→5px 的亮度/尺寸脉冲 + 黑色外描边，任何一帧都可见
    const base = m.size ?? 3;
    const grow = m.blink ? Math.round((Math.sin(time * 5) * 0.5 + 0.5) * 2) : 0;
    const sz = base + grow;
    const cx = Math.round(mx + m.x * sc) - Math.floor(sz / 2);
    const cy = Math.round(my + m.y * sc) - Math.floor(sz / 2);
    ctx.fillStyle = '#070812';
    ctx.fillRect(cx - 2, cy - 2, sz + 4, sz + 4);
    if (m.blink) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(cx - 1, cy - 1, sz + 2, sz + 2);
    }
    ctx.fillStyle = m.color;
    ctx.fillRect(cx, cy, sz, sz);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(cx, cy, Math.min(2, sz), Math.min(2, sz));
  }
  // 玩家点（白边 + 青色中心，常亮）
  const ppx = Math.round(mx + d.playerX * sc);
  const ppy = Math.round(my + d.playerY * sc);
  ctx.fillStyle = '#070812';
  ctx.fillRect(ppx - 3, ppy - 3, 7, 7);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ppx - 2, ppy - 2, 5, 5);
  ctx.fillStyle = COLOR.cyan;
  ctx.fillRect(ppx - 1, ppy - 1, 3, 3);

  // 任务追踪
  drawPanel(ctx, a.panel, 370, 134, 104, 96);
  drawText(ctx, '任务追踪', 376, 140, 9, COLOR.gold, 'left', 700);
  ctx.fillStyle = 'rgba(240,199,90,0.3)';
  ctx.fillRect(376, 152, 92, 1);
  drawText(ctx, d.questTitle, 376, 156, 9, COLOR.cyan, 'left', 700);
  let qy = 169;
  for (const line of d.questLines.slice(0, 2)) {
    ctx.font = FONT_STACK.font(8, 500);
    const wrapped = wrapText(ctx, line, 92, 8, 500);
    for (const wl of wrapped.slice(0, 2)) {
      drawText(ctx, wl, 376, qy, 8, COLOR.text, 'left', 500);
      qy += 10;
    }
  }
  drawText(ctx, d.questProgress, 376, Math.max(qy + 1, 214), 8, COLOR.gold, 'left', 700);

  // 交互提示
  if (d.prompt) {
    const tw = textWidth(ctx, d.prompt, 10, 700);
    const pw = tw + 28;
    drawPanel(ctx, a.panel, W / 2 - pw / 2, 203, pw, 26);
    drawText(ctx, d.prompt, W / 2, 210, 10, '#ffffff', 'center', 700);
  }

  // 底部按键提示：仅探索态显示；半透明深色底条保证在亮石砖/灯光上也可读
  if (d.showKeybar && d.keybarAlpha > 0.02) {
    const ka = Math.max(0, Math.min(1, d.keybarAlpha));
    ctx.globalAlpha = ka;
    ctx.fillStyle = 'rgba(8,9,22,0.8)';
    ctx.fillRect(0, 250, W, 20);
    ctx.fillStyle = 'rgba(240,199,90,0.35)';
    ctx.fillRect(0, 250, W, 1);
    drawText(
      ctx,
      d.touch
        ? '摇杆移动 · 挥剑 J · 火球 K · 改写 L · 药水 H · 交互 E · 行囊 B · 暂停 Esc'
        : 'WASD 移动 · Shift 疾行 · J 斩 K 火 L 改写 · H 药水 · E 交互 · B 行囊 · Esc 暂停',
      6,
      256,
      8,
      '#e9edff',
      'left',
      600
    );
    ctx.globalAlpha = 1;
  }
}

// ---------- 任务方向指引（屏幕内标记 / 边缘箭头 + 距离） ----------
export function drawQuestGuide(ctx: CanvasRenderingContext2D, g: QuestGuide, time: number): void {
  const pulse = 0.75 + 0.25 * Math.sin(time * 6);
  if (g.onScreen) {
    const x = Math.round(g.sx);
    const y = Math.round(g.sy - 48 + Math.round(Math.sin(time * 5) * 2));
    if (Math.hypot(g.sx - W / 2, g.sy - H / 2) < 26) return;
    ctx.fillStyle = '#0b0c1a';
    ctx.fillRect(x - 6, y - 2, 12, 6);
    ctx.fillRect(x - 4, y + 4, 8, 2);
    ctx.fillRect(x - 2, y + 6, 4, 2);
    ctx.fillStyle = '#ffd45a';
    ctx.fillRect(x - 4, y, 8, 4);
    ctx.fillRect(x - 3, y + 4, 6, 2);
    ctx.fillRect(x - 1, y + 6, 2, 1);
    if (g.distTiles > 2) {
      drawText(ctx, `${g.distTiles} 格`, x, y - 13, 8, '#ffe89a', 'center', 700);
    }
    return;
  }
  // 安全区：避开左上状态/地盘面板、右侧小地图/任务栏、底部交互提示与按键条
  const x0 = 18;
  const x1 = W - 122;
  const y0 = 114;
  const y1 = H - 78;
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
  const label = `任务目标 ${g.distTiles} 格`;
  const tw = textWidth(ctx, label, 8, 700) + 10;
  const inward = -30;
  const lx = Math.max(6, Math.min(W - tw - 6, Math.round(ex + Math.cos(g.angle) * inward - tw / 2)));
  const ly = Math.max(y0 - 10, Math.min(y1 - 8, Math.round(ey + Math.sin(g.angle) * inward - 7)));
  ctx.fillStyle = 'rgba(10,11,26,0.8)';
  ctx.fillRect(lx, ly, tw, 13);
  ctx.fillStyle = 'rgba(240,199,90,0.6)';
  ctx.fillRect(lx, ly, tw, 1);
  drawText(ctx, label, lx + tw / 2, ly + 3, 8, '#ffe89a', 'center', 700, false);
}

// ---------- 提示消息 ----------
export function drawToasts(ctx: CanvasRenderingContext2D, toasts: Toast[]): void {
  let y = 184;
  for (let i = toasts.length - 1; i >= 0; i--) {
    const t = toasts[i]!;
    const a = Math.min(1, t.t / 0.35);
    const tw = textWidth(ctx, t.text, 9, 600);
    const w = tw + 20;
    const x = W / 2 - w / 2;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,11,26,0.82)';
    ctx.fillRect(Math.round(x), y, Math.round(w), 17);
    ctx.fillStyle = 'rgba(240,199,90,0.5)';
    ctx.fillRect(Math.round(x), y, 2, 17);
    ctx.fillRect(Math.round(x + w - 2), y, 2, 17);
    drawText(ctx, t.text, W / 2, y + 4, 9, t.color, 'center', 600);
    ctx.globalAlpha = 1;
    y -= 20;
    if (y < 96) break;
  }
}

// ---------- 对话框 ----------
export function drawDialogue(ctx: CanvasRenderingContext2D, a: Assets, dlg: DialogueState, time: number): void {
  const line = dlg.lines[dlg.index];
  if (!line) return;
  const x = 12;
  const y = 194;
  const w = 456;
  const h = 68;
  drawPanel(ctx, a.panel, x, y, w, h);
  // 头像框
  drawInnerBox(ctx, x + 8, y + 12, 44, 44, 0.75);
  ctx.fillStyle = '#3a3f68';
  ctx.fillRect(x + 10, y + 14, 40, 40);
  drawPortrait(ctx, a.portraits, line.portrait, x + 10, y + 14);
  ctx.strokeStyle = COLOR.gold;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 8.5, y + 12.5, 43, 43);
  // 名牌
  const nw = Math.max(64, textWidth(ctx, line.speaker, 10, 700) + 22);
  drawPanel(ctx, a.panel, x + 60, y - 8, nw, 22);
  drawText(ctx, line.speaker, x + 60 + nw / 2, y - 3, 10, COLOR.gold, 'center', 700);
  // 文本（打字机）
  const visible = line.text.slice(0, Math.floor(dlg.charT * 36));
  const lines = wrapText(ctx, line.text, w - 88, 11, 600);
  let ly = y + 20;
  let remaining = visible.length;
  for (const l of lines.slice(0, 3)) {
    const show = l.slice(0, Math.max(0, remaining));
    remaining -= l.length;
    drawText(ctx, show, x + 64, ly, 11, COLOR.text, 'left', 600);
    ly += 15;
  }
  // 继续指示
  const done = visible.length >= line.text.length;
  if (done && Math.floor(time * 3) % 2 === 0) {
    drawText(ctx, '▼', x + w - 24, y + h - 18, 10, COLOR.gold, 'center', 700);
  }
  drawText(ctx, 'E / 空格 继续 · Esc 补全本句', x + w - 14, y + 6, 8, COLOR.textDim, 'right', 500);
}

// ---------- 标题界面 ----------
export function drawTitleScreen(ctx: CanvasRenderingContext2D, a: Assets, time: number, touch = false, menu?: TitleMenuView): void {
  // 像素风天空色带
  const bands = ['#080a1c', '#0d1028', '#121535', '#191b42', '#231f4d', '#2f2557', '#3d2b5c', '#4d315e', '#5e3a5e', '#71455c'];
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i]!;
    ctx.fillRect(0, i * 20, W, 20);
  }
  // 星星
  for (let i = 0; i < 90; i++) {
    const sx = Math.floor(((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * W);
    const sy = Math.floor(((Math.sin(i * 78.233) * 12345.678) % 1 + 1) % 1 * 140);
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * (0.6 + (i % 5) * 0.2) + i));
    ctx.fillStyle = `rgba(220,235,255,${(tw * 0.85).toFixed(2)})`;
    ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
  }
  // 月亮（放在标题右上方的空隙，避免压住标题字）
  const mx = 426, my = 46;
  ctx.fillStyle = 'rgba(200,220,255,0.08)';
  ctx.fillRect(mx - 26, my - 26, 52, 52);
  ctx.fillStyle = 'rgba(200,220,255,0.12)';
  ctx.fillRect(mx - 22, my - 22, 44, 44);
  ctx.fillStyle = '#f2ecd0';
  ctx.fillRect(mx - 14, my - 18, 28, 36);
  ctx.fillRect(mx - 18, my - 14, 36, 28);
  ctx.fillStyle = '#d4cba8';
  ctx.fillRect(mx - 8, my - 10, 6, 6);
  ctx.fillRect(mx + 3, my + 2, 8, 6);
  ctx.fillRect(mx - 11, my + 7, 5, 5);
  ctx.fillStyle = '#fffbe8';
  ctx.fillRect(mx - 12, my - 15, 6, 5);
  // 远山
  for (let x = 0; x < W; x += 4) {
    const h1 = 44 + Math.round(Math.sin(x * 0.021) * 18 + Math.sin(x * 0.047 + 1.3) * 10);
    ctx.fillStyle = '#181c3e';
    ctx.fillRect(x, 178 - h1, 4, h1 + 40);
    const h2 = 28 + Math.round(Math.sin(x * 0.033 + 2.1) * 12 + Math.sin(x * 0.07) * 6);
    ctx.fillStyle = '#111430';
    ctx.fillRect(x, 186 - h2, 4, h2 + 40);
  }
  // 远方的王都剪影 + 魔法塔
  drawTitleCastle(ctx, 86, 186, time);
  // 森林剪影
  for (let i = 0; i < 26; i++) {
    const tx = 250 + i * 10 + Math.round(Math.sin(i * 3.1) * 3);
    const th = 16 + ((i * 7) % 4) * 4;
    ctx.fillStyle = i % 2 === 0 ? '#0c1c22' : '#0e2226';
    ctx.fillRect(tx, 196 - th, 10, th + 4);
    ctx.fillRect(tx + 2, 196 - th - 4, 6, 4);
    ctx.fillStyle = '#182c2a';
    ctx.fillRect(tx + 2, 196 - th + 2, 3, 3);
  }
  // 近景山丘
  for (let x = 0; x < W; x += 4) {
    const hill = 210 - Math.round(Math.sin(x * 0.008) * 16 + Math.sin(x * 0.02 + 2) * 5);
    ctx.fillStyle = '#12251f';
    ctx.fillRect(x, hill, 4, H - hill);
  }
  for (let x = 0; x < W; x += 8) {
    const hill = 210 - Math.round(Math.sin(x * 0.008) * 16 + Math.sin(x * 0.02 + 2) * 5);
    ctx.fillStyle = '#1b3a2e';
    ctx.fillRect(x, hill, 4, 3);
    if ((x / 8) % 3 === 0) {
      ctx.fillStyle = '#2f5d44';
      ctx.fillRect(x + 2, hill + 6, 2, 4);
    }
  }
  // 右侧「未加载」的像素边缘（元叙事：困在像素世界里）
  for (let y = 0; y < H; y += 16) {
    for (let c = 0; c < 2; c++) {
      const x = W - 32 + c * 16;
      const checker = ((Math.floor(y / 16) + c) % 2) === 0;
      ctx.fillStyle = checker ? '#0c0b16' : '#141222';
      ctx.fillRect(x, y, 16, 16);
      ctx.fillStyle = 'rgba(60,54,96,0.8)';
      ctx.fillRect(x, y, 16, 1);
      ctx.fillRect(x, y, 1, 16);
    }
    if (y % 48 === 16) {
      ctx.fillStyle = '#ff5fd2';
      ctx.fillRect(W - 22, y + 5, 3, 3);
      ctx.fillStyle = '#7fe7ff';
      ctx.fillRect(W - 12, y + 9, 4, 2);
    }
  }
  // 主角（待机动画，2 倍像素）——站在左侧山丘，避开下方操作条
  {
    const frame = Math.floor(time * 1.5) % 2;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = 'rgba(4,6,16,0.5)';
    ctx.fillRect(26, 234, 40, 5);
    ctx.drawImage(a.sprites.hero, (4 + frame) * 24, 0, 24, 32, 28, 170, 48, 64);
  }
  // 史莱姆（弹跳，2 倍）——放在右侧山丘
  {
    const frame = Math.floor(time * 3) % 4;
    const bounce = frame === 1 ? -4 : frame === 3 ? -2 : 0;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = 'rgba(4,6,16,0.45)';
    ctx.fillRect(376, 234, 40, 5);
    ctx.drawImage(a.sprites.slime, frame * 24, 0, 24, 32, 372, 180 + bounce, 48, 64);
  }
  // 标题
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const ty = 34;
  ctx.font = FONT_STACK.font(34, 900);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#120c08';
  ctx.strokeText(TITLE, W / 2, ty);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#6b4420';
  ctx.strokeText(TITLE, W / 2, ty);
  const grad = ctx.createLinearGradient(0, ty, 0, ty + 38);
  grad.addColorStop(0, '#fff6c8');
  grad.addColorStop(0.45, '#f7d264');
  grad.addColorStop(1, '#c78a2e');
  ctx.fillStyle = grad;
  ctx.fillText(TITLE, W / 2, ty);
  ctx.restore();
  // 标题两侧的像素星
  const blink = Math.floor(time * 2) % 2 === 0;
  ctx.fillStyle = blink ? '#fff3b0' : '#f0c75a';
  ctx.fillRect(W / 2 - 178, ty + 16, 4, 4);
  ctx.fillRect(W / 2 + 174, ty + 16, 4, 4);
  drawText(ctx, "— P I X E L ' S   E N D —", W / 2, 70, 9, COLOR.cyan, 'center', 700);
  drawText(ctx, '掉进一幅没画完的画，成了画里的墨', W / 2, 84, 11, '#e7e3f5', 'center', 600);
  drawText(ctx, '画面右缘 = 未加载区域 · 480×270', W / 2, 99, 8, 'rgba(169,176,204,0.9)', 'center', 500);

  // 菜单（继续游戏 / 新游戏 / 存档管理，或单按钮开始）
  const items = menu?.items?.length ? menu.items : [{ label: '开始冒险' }];
  const sel = menu?.sel ?? 0;
  for (let i = 0; i < items.length && i < 4; i++) {
    const it = items[i]!;
    const iy = TITLE_UI.y + i * (TITLE_UI.h + TITLE_UI.gap);
    const active = sel === i && !it.disabled;
    drawPanel(ctx, a.panel, TITLE_UI.x, iy, TITLE_UI.w, TITLE_UI.h, it.disabled ? 0.66 : 1);
    if (active) {
      ctx.strokeStyle = Math.floor(time * 2) % 2 === 0 ? COLOR.gold : '#8a6a3a';
      ctx.lineWidth = 1;
      ctx.strokeRect(TITLE_UI.x + 3.5, iy + 3.5, TITLE_UI.w - 7, TITLE_UI.h - 7);
      drawText(ctx, '▶', TITLE_UI.x + 10, iy + 7, 9, COLOR.gold, 'left', 700);
    }
    if (it.sub) {
      drawText(ctx, it.label, W / 2, iy + 2, 10, it.disabled ? '#7c84a6' : active ? '#fff6d8' : '#d6d2c2', 'center', active ? 800 : 600);
      drawText(ctx, it.sub, W / 2, iy + 14, 7, it.disabled ? 'rgba(140,150,185,0.75)' : 'rgba(200,210,240,0.85)', 'center', 500, false);
    } else {
      drawText(ctx, it.label, W / 2, iy + 6, 12, it.disabled ? '#7c84a6' : active ? '#fff6d8' : '#d6d2c2', 'center', active ? 800 : 600);
    }
  }

  // 操作说明条
  drawPanel(ctx, a.panel, 46, 198, 336, 44, 0.94);
  if (touch) {
    drawText(ctx, '左下摇杆移动（推到底疾行）· 右下按键战斗/交互/改写', 214, 205, 8, COLOR.text, 'center', 600);
    drawText(ctx, '摇杆上下选择 · 挥剑确认 · 点击菜单与存档项', 214, 220, 8, COLOR.textDim, 'center', 600);
  } else {
    drawText(ctx, 'WASD 移动 Shift 疾行 · J 斩 K 火球 L 改写 H 药水 E 交互', 214, 205, 8, COLOR.text, 'center', 600);
    drawText(ctx, '↑↓ / W S 选择 · Enter 确认 · 点击可选 · B 行囊 Esc 暂停', 214, 220, 8, COLOR.textDim, 'center', 600);
  }

  // 右上角徽标 / 底部版本
  drawText(ctx, '原创程序化像素 · Canvas 2D · WebAudio', 8, 254, 8, 'rgba(190,200,230,0.7)', 'left', 500);
  drawText(ctx, `${VERSION} · 第一页`, W - 46, 254, 8, 'rgba(190,200,230,0.7)', 'right', 500);
  // 萤火
  for (let i = 0; i < 26; i++) {
    const fx = (Math.sin(i * 17.3 + time * (0.3 + (i % 4) * 0.1)) * 0.5 + 0.5) * (W - 48);
    const fy = 140 + (Math.cos(i * 9.7 + time * 0.45) * 0.5 + 0.5) * 100;
    const fa = 0.3 + 0.6 * Math.abs(Math.sin(time * 2 + i));
    ctx.fillStyle = `rgba(170,255,210,${fa.toFixed(2)})`;
    ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
  }
}

function drawTitleCastle(ctx: CanvasRenderingContext2D, cx: number, baseY: number, time: number): void {
  const wall = '#0d1026';
  const wallL = '#181d3a';
  // 城墙
  ctx.fillStyle = wall;
  ctx.fillRect(cx - 46, baseY - 34, 92, 34);
  ctx.fillStyle = wallL;
  ctx.fillRect(cx - 46, baseY - 34, 92, 3);
  // 城垛
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = wall;
    ctx.fillRect(cx - 46 + i * 12, baseY - 40, 8, 6);
  }
  // 中央魔法塔
  ctx.fillStyle = wall;
  ctx.fillRect(cx - 12, baseY - 96, 24, 60);
  ctx.fillStyle = wallL;
  ctx.fillRect(cx - 12, baseY - 96, 4, 60);
  // 尖顶
  for (let i = 0; i < 7; i++) {
    const rw = 28 - i * 4;
    ctx.fillStyle = i % 2 === 0 ? '#141a3c' : '#1a2250';
    ctx.fillRect(cx - rw / 2, baseY - 100 - (i + 1) * 4, rw, 4);
  }
  // 塔顶水晶微光
  const glow = 0.55 + 0.45 * Math.sin(time * 2.4);
  ctx.fillStyle = `rgba(127,231,255,${glow.toFixed(2)})`;
  ctx.fillRect(cx - 2, baseY - 134, 4, 4);
  // 两侧小塔
  for (const sx of [cx - 46, cx + 34]) {
    ctx.fillStyle = wall;
    ctx.fillRect(sx, baseY - 58, 12, 24);
    ctx.fillStyle = '#141a3c';
    ctx.fillRect(sx + 1, baseY - 68, 10, 8);
    ctx.fillRect(sx + 3, baseY - 74, 6, 6);
  }
  // 亮着的窗
  const windows: [number, number][] = [
    [cx - 4, baseY - 86], [cx + 2, baseY - 74], [cx - 4, baseY - 56],
    [cx - 26, baseY - 26], [cx - 10, baseY - 26], [cx + 8, baseY - 26], [cx + 24, baseY - 26],
  ];
  for (const [wx, wy] of windows) {
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(wx, wy, 4, 5);
    ctx.fillStyle = '#fff6d8';
    ctx.fillRect(wx, wy, 2, 2);
  }
}

// ---------- 行囊 / 技能 / 装备面板 ----------
export function drawInventoryPanel(ctx: CanvasRenderingContext2D, a: Assets, view: InventoryView, time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.72)';
  ctx.fillRect(0, 0, W, H);
  const px = 58;
  const py = 20;
  const pw = 364;
  const ph = 230;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, '冒险者行囊', W / 2, py + 11, 14, COLOR.gold, 'center', 800);
  // 技能点徽标（右上）
  const spPulse = view.skillPoints > 0 ? 0.75 + 0.25 * Math.sin(time * 5) : 1;
  drawText(
    ctx,
    `技能点 ×${view.skillPoints}`,
    px + pw - 22,
    py + 15,
    9,
    view.skillPoints > 0 ? `rgba(255,232,154,${spPulse.toFixed(2)})` : COLOR.textDim,
    'right',
    700,
    false
  );
  // 页签
  const tabs = ['1 背包', '2 技能', '3 装备'];
  for (let i = 0; i < 3; i++) {
    const tx = px + 22 + i * 108;
    const ty = py + 34;
    const active = view.tab === i;
    drawInnerBox(ctx, tx, ty, 100, 20, active ? 0.85 : 0.45);
    if (active) {
      ctx.strokeStyle = COLOR.gold;
      ctx.lineWidth = 1;
      ctx.strokeRect(tx + 0.5, ty + 0.5, 99, 19);
      ctx.fillStyle = COLOR.gold;
      ctx.fillRect(tx + 44, ty + 19, 12, 2);
    }
    drawText(ctx, tabs[i]!, tx + 50, ty + 5, 10, active ? '#fff6d8' : COLOR.textDim, 'center', active ? 700 : 500);
  }
  const cx = px + 20;
  const cy = py + 62;
  if (view.tab === 0) {
    // 背包：两列物品（最多 8 项），只显示已拥有的物品（x0 材料不再占格）
    if (view.items.length === 0) {
      drawText(ctx, '行囊里空空如也——去镇外收集素材吧。', W / 2, cy + 52, 9, COLOR.textDim, 'center', 500);
    }
    view.items.slice(0, 8).forEach((it, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const ix = cx + col * 166;
      const iy = cy + row * 32;
      drawInnerBox(ctx, ix, iy, 158, 29, 0.55);
      drawItemIcon(ctx, a.icons, it.icon, ix + 6, iy + 6);
      drawText(ctx, it.name, ix + 28, iy + 4, 10, COLOR.text, 'left', 700);
      drawText(ctx, `×${it.count}`, ix + 152, iy + 4, 9, COLOR.gold, 'right', 700);
      drawText(ctx, it.desc, ix + 28, iy + 17, 7, COLOR.textDim, 'left', 500, false);
    });
    if (view.readHint) {
      drawInnerBox(ctx, cx, 211, 324, 16, 0.5);
      drawText(ctx, view.readHint, cx + 8, 215, 8, COLOR.cyan, 'left', 600, false);
    }
  } else if (view.tab === 1) {
    // 技能页：5 个技能；W/S 或点击行选择；Enter / 点击行 加点
    const baseY = cy - 3;
    view.skills.slice(0, 5).forEach((sk, i) => {
      const iy = baseY + i * 27;
      const selected = view.skillSel === i;
      drawInnerBox(ctx, cx, iy, 324, 25, sk.locked ? 0.32 : selected ? 0.72 : 0.5);
      if (selected) {
        ctx.strokeStyle = Math.floor(time * 3) % 2 === 0 ? COLOR.gold : '#b8903f';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, iy + 0.5, 323, 24);
        drawText(ctx, '▶', cx + 1, iy + 5, 7, COLOR.gold, 'left', 700, false);
      }
      drawIcon(ctx, a.icons, sk.icon, cx + 12, iy + 4);
      drawText(ctx, sk.name, cx + 34, iy + 1, 10, sk.locked ? COLOR.textDim : selected ? '#fff6d8' : COLOR.cyan, 'left', 700);
      // 等级点（3 格）
      const nameW = textWidth(ctx, sk.name, 10, 700);
      for (let r = 0; r < sk.maxRank; r++) {
        const pxr = cx + 40 + nameW + r * 9;
        ctx.fillStyle = r < sk.rank ? COLOR.gold : 'rgba(80,88,130,0.9)';
        ctx.fillRect(pxr, iy + 6, 6, 6);
        ctx.fillStyle = r < sk.rank ? '#fff6c0' : 'rgba(30,34,60,0.9)';
        ctx.fillRect(pxr, iy + 6, 6, 1);
      }
      drawText(ctx, sk.cost, cx + 316, iy + 2, 8, sk.locked ? COLOR.textDim : COLOR.gold, 'right', 700);
      drawText(ctx, sk.desc, cx + 34, iy + 13, 8, sk.locked ? 'rgba(140,150,180,0.9)' : COLOR.textDim, 'left', 500, false);
      if (selected && sk.canUpgrade) {
        drawText(ctx, 'Enter 加点', cx + 316, iy + 13, 8, '#ffe89a', 'right', 700, false);
      }
    });
    const hintMsg = view.skillMsg || (view.skillPoints > 0 ? '选择技能按 Enter / 点击技能行 加点（技能点 ×升级与首次落墨获得）' : '技能点：提升觉醒度（升级）或首次落墨定稿获得');
    drawText(ctx, hintMsg, W / 2, 216, 8, view.skillMsg ? '#fff2b0' : COLOR.textDim, 'center', 600, false);
  } else {
    view.equips.forEach((eq, i) => {
      const iy = cy + i * 27;
      drawInnerBox(ctx, cx, iy, 324, 24, 0.55);
      drawIcon(ctx, a.icons, eq.icon, cx + 8, iy + 4);
      drawText(ctx, eq.slot, cx + 32, iy + 7, 8, COLOR.gold, 'left', 700);
      drawText(ctx, eq.name, cx + 68, iy + 1, 10, COLOR.text, 'left', 700);
      if (eq.equipped !== false) drawText(ctx, '已装备', cx + 316, iy + 2, 8, COLOR.cyan, 'right', 700);
      drawText(ctx, eq.desc, cx + 68, iy + 13, 8, COLOR.textDim, 'left', 500, false);
    });
    // 属性汇总
    const sy = cy + 112;
    drawInnerBox(ctx, cx, sy, 324, 28, 0.55);
    view.stats.forEach((st, i) => {
      const sx = cx + 12 + i * 78;
      drawText(ctx, st.label, sx, sy + 3, 8, COLOR.textDim, 'left', 500, false);
      drawText(ctx, st.value, sx, sy + 14, 10, COLOR.text, 'left', 700, false);
    });
  }
  const bottomHint =
    view.tab === 1
      ? view.touch
        ? '点击技能行 / 摇杆上下选择 · 挥剑加点 · 交互切页 · 行囊关闭'
        : 'W / S 或 ↑↓ 选技能 · Enter 加点 · Q / E 切页 · B / Esc 关闭'
      : view.touch
        ? '点击页签切换 · 交互切页 · 挥剑读卷轴 · 行囊 / 暂停关闭 · 药水=喝药'
        : 'Q / E 或 1 2 3 切换页签 · B / Esc 关闭 · H 使用回复药水';
  drawText(ctx, bottomHint, W / 2, py + ph - 12, 8, COLOR.textDim, 'center', 500);
}

// ---------- 暂停菜单 ----------
export function drawPauseMenu(ctx: CanvasRenderingContext2D, a: Assets, view: PauseView, time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.7)';
  ctx.fillRect(0, 0, W, H);
  const px = 140;
  const py = 40;
  const pw = 200;
  const ph = 190;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, '暂 停', W / 2, py + 10, 16, COLOR.gold, 'center', 800);
  drawText(ctx, `${view.regionName} · ${view.clockLabel}`, W / 2, py + 32, 9, COLOR.textDim, 'center', 600);
  ctx.fillStyle = 'rgba(240,199,90,0.3)';
  ctx.fillRect(px + 24, py + 46, pw - 48, 1);
  const options = ['继续冒险', '操作说明', `音效：${view.audioOn ? '开' : '关'}`, '返回标题'];
  for (let i = 0; i < options.length; i++) {
    const oy = py + 54 + i * 28;
    const sel = view.sel === i;
    drawInnerBox(ctx, px + 20, oy, pw - 40, 22, sel ? 0.85 : 0.4);
    if (sel) {
      ctx.strokeStyle = Math.floor(time * 3) % 2 === 0 ? COLOR.gold : '#b8903f';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 20.5, oy + 0.5, pw - 41, 21);
      drawText(ctx, '▶', px + 28, oy + 6, 9, COLOR.gold, 'left', 700);
    }
    drawText(ctx, options[i]!, W / 2, oy + 5, 11, sel ? '#fff6d8' : COLOR.textDim, 'center', sel ? 700 : 500);
  }
  drawText(
    ctx,
    view.touch ? '摇杆上下选择 · 挥剑确认 · 暂停返回' : 'W / S 选择 · Enter 确认 · Esc 继续',
    W / 2,
    py + ph - 16,
    8,
    COLOR.textDim,
    'center',
    500
  );

  // 返回标题二次确认
  if (view.confirm !== null) {
    ctx.fillStyle = 'rgba(5,7,18,0.72)';
    ctx.fillRect(0, 0, W, H);
    const cw = 248;
    const ch = 108;
    const cx0 = W / 2 - cw / 2;
    const cy0 = H / 2 - ch / 2;
    drawPanel(ctx, a.panel, cx0, cy0, cw, ch);
    drawText(ctx, '返回标题？', W / 2, cy0 + 10, 13, COLOR.gold, 'center', 800);
    drawText(ctx, '当前进度已自动保存，可从标题「继续游戏」。', W / 2, cy0 + 32, 8, '#e7e3f5', 'center', 500);
    const cops = ['取消', '确认返回'];
    for (let i = 0; i < 2; i++) {
      const oy = cy0 + 48 + i * 26;
      const sel = view.confirm === i;
      drawInnerBox(ctx, cx0 + 20, oy, cw - 40, 20, sel ? 0.85 : 0.4);
      if (sel) {
        ctx.strokeStyle = COLOR.gold;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx0 + 20.5, oy + 0.5, cw - 41, 19);
        drawText(ctx, '▶', cx0 + 28, oy + 5, 9, COLOR.gold, 'left', 700);
      }
      drawText(ctx, cops[i]!, W / 2, oy + 4, 10, sel ? '#fff6d8' : COLOR.textDim, 'center', sel ? 700 : 500);
    }
  }
}

export function drawHelpOverlay(ctx: CanvasRenderingContext2D, a: Assets, touch = false): void {
  ctx.fillStyle = 'rgba(5,7,18,0.84)';
  ctx.fillRect(0, 0, W, H);
  const px = 56;
  const py = 24;
  const pw = 368;
  const ph = 222;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, '操作说明', W / 2, py + 9, 14, COLOR.gold, 'center', 800);
  const rows: [string, string][] = touch
    ? [
        ['左下摇杆', '移动；推到底疾行（旅人靴再 +10%）'],
        ['挥剑', '攻击前方；技能页加点；行囊中读旧卷轴'],
        ['火球', '火球术（4 魔力）；交易面板卖出凝胶'],
        ['改写', '像素改写（6 魔力）：屏障 + 定身周围小怪'],
        ['交互', '交谈、调查、采集、落墨定稿、推进对话'],
        ['药水', '回复药水（+40 生命）；交易面板卖哥布林耳'],
        ['行囊', '打开 / 关闭行囊（背包 / 技能 / 装备）'],
        ['暂停', '暂停菜单（操作说明 / 音效 / 返回标题）'],
        ['摇杆上下', '技能页选技能；标题 / 存档 / 锚点面板选项'],
        ['点击画布', '菜单、存档槽位、对话、交易、锚点均可点击'],
      ]
    : [
        ['WASD / 方向键', '在晨星镇、野外与地牢内部移动'],
        ['Shift', '疾行（旅人靴再 +10%）'],
        ['J / K', '挥剑攻击 / 火球术（消耗 4 魔力）'],
        ['L', '像素改写（6 魔力）：像素屏障 + 定身周围小怪'],
        ['E / 空格', '交谈、调查、采集、落墨、进地牢、推进对话'],
        ['H', '饮用回复药水（+40 生命）'],
        ['B / Tab', '行囊（Q/E 或 1/2/3 切页；技能页 W/S 选、Enter 加点）'],
        ['R', '行囊背包页：阅读旧卷轴（第 0 笔的线索）'],
        ['1 2 3 4', '行商交易：买药水 / 卖凝胶 / 卖耳朵 / 卖月光草'],
        ['Esc / P', '暂停（操作说明 / 音效 / 返回标题，进度自动保存）'],
      ];
  rows.forEach(([k, v], i) => {
    const y = py + 30 + i * 14;
    drawText(ctx, k, px + 16, y, 8, COLOR.cyan, 'left', 700);
    drawText(ctx, v, px + 112, y, 8, COLOR.text, 'left', 500);
  });
  drawText(
    ctx,
    touch ? '点击「交互」或「暂停」返回 · L 改写由右下「改写」键触发' : '按 Esc / Enter 返回 · 标题、存档与锚点面板均支持鼠标点击',
    W / 2,
    py + ph - 18,
    8,
    COLOR.textDim,
    'center',
    500
  );
}

// ---------- 行商交易面板 ----------
export function drawShopPanel(ctx: CanvasRenderingContext2D, a: Assets, view: ShopView, time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.72)';
  ctx.fillRect(0, 0, W, H);
  const px = 92;
  const py = 44;
  const pw = 296;
  const ph = 184;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, `行商交易 · ${view.npcName}`, W / 2, py + 10, 13, COLOR.gold, 'center', 800);
  drawText(ctx, view.line, W / 2, py + 29, 8, '#e7e3f5', 'center', 500);
  ctx.fillStyle = 'rgba(240,199,90,0.3)';
  ctx.fillRect(px + 18, py + 42, pw - 36, 1);
  drawText(ctx, `金币 ${view.coin}`, px + pw - 20, py + 29, 9, COLOR.gold, 'right', 700);
  const rows: { key: string; icon: number; label: string; price: string }[] = [
    { key: '1', icon: 6, label: '购买 回复药水', price: '10 金币' },
    { key: '2', icon: 8, label: '出售 史莱姆凝胶', price: '+4 金币' },
    { key: '3', icon: 9, label: '出售 哥布林耳', price: '+6 金币' },
    { key: '4', icon: 7, label: '出售 月光草', price: '+5 金币' },
  ];
  const counts = [view.potion, view.gel, view.ear, view.herb];
  rows.forEach((r, i) => {
    const iy = py + 50 + i * 24;
    drawInnerBox(ctx, px + 18, iy, pw - 36, 21, 0.55);
    if (!view.touch) drawText(ctx, `[${r.key}]`, px + 24, iy + 6, 9, COLOR.cyan, 'left', 700);
    drawIcon(ctx, a.icons, r.icon, view.touch ? px + 26 : px + 46, iy + 2);
    drawText(ctx, r.label, px + 68, iy + 6, 9, COLOR.text, 'left', 700);
    drawText(ctx, `现有 ×${counts[i]}`, px + pw - 72, iy + 6, 8, COLOR.textDim, 'right', 500);
    drawText(ctx, r.price, px + pw - 24, iy + 6, 9, COLOR.gold, 'right', 700);
  });
  const msg = view.msg || (view.touch ? '点商品行交易 · 按「交互」或「暂停」离开' : '按 1 买药水 · 2/3/4 出售素材 · E / Esc 离开');
  drawText(ctx, msg, W / 2, py + ph - 20, 8, view.msg ? '#fff2b0' : COLOR.textDim, 'center', view.msg ? 700 : 500);
  void time;
}

// ---------- 主线完成横幅 ----------
export function drawBanner(ctx: CanvasRenderingContext2D, a: Assets, view: BannerView): void {
  if (view.alpha <= 0.01) return;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * Math.min(1, view.alpha);
  const w = 262;
  const h = 48;
  const x = W / 2 - w / 2;
  const y = 78;
  drawPanel(ctx, a.panel, x, y, w, h);
  ctx.fillStyle = 'rgba(240,199,90,0.35)';
  ctx.fillRect(x + 18, y + 28, w - 36, 1);
  drawText(ctx, view.title, W / 2, y + 8, 13, '#ffe89a', 'center', 800);
  drawText(ctx, view.sub, W / 2, y + 32, 8, '#e7e3f5', 'center', 600);
  ctx.globalAlpha = prev;
}

// ---------- 死亡 / 重置 ----------
export function drawDeadOverlay(ctx: CanvasRenderingContext2D, a: Assets, t: number): void {
  const alpha = Math.min(0.82, t * 0.9);
  ctx.fillStyle = `rgba(10,4,14,${alpha.toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);
  if (t > 0.25) {
    drawText(ctx, '像 素 崩 坏 …', W / 2, 110, 22, COLOR.red, 'center', 800);
    drawText(ctx, '世界正在把你重置回晨星镇', W / 2, 144, 10, COLOR.text, 'center', 600);
    drawPanel(ctx, a.panel, W / 2 - 60, 164, 120, 24);
    drawText(ctx, '请稍候 …', W / 2, 171, 9, COLOR.textDim, 'center', 600);
  }
}

// ---------- 像素故障特效（世界边缘 / 传送门 / 死亡） ----------
export function drawGlitch(ctx: CanvasRenderingContext2D, intensity: number, time: number): void {
  if (intensity <= 0.01) return;
  const bands = Math.round(4 + intensity * 14);
  for (let i = 0; i < bands; i++) {
    const seed = Math.sin(i * 91.7 + Math.floor(time * 24) * 13.37);
    const y = Math.floor((seed * 0.5 + 0.5) * H);
    const h = 1 + Math.floor((Math.abs(seed * 3.7) % 1) * 4);
    const x = Math.floor(((Math.sin(i * 33.3 + time * 9) * 0.5 + 0.5) * W));
    const w = 20 + Math.floor((Math.abs(Math.sin(i * 7.1)) * 90));
    const colors = ['rgba(255,95,210,0.55)', 'rgba(127,231,255,0.5)', 'rgba(8,7,18,0.75)', 'rgba(255,255,255,0.35)'];
    ctx.fillStyle = colors[i % colors.length]!;
    ctx.globalAlpha = Math.min(0.85, intensity);
    ctx.fillRect(x - w / 2, y, w, h);
  }
  ctx.globalAlpha = 1;
}

export function drawFade(ctx: CanvasRenderingContext2D, alpha: number, color = '#06070f'): void {
  if (alpha <= 0.001) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

// 供 Game 使用：标题界面里的主角也复用精灵绘制（保留导入以免 tree-shake 报警）
void drawEntitySprite;
