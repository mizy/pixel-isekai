import {drawActor} from './actors';
// 统一的像素 UI 层：全部绘制在 480×270 逻辑画布上，随画布整数放大。
import { SELL_PRICES, POTION_PRICE } from './economy';
import type { Assets } from './assets';
import { CAST_CELL, drawHdPortrait, drawIcon, drawPortrait, drawSpriteFrame, portraitHdImage } from './assets';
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

export interface HudSkillSlot {
  id: string;
  key: string;
  name: string;
  short: string;
  icon: number;
  mp: number;
  cd: number;
  cdMax: number;
  locked: boolean;
  color: string;
  /** 当前选中/已装备到该槽（用于高亮） */
  selected?: boolean;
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
  sideGoal: string;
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
  /** 受袭的墨锚在玩家视野内，收起探索提示。 */
  defending: boolean;
  strongholdLine: string;
  /** v1.4：探索雾格（24 行 × 24 位）与网格边长 */
  exploredRows: number[];
  exploreGrid: number;
  /** v1.4：发现点 / 区域进度 */
  discoveryLine: string;
  /** 是否在触屏模式（底栏 / 提示文案用） */
  touch?: boolean;
  /** v1.6：3 个主动技能槽（图标 + 冷却 + 键位） */
  skillSlots?: HudSkillSlot[];
  /** v1.6：当前武器名与连段状态 */
  weaponName?: string;
  comboStage?: number;
  comboActive?: boolean;
  /** v1.6：锁定目标名（无目标为空） */
  lockName?: string | null;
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
  /** v1.6：技能类型与槽位归属 */
  id?: string;
  kind?: 'basic' | 'active' | 'passive';
  /** 已装备的槽位下标（0/1/2），未装备为 -1 */
  equippedSlot?: number;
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
  /** v1.6：3 个技能槽当前装备的主动技能 id */
  skillSlots?: string[];
  /** 角色页属性摘要 + 高清立绘 */
  hero?: {
    level: number;
    hp: number;
    maxHp: number;
    mp: number;
    maxMp: number;
    swordDmg: number;
    fireDmg: number;
    kills: number;
    ink: number;
    captured: number;
    skillPoints: number;
    actor: number;
    /** true = 已换上旧冒险装；false = 还穿着现代冲锋衣（兼容旧字段） */
    outfit?: boolean;
    /** v1.6：当前时装显示名 */
    outfitName?: string;
  };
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
  /** v1.6：地牢内同样显示 3 技能槽 + 连段 */
  skillSlots?: HudSkillSlot[];
  weaponName?: string;
  comboStage?: number;
  comboActive?: boolean;
}

/** 标题菜单与存档面板的点击热区（game.ts 的点击判定共用同一组常量） */
export const TITLE_UI = { x: 136, y: 112, w: 208, h: 28, gap: 3 } as const;
export const SLOTS_UI = {
  px: 44,
  py: 12,
  pw: 392,
  ph: 244,
  cardX: 58,
  cardY0: 56,
  cardStep: 42,
  cardW: 364,
  cardH: 36,
  mainBtnX: 320,
  delBtnX: 380,
  mainBtnW: 56,
  delBtnW: 40,
  btnH: 22,
  btnOffY: 7,
  footX: [66, 184, 302],
  footY: 192,
  footW: 112,
  footH: 26,
  confirmW: 280,
  confirmH: 118,
  confirmBtnX: 24,
  confirmBtnW: 108,
  confirmBtnY: 66,
  confirmBtnH: 24,
  confirmBtnGap: 16,
} as const;
export const ANCHOR_UI = {
  px: 96,
  py: 20,
  pw: 288,
  ph: 232,
  rowX: 112,
  rowY0: 90,
  rowStep: 23,
  rowW: 256,
  rowH: 22,
} as const;
export const ENDING_UI = { btnY: 228, btnH: 26, btnW: 136, btnGap: 16 } as const;
/** 行囊 / 技能 / 装备 / 角色 四页签面板布局（点击热区与绘制共用） */
export const INV_UI = {
  px: 24,
  py: 4,
  pw: 432,
  ph: 262,
  tabX: 40,
  tabY: 28,
  tabW: 92,
  tabH: 22,
  tabStep: 98,
  tabCount: 4,
  cx: 40,
  cy: 58,
  cw: 392,
  ch: 188,
  /** v1.6 技能页：左列 9 行 + 右侧详情/槽位/加点 */
  skillStep: 20,
  skillH: 19,
  skillListW: 190,
  detailX: 240,
  detailY: 58,
  detailW: 192,
  detailH: 188,
  slotBtnY: 164,
  slotBtnW: 58,
  slotBtnH: 24,
  slotBtnStep: 62,
  upgradeBtnY: 196,
  upgradeBtnW: 192,
  upgradeBtnH: 22,
} as const;
export const PAUSE_UI = { px: 108, py: 28, pw: 264, ph: 214 } as const;
export const HELP_UI = { px: 36, py: 12, pw: 408, ph: 246 } as const;
export const SHOP_UI = { px: 70, py: 38, pw: 340, ph: 196, rowY0: 88, rowStep: 27, rowH: 25 } as const;

export interface PauseView {
  sel: number;
  saveFailed: boolean;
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
  drawText(ctx, label, x + 4, y + Math.max(0, Math.floor((h - 10) / 2) - 1), 10, '#ffffff', 'left', 700);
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
/** 3 个主动技能槽：图标 + 键位 + MP + 冷却遮罩（桌面左下 / 触屏底部居中） */
export function drawSkillBar(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  slots: HudSkillSlot[],
  x: number,
  y: number,
  size: number,
  gap: number,
  time: number
): void {
  for (let i = 0; i < 3 && i < slots.length; i++) {
    const s = slots[i]!;
    const sx = Math.round(x + i * (size + gap));
    drawInnerBox(ctx, sx, y, size, size, s.locked ? 0.38 : 0.76);
    const ready = !s.locked && s.cd <= 0.01;
    ctx.strokeStyle = s.locked ? 'rgba(120,128,160,0.5)' : ready ? s.color : 'rgba(90,98,140,0.7)';
    ctx.lineWidth = ready ? 1.5 + Math.sin(time * 5 + i) * 0.5 : 1;
    ctx.strokeRect(sx + 0.5, y + 0.5, size - 1, size - 1);
    const ico = 16;
    const ix = sx + Math.round((size - ico) / 2);
    const iy = y + Math.round((size - ico) / 2) - (size >= 36 ? 1 : 0);
    ctx.globalAlpha = s.locked ? 0.35 : 1;
    drawIcon(ctx, a.icons, s.icon, ix, iy);
    ctx.globalAlpha = 1;
    drawText(ctx, s.key, sx + 3, y + 2, 8, ready ? COLOR.gold : COLOR.textDim, 'left', 800, false);
    if (size >= 36) drawText(ctx, `${s.mp}MP`, sx + size - 3, y + size - 10, 8, s.locked ? COLOR.textDim : '#9be6ff', 'right', 700, false);
    if (s.locked) {
      ctx.fillStyle = 'rgba(8,9,22,0.5)';
      ctx.fillRect(sx + 1, y + 1, size - 2, size - 2);
      drawText(ctx, '锁', sx + size / 2, y + size / 2 - 5, 10, '#c9d2e8', 'center', 700);
    } else if (s.cd > 0.01) {
      const p = Math.max(0, Math.min(1, s.cd / Math.max(0.01, s.cdMax)));
      ctx.fillStyle = 'rgba(6,7,16,0.68)';
      ctx.fillRect(sx + 1, y + 1 + Math.round((size - 2) * (1 - p)), size - 2, Math.round((size - 2) * p));
      drawText(ctx, s.cd >= 1 ? String(Math.ceil(s.cd)) : s.cd.toFixed(1), sx + size / 2, y + size / 2 - 6, size >= 36 ? 12 : 10, '#fff3c4', 'center', 800);
    }
  }
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  d: HudData,
  mx: number,
  my: number,
  ms: number,
  time: number,
  showDiscovery: boolean
): void {
  ctx.fillStyle = '#0a0b16';
  ctx.fillRect(mx - 1, my - 1, ms + 2, ms + 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(d.minimap, mx, my, ms, ms);
  if (d.exploredRows && d.exploreGrid > 0) {
    const cell = ms / d.exploreGrid;
    ctx.fillStyle = 'rgba(7,8,20,0.8)';
    for (let cz = 0; cz < d.exploreGrid; cz++) {
      const row = d.exploredRows[cz] ?? 0;
      for (let cx = 0; cx < d.exploreGrid; cx++) {
        if ((row & (1 << cx)) === 0) {
          ctx.fillRect(mx + Math.floor(cx * cell), my + Math.floor(cz * cell), Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
  }
  ctx.fillStyle = 'rgba(6,7,16,0.25)';
  for (let i = 0; i < ms; i += 10) {
    ctx.fillRect(mx + i, my, 1, ms);
    ctx.fillRect(mx, my + i, ms, 1);
  }
  const sc = ms / d.worldSize;
  for (const m of d.markers) {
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
  const ppx = Math.round(mx + d.playerX * sc);
  const ppy = Math.round(my + d.playerY * sc);
  ctx.fillStyle = '#070812';
  ctx.fillRect(ppx - 4, ppy - 4, 9, 9);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ppx - 3, ppy - 3, 7, 7);
  ctx.fillStyle = COLOR.cyan;
  ctx.fillRect(ppx - 1, ppy - 1, 3, 3);
  if (showDiscovery) drawText(ctx, d.discoveryLine, mx + ms / 2, my + ms + 3, 9, COLOR.textDim, 'center', 600, false);
}

/** 移动端紧凑 HUD：只保留血/魔条 + 小地图 + 任务一行 + 3 技能槽，主体画面不被遮挡 */
function drawTouchHud(ctx: CanvasRenderingContext2D, a: Assets, d: HudData, time: number, promptY?: number): void {
  // 左上：紧凑状态条
  drawPanel(ctx, a.panel, 6, 6, 150, 38);
  drawInnerBox(ctx, 11, 10, 26, 28, 0.55);
  drawText(ctx, 'Lv', 24, 12, 8, COLOR.gold, 'center', 700, false);
  drawText(ctx, String(d.level), 24, 22, 12, '#ffffff', 'center', 800);
  drawBar(ctx, 42, 10, 108, 11, d.hp / d.maxHp, '#ff8b92', '#c93345', `HP ${d.hp}/${d.maxHp}`);
  drawBar(ctx, 42, 23, 108, 10, d.mp / d.maxMp, '#9be6ff', '#3b7fd4', `MP ${d.mp}/${d.maxMp}`);
  ctx.fillStyle = '#0b0c1a';
  ctx.fillRect(42, 35, 108, 3);
  ctx.fillStyle = '#ffe89a';
  ctx.fillRect(42, 35, Math.round(108 * Math.max(0, Math.min(1, d.exp / d.expNext))), 3);

  // 右上：小地图 + 任务标题一行
  drawPanel(ctx, a.panel, 378, 6, 96, 112);
  drawText(ctx, d.regionName, 384, 10, 9, COLOR.gold, 'left', 700);
  drawMinimap(ctx, d, 386, 23, 80, time, false);
  const qt = wrapText(ctx, d.questTitle, 86, 9, 600).slice(0, 1)[0] ?? d.questTitle;
  drawText(ctx, qt, 426, 106, 9, COLOR.cyan, 'center', 600, false);

  if (d.sideGoal && !d.tideAlert) {
    drawInnerBox(ctx, 164, 9, 160, 20, .75);
    drawText(ctx, '渡口 · ' + d.sideGoal, 244, 13, 10, '#ffd494', 'center');
  }
  // 夜潮警示：只在夜潮时出现在顶部中央
  if (d.tideAlert) {
    const blink = Math.floor(time * 4) % 2 === 0;
    drawPanel(ctx, a.panel, 160, 6, 160, 38);
    ctx.fillStyle = blink ? 'rgba(255,107,107,0.3)' : 'rgba(255,107,107,0.12)';
    ctx.fillRect(164, 10, 152, 14);
    drawText(ctx, d.tideLine, W / 2, 11, 10, '#ffd0d0', 'center', 700, false);
    drawText(ctx, d.strongholdLine, W / 2, 26, 10, COLOR.text, 'center', 600, false);
  }

  // 交互提示（紧凑）
  if (d.prompt) {
    const tw = textWidth(ctx, d.prompt, 10, 700);
    const pw = Math.min(W - 20, tw + 24);
    drawPanel(ctx, a.panel, W / 2 - pw / 2, promptY ?? 190, pw, 24);
    drawText(ctx, d.prompt, W / 2, (promptY ?? 190)+7, 10, '#ffffff', 'center', 700);
  }

  // 连段提示 + 3 技能槽（底部居中，避开左右拇指区）
  if (d.comboActive && d.comboStage !== undefined) {
    drawText(ctx, `连段 ${d.comboStage + 1}/3`, W / 2, (promptY ?? 190)+32, 9, '#ffe89a', 'center', 700);
  }
  if (promptY === undefined && d.skillSlots) drawSkillBar(ctx, a, d.skillSlots, W / 2 - 49, 234, 30, 4, time);
}

export function drawHud(ctx: CanvasRenderingContext2D, a: Assets, d: HudData, time: number, promptY?: number): void {
  if (d.touch) {
    drawTouchHud(ctx, a, d, time, promptY);
    return;
  }
  // 状态面板（左上）
  drawPanel(ctx, a.panel, 6, 6, 176, 60);
  // 等级牌（等级 = 觉醒度）
  drawInnerBox(ctx, 12, 12, 32, 38, 0.55);
  drawText(ctx, '觉醒', 28, 14, 10, COLOR.gold, 'center', 700);
  drawText(ctx, String(d.level), 28, 27, 16, '#ffffff', 'center', 800);
  // 生命 / 魔力 / 经验
  drawIcon(ctx, a.icons, 0, 46, 10);
  drawBar(ctx, 64, 11, 102, 12, d.hp / d.maxHp, '#ff8b92', '#c93345', `HP ${d.hp}/${d.maxHp}`, 10);
  drawIcon(ctx, a.icons, 1, 46, 24);
  drawBar(ctx, 64, 25, 102, 12, d.mp / d.maxMp, '#9be6ff', '#3b7fd4', `MP ${d.mp}/${d.maxMp}`, 10);
  drawIcon(ctx, a.icons, 2, 47, 40);
  drawBar(ctx, 64, 40, 102, 10, d.exp / d.expNext, '#ffe89a', '#d09a3a', `EXP ${d.exp}/${d.expNext}`);

  // 地盘面板（左上，状态面板下方）：已占据点 / 墨 / 下一夜潮 / 稳定度
  drawPanel(ctx, a.panel, 6, 68, 176, 46);
  ctx.fillStyle = d.tideAlert ? '#ff6b6b' : '#3b47a0';
  ctx.fillRect(12, 76, 6, 6);
  ctx.fillStyle = d.tideAlert ? '#ffd0d0' : '#9fa8ff';
  ctx.fillRect(13, 77, 2, 2);
  drawText(ctx, d.territoryLine, 22, 73, 10, COLOR.gold, 'left', 700, false);
  if (d.tideAlert) {
    const blink = Math.floor(time * 4) % 2 === 0;
    ctx.fillStyle = blink ? 'rgba(255,107,107,0.26)' : 'rgba(255,107,107,0.1)';
    ctx.fillRect(10, 84, 168, 14);
  }
  drawText(ctx, d.tideLine, 12, 86, 10, d.tideAlert ? '#ffc0c0' : COLOR.text, 'left', d.tideAlert ? 700 : 500, false);
  drawText(ctx, d.strongholdLine, 12, 99, 10, COLOR.textDim, 'left', 500, false);

  // 小地图（右上）
  drawPanel(ctx, a.panel, 342, 6, 132, 140);
  drawText(ctx, d.regionName, 349, 11, 11, COLOR.gold, 'left', 700);
  drawText(ctx, d.clockLabel, 467, 12, 10, COLOR.textDim, 'right', 600);
  drawMinimap(ctx, d, 350, 26, 98, time, true);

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

  if (d.sideGoal) {
    drawInnerBox(ctx, 188, 10, 148, 22, .75);
    drawText(ctx, '渡口 · ' + d.sideGoal, 262, 15, 10, '#ffd494', 'center');
  }
  // v1.6：左下武器/连段 + 3 个主动技能槽
  if (d.weaponName) {
    const combo = d.comboActive && d.comboStage !== undefined ? ` · 连段 ${d.comboStage + 1}/3` : '';
    drawText(ctx, `${d.weaponName}${combo}`, 9, 186, 10, d.comboActive ? '#ffe89a' : '#d6dcf5', 'left', 700);
  }
  if (d.skillSlots) drawSkillBar(ctx, a, d.skillSlots, 8, 200, 38, 5, time);

  // 交互提示
  if (d.prompt) {
    const tw = textWidth(ctx, d.prompt, 11, 700);
    const pw = tw + 34;
    drawPanel(ctx, a.panel, W / 2 - pw / 2, 200, pw, 28);
    drawText(ctx, d.prompt, W / 2, 208, 11, '#ffffff', 'center', 700);
  }

  // 底部按键提示：仅探索态显示；半透明深色底条保证在亮石砖/灯光上也可读
  if (d.showKeybar && d.keybarAlpha > 0.02) {
    const ka = Math.max(0, Math.min(1, d.keybarAlpha));
    ctx.globalAlpha = ka;
    ctx.fillStyle = 'rgba(8,9,22,0.84)';
    ctx.fillRect(0, 246, W, 24);
    ctx.fillStyle = 'rgba(240,199,90,0.35)';
    ctx.fillRect(0, 246, W, 1);
    drawText(
      ctx,
      'WASD 移动 · Shift 疾行 · J 连段 / K·L·U 技能槽 · H 药水 · E 交互 · B 行囊 · Esc 暂停',
      8,
      253,
      10,
      '#eef1ff',
      'left',
      600
    );
    ctx.globalAlpha = 1;
  }
}

// ---------- 任务方向指引（屏幕内标记 / 边缘箭头 + 距离） ----------
export function drawQuestGuide(ctx: CanvasRenderingContext2D, g: QuestGuide, time: number, width: number = W, height: number = H): void {
  const pulse = 0.75 + 0.25 * Math.sin(time * 6);
  if (g.onScreen) {
    const x = Math.round(g.sx);
    const y = Math.round(g.sy - 48 + Math.round(Math.sin(time * 5) * 2));
    if (Math.hypot(g.sx - width / 2, g.sy - height / 2) < 26) return;
    ctx.fillStyle = '#0b0c1a';
    ctx.fillRect(x - 6, y - 2, 12, 6);
    ctx.fillRect(x - 4, y + 4, 8, 2);
    ctx.fillRect(x - 2, y + 6, 4, 2);
    ctx.fillStyle = '#ffd45a';
    ctx.fillRect(x - 4, y, 8, 4);
    ctx.fillRect(x - 3, y + 4, 6, 2);
    ctx.fillRect(x - 1, y + 6, 2, 1);
    if (g.distTiles > 2) {
      drawText(ctx, `${g.distTiles} 格`, x, y - 14, 10, '#ffe89a', 'center', 700);
    }
    return;
  }
  // 安全区：避开左上状态/地盘面板、右侧小地图/任务栏、底部交互提示与按键条
  const x0 = 18;
  const x1 = width - (height>width ? 18 : 142);
  const y0 = height>width ? height*.22 : 114;
  const y1 = height - (height>width ? 130 : 84);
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
  const label = height>width ? `${g.distTiles} 格` : `任务目标 ${g.distTiles} 格`;
  const tw = textWidth(ctx, label, 10, 700) + 14;
  const inward = -34;
  const lx = Math.max(6, Math.min(width - tw - 6, Math.round(ex + Math.cos(g.angle) * inward - tw / 2)));
  const ly = Math.max(y0 - 12, Math.min(y1 - 12, Math.round(ey + Math.sin(g.angle) * inward - 9)));
  ctx.fillStyle = 'rgba(10,11,26,0.86)';
  ctx.fillRect(lx, ly, tw, 17);
  ctx.fillStyle = 'rgba(240,199,90,0.6)';
  ctx.fillRect(lx, ly, tw, 1);
  drawText(ctx, label, lx + tw / 2, ly + 3, 10, '#ffe89a', 'center', 700, false);
}

// ---------- 提示消息（长句自动换行，不裁切） ----------
export function drawToasts(ctx: CanvasRenderingContext2D, toasts: Toast[], combat = false): void {
  // 战斗时仅展示最新反馈，放在技能栏上方，避开角色、近敌和右侧任务栏。
  let y = combat ? 218 : 178;
  for (let i = toasts.length - 1; i >= 0; i--) {
    const t = toasts[i]!;
    const a = Math.min(1, t.t / 0.35);
    const lines = wrapText(ctx, t.text, combat ? 172 : 430, 10, 600).slice(0, 2);
    const tw = Math.max(...lines.map((l) => textWidth(ctx, l, 10, 600)), 0);
    const w = Math.min(W - 20, tw + 28);
    const h = lines.length * 13 + 7;
    if (y - h < 92) break;
    const x = W / 2 - w / 2;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,11,26,0.86)';
    ctx.fillRect(Math.round(x), y - h, Math.round(w), h);
    ctx.fillStyle = 'rgba(240,199,90,0.55)';
    ctx.fillRect(Math.round(x), y - h, 2, h);
    ctx.fillRect(Math.round(x + w - 2), y - h, 2, h);
    lines.forEach((l, li) => drawText(ctx, l, W / 2, y - h + 4 + li * 13, 10, t.color, 'center', 600));
    ctx.globalAlpha = 1;
    if (combat) break;
    y -= h + 3;
  }
}

// ---------- 对话框（80×80 高清头像 + 12px 正文） ----------
function drawCastPortrait(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cell: number, x: number, y: number, size: number): void {
  const w = img.naturalWidth / 4, h = img.naturalHeight / 4;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (cell % 4) * w + 2, Math.floor(cell / 4) * h + 2, w - 4, h - 4, x, y, size, size);
  ctx.restore();
}

export function drawDialogue(ctx: CanvasRenderingContext2D, a: Assets, dlg: DialogueState, time: number, touch = false): void {
  const line = dlg.lines[dlg.index];
  if (!line) return;
  const x = 8;
  const y = 174;
  const w = 464;
  const h = 90;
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
  if (hd) {
    drawHdPortrait(ctx, hd, ax, ay, 80);
  } else if (a.cast && cell !== undefined) {
    drawCastPortrait(ctx, a.cast, cell, ax, ay, 80);
  } else {
    // 图集不可用时沿用同一角色的像素造型。
    ctx.imageSmoothingEnabled = false;
    if (cell !== undefined) drawActor(ctx,cell,ax+40,ay+75,{sheets:a.actors,dir:'down',time,phase:0,stride:0,moving:false},2.25);
    else drawPortrait(ctx, a.portraits, line.portrait % 16, ax + 12, ay + 12, 56);
  }
  ctx.strokeStyle = COLOR.gold;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ax - 2.5, ay - 2.5, 84, 84);

  // 名牌（头像右侧上方，不遮挡头像）
  const nw = Math.max(78, textWidth(ctx, line.speaker, 12, 700) + 26);
  drawPanel(ctx, a.panel, x + 100, y - 10, nw, 24);
  drawText(ctx, line.speaker, x + 100 + nw / 2, y - 4, 12, COLOR.gold, 'center', 700);

  // 正文：12px 优先；超过 4 行时降到 11px，保证 5 行内完整显示、长句自动换行
  const textX = x + 100;
  const maxW = w - 100 - 16;
  let fs = 12;
  let lh = 16;
  let wrapped = wrapText(ctx, line.text, maxW, fs, 600);
  if (wrapped.length > 4) {
    fs = 11;
    lh = 14;
    wrapped = wrapText(ctx, line.text, maxW, fs, 600);
  }
  const maxLines = fs === 12 ? 4 : 5;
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
  // 继续指示
  const done = visible.length >= line.text.length;
  if (done && Math.floor(time * 3) % 2 === 0) {
    drawText(ctx, '▼', x + w - 18, y + h - 20, 12, COLOR.gold, 'center', 700);
  }
  drawText(ctx, touch ? '点击屏幕继续' : 'E / 空格 继续 · Esc 补全本句', x + w - 12, y + 7, 10, COLOR.textDim, 'right', 500);
}

// ---------- 标题界面 ----------
export function drawTitleScreen(ctx: CanvasRenderingContext2D, a: Assets, time: number, touch = false, menu?: TitleMenuView): void {
  const aiTitle = a.env?.title ?? null;
  if (aiTitle) {
    // AI 标题全景（豆包 Seedream 5.0 Flash → 480×270，最近邻 1:1）：晨星镇夜景 + 右侧未加载故障区
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(aiTitle, 0, 0, aiTitle.naturalWidth || W, aiTitle.naturalHeight || H, 0, 0, W, H);
    // 可读性暗幕：顶部标题、中央菜单、底部操作条（不遮住左右两侧的城镇/森林/故障边缘）
    const topGrad = ctx.createLinearGradient(0, 0, 0, 108);
    topGrad.addColorStop(0, 'rgba(5,6,20,0.66)');
    topGrad.addColorStop(0.62, 'rgba(5,6,20,0.40)');
    topGrad.addColorStop(1, 'rgba(5,6,20,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 108);
    const menuBg = ctx.createLinearGradient(96, 0, 384, 0);
    menuBg.addColorStop(0, 'rgba(5,6,20,0)');
    menuBg.addColorStop(0.16, 'rgba(5,6,20,0.42)');
    menuBg.addColorStop(0.84, 'rgba(5,6,20,0.42)');
    menuBg.addColorStop(1, 'rgba(5,6,20,0)');
    ctx.fillStyle = menuBg;
    ctx.fillRect(96, 106, 288, 114);
    const botGrad = ctx.createLinearGradient(0, 190, 0, 270);
    botGrad.addColorStop(0, 'rgba(5,6,20,0)');
    botGrad.addColorStop(0.55, 'rgba(5,6,20,0.26)');
    botGrad.addColorStop(1, 'rgba(5,6,20,0.55)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 190, W, 80);
  } else {
    // 程序化回退（AI 标题全景缺失时）：像素风天空色带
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
  drawActor(ctx,1,31,232,{sheets:a.actors,dir:'down',time,phase:0,stride:0,moving:false},2);
  // 史莱姆（弹跳，2 倍）——右下前景，避开右侧未加载边缘
  {
    const frame = Math.floor(time * 3) % 4;
    const bounce = frame === 1 ? -4 : frame === 3 ? -2 : 0;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = 'rgba(4,6,16,0.45)';
    ctx.fillRect(388, 243, 40, 5);
    drawSpriteFrame(ctx, a.sprites.slime, frame, 0, 390, 184 + bounce, 48, 64);
  }
  // 标题
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const ty = 26;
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
  ctx.fillRect(W / 2 - 180, ty + 16, 4, 4);
  ctx.fillRect(W / 2 + 176, ty + 16, 4, 4);
  drawText(ctx, "— P I X E L ' S   E N D —", W / 2, 66, 10, COLOR.cyan, 'center', 700);
  drawText(ctx, '掉进一幅没画完的画，成了画里的墨', W / 2, 80, 12, '#f0ecfa', 'center', 600);
  drawText(ctx, '右缘 = 未加载区域 · 取景框 480×270 / 每页 96×96 格 · 4×4 页', W / 2, 96, 10, '#cfd5ee', 'center', 500);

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
      drawText(ctx, '▶', TITLE_UI.x + 10, iy + 9, 10, COLOR.gold, 'left', 700);
    }
    if (it.sub) {
      drawText(ctx, it.label, W / 2, iy + 2, 12, it.disabled ? '#9299b8' : active ? '#fff6d8' : '#dedac9', 'center', active ? 800 : 600);
      drawText(ctx, it.sub, W / 2, iy + 16, 10, it.disabled ? 'rgba(165,175,205,0.85)' : 'rgba(214,222,246,0.95)', 'center', 500, false);
    } else {
      drawText(ctx, it.label, W / 2, iy + 7, 13, it.disabled ? '#9299b8' : active ? '#fff6d8' : '#dedac9', 'center', active ? 800 : 600);
    }
  }

  // 操作说明条（触屏模式右移让出右下虚拟按键区，避免遮挡）
  if (touch) {
    drawPanel(ctx, a.panel, 22, 206, 348, 42, 0.96);
    drawText(ctx, '左下摇杆移动 · 右下按键战斗 / 交互 / 改写', 196, 212, 10, COLOR.text, 'center', 600);
    drawText(ctx, '摇杆上下选择 · 挥剑确认 · 点击菜单', 196, 228, 10, COLOR.textDim, 'center', 600);
    drawText(ctx, '豆包 Seedream 5.0 Flash 美术', 8, 254, 10, '#c6cde6', 'left', 500);
    drawText(ctx, VERSION + ' · 第一页', 370, 254, 10, '#c6cde6', 'right', 500);
  } else {
    drawPanel(ctx, a.panel, 34, 206, 412, 42, 0.95);
    drawText(ctx, 'WASD 移动 · Shift 疾行 · J 斩 / K 火球 / L 改写 · H 药水 · E 交互', 240, 212, 10, COLOR.text, 'center', 600);
    drawText(ctx, '↑↓ / W S 选择 · Enter 确认 · 点击可选 · B 行囊 · Esc 暂停', 240, 228, 10, COLOR.textDim, 'center', 600);
    drawText(ctx, '豆包 Seedream 5.0 Flash 美术 · Canvas 2D / WebAudio', 8, 254, 10, '#c6cde6', 'left', 500);
    drawText(ctx, VERSION + ' · 第一页', W - 8, 254, 10, '#c6cde6', 'right', 500);
  }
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

// ---------- 行囊 / 技能 / 装备 / 角色面板（四页签，正文 10–12px） ----------
export function drawInventoryPanel(ctx: CanvasRenderingContext2D, a: Assets, view: InventoryView, time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.82)';
  ctx.fillRect(0, 0, W, H);
  const A = INV_UI;
  const { px, py, pw, ph, tabX, tabY, tabW, tabH, tabStep, tabCount, cx, cy, cw, skillStep, skillH } = A;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, '冒险者行囊', px + 16, py + 7, 15, COLOR.gold, 'left', 800);
  // 技能点徽标（右上）
  const spPulse = view.skillPoints > 0 ? 0.78 + 0.22 * Math.sin(time * 5) : 1;
  drawText(
    ctx,
    `技能点 ×${view.skillPoints}`,
    px + pw - (view.touch ? 92 : 16),
    py + 10,
    11,
    view.skillPoints > 0 ? `rgba(255,232,154,${spPulse.toFixed(2)})` : COLOR.textDim,
    'right',
    700,
    false
  );
  // 触屏：面板内右上角可点「关闭」（触屏模式下隐藏覆盖 UI 的摇杆/攻击键）
  if (view.touch) {
    drawInnerBox(ctx, px + pw - 80, py + 2, 70, 22, 0.78);
    ctx.strokeStyle = 'rgba(127,231,255,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + pw - 79.5, py + 2.5, 69, 21);
    drawText(ctx, '关闭', px + pw - 45, py + 8, 10, '#e8fbff', 'center', 700);
  }
  // 页签（1-4；Q/E 循环）
  const tabs = ['1 背包', '2 技能', '3 装备', '4 角色'];
  for (let i = 0; i < tabCount; i++) {
    const tx = tabX + i * tabStep;
    const active = view.tab === i;
    drawInnerBox(ctx, tx, tabY, tabW, tabH, active ? 0.92 : 0.48);
    if (active) {
      ctx.strokeStyle = COLOR.gold;
      ctx.lineWidth = 1;
      ctx.strokeRect(tx + 0.5, tabY + 0.5, tabW - 1, tabH - 1);
      ctx.fillStyle = COLOR.gold;
      ctx.fillRect(tx + tabW / 2 - 8, tabY + tabH - 2, 16, 2);
    }
    drawText(ctx, tabs[i]!, tx + tabW / 2, tabY + 5, 11, active ? '#fff6d8' : COLOR.textDim, 'center', active ? 700 : 500);
  }

  if (view.tab === 0) {
    // 背包：两列物品
    if (view.items.length === 0) {
      drawText(ctx, '行囊里空空如也——去镇外收集素材吧。', W / 2, cy + 54, 11, COLOR.textDim, 'center', 500);
    }
    view.items.forEach((it, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const iw = 192;
      const ix = cx + col * 200;
      const iy = cy + row * 32;
      drawInnerBox(ctx, ix, iy, iw, 30, 0.58);
      drawItemIcon(ctx, a.icons, it.icon, ix + 8, iy + 9);
      drawText(ctx, it.name, ix + 30, iy + 3, 11, COLOR.text, 'left', 700);
      drawText(ctx, `×${it.count}`, ix + iw - 8, iy + 4, 10, COLOR.gold, 'right', 700);
      drawText(ctx, it.desc, ix + 30, iy + 16, 10, COLOR.textDim, 'left', 500, false);
    });
    if (view.readHint) {
      drawInnerBox(ctx, cx, 218, cw, 24, 0.62);
      if (view.touch) {
        ctx.strokeStyle = 'rgba(127,231,255,0.6)';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, 218.5, cw - 1, 23);
      }
      drawText(ctx, view.readHint, cx + 8, 224, 10, COLOR.cyan, 'left', 600, false);
    }
  } else if (view.tab === 1) {
    // 技能页：左列 9 行（基础/主动/被动）+ 右侧详情、3 技能槽装备、加点
    const list = view.skills.slice(0, 9);
    const slotKeys = ['K', 'L', 'U'];
    list.forEach((sk, i) => {
      const iy = cy + i * skillStep;
      const selected = view.skillSel === i;
      drawInnerBox(ctx, cx, iy, A.skillListW, skillH, sk.locked ? 0.34 : selected ? 0.8 : 0.5);
      if (selected) {
        ctx.strokeStyle = Math.floor(time * 3) % 2 === 0 ? COLOR.gold : '#b8903f';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, iy + 0.5, A.skillListW - 1, skillH - 1);
        drawText(ctx, '▶', cx + 1, iy + 4, 8, COLOR.gold, 'left', 700, false);
      }
      drawIcon(ctx, a.icons, sk.icon, cx + 10, iy + 1);
      drawText(ctx, sk.name, cx + 29, iy + 4, 10, sk.locked ? COLOR.textDim : selected ? '#fff6d8' : COLOR.cyan, 'left', 700);
      const eqSlot = sk.equippedSlot ?? -1;
      if (eqSlot >= 0) {
        drawText(ctx, slotKeys[eqSlot] ?? '', cx + A.skillListW - 6, iy + 4, 9, '#ffe89a', 'right', 800);
      }
      for (let r = 0; r < sk.maxRank; r++) {
        const pxr = cx + A.skillListW - 38 + r * 8;
        ctx.fillStyle = r < sk.rank ? COLOR.gold : 'rgba(80,88,130,0.95)';
        ctx.fillRect(pxr, iy + 7, 6, 6);
        ctx.fillStyle = r < sk.rank ? '#fff6c0' : 'rgba(30,34,60,0.95)';
        ctx.fillRect(pxr, iy + 7, 6, 1);
      }
    });
    const sel = view.skills[view.skillSel];
    drawInnerBox(ctx, A.detailX - 2, A.detailY, A.detailW + 2, A.detailH, 0.58);
    if (sel) {
      drawIcon(ctx, a.icons, sel.icon, A.detailX + 2, A.detailY + 4);
      drawText(ctx, sel.name, A.detailX + 22, A.detailY + 3, 12, sel.locked ? COLOR.textDim : '#fff6d8', 'left', 800);
      drawText(ctx, sel.cost, A.detailX + 2, A.detailY + 21, 9, sel.locked ? COLOR.textDim : COLOR.gold, 'left', 700, false);
      let dy = A.detailY + 34;
      for (const line of wrapText(ctx, sel.desc, A.detailW - 8, 10, 500).slice(0, 3)) {
        drawText(ctx, line, A.detailX + 2, dy, 10, sel.locked ? 'rgba(160,170,200,0.95)' : COLOR.textDim, 'left', 500, false);
        dy += 12;
      }
      drawText(ctx, '等级', A.detailX + 2, A.detailY + 76, 9, COLOR.textDim, 'left', 600, false);
      for (let r = 0; r < sel.maxRank; r++) {
        const pxr = A.detailX + 32 + r * 11;
        ctx.fillStyle = r < sel.rank ? COLOR.gold : 'rgba(80,88,130,0.95)';
        ctx.fillRect(pxr, A.detailY + 78, 8, 8);
        ctx.fillStyle = r < sel.rank ? '#fff6c0' : 'rgba(30,34,60,0.95)';
        ctx.fillRect(pxr, A.detailY + 78, 8, 1);
      }
      drawText(ctx, '装备到技能槽（数字键 1/2/3）', A.detailX + 2, A.detailY + 98, 9, COLOR.gold, 'left', 600, false);
      const slotIds = view.skillSlots ?? [];
      for (let i = 0; i < 3; i++) {
        const bx = A.detailX + i * A.slotBtnStep;
        const by = A.slotBtnY;
        const on = !!sel.id && slotIds[i] === sel.id;
        drawInnerBox(ctx, bx, by, A.slotBtnW, A.slotBtnH, on ? 0.92 : 0.5);
        ctx.strokeStyle = on ? COLOR.gold : 'rgba(127,231,255,0.4)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, A.slotBtnW - 1, A.slotBtnH - 1);
        drawText(ctx, `槽${i + 1} ${slotKeys[i]}`, bx + A.slotBtnW / 2, by + 7, 9, on ? '#fff6d8' : COLOR.text, 'center', 700);
      }
      const by2 = A.upgradeBtnY;
      drawInnerBox(ctx, A.detailX, by2, A.upgradeBtnW, A.upgradeBtnH, sel.canUpgrade ? 0.84 : 0.42);
      const btnLabel = sel.locked
        ? '未解锁（先满足解锁条件）'
        : sel.rank >= sel.maxRank
          ? '已满级'
          : sel.canUpgrade
            ? '加点（Enter）'
            : '技能点不足';
      drawText(ctx, btnLabel, A.detailX + A.upgradeBtnW / 2, by2 + 6, 10, sel.canUpgrade ? '#fff6d8' : COLOR.textDim, 'center', 700);
      if (view.skillMsg) drawText(ctx, view.skillMsg, W / 2, 226, 10, '#fff2b0', 'center', 600, false);
    }
  } else if (view.tab === 2) {
    // 装备页 + 属性汇总（武器/时装可点击或 Enter 购买/切换）
    view.equips.slice(0, 5).forEach((eq, i) => {
      const iy = cy + i * 29;
      const selRow = view.skillSel === i;
      drawInnerBox(ctx, cx, iy, cw, 27, eq.equipped ? 0.62 : selRow ? 0.58 : 0.44);
      if (selRow) {
        ctx.strokeStyle = 'rgba(240,199,90,0.65)';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, iy + 0.5, cw - 1, 26);
      }
      drawIcon(ctx, a.icons, eq.icon, cx + 10, iy + 6);
      drawText(ctx, eq.slot, cx + 32, iy + 8, 10, COLOR.gold, 'left', 700);
      drawText(ctx, eq.name, cx + 76, iy + 2, 11, eq.equipped ? COLOR.text : 'rgba(222,226,240,0.92)', 'left', 700);
      if (eq.slot === '武器' && eq.equipped) drawInnerBox(ctx, cx + cw - 62, iy, 62, 27, .85);
      const status = eq.slot === '武器' && eq.equipped ? '换目标' : eq.equipped
        ? eq.slot === '时装'
          ? '着装'
          : '已装备'
        : eq.slot === '武器'
          ? '点击购买/切换'
          : eq.slot === '时装'
            ? '点击切换'
            : eq.slot === '已换下' || eq.slot === '已收纳'
              ? '收在行囊'
              : eq.slot === '未获得'
                ? '未获得'
                : '未持有';
      drawText(ctx, status, cx + cw - 10, iy + 4, 10, eq.equipped ? COLOR.cyan : eq.slot === '武器' || eq.slot === '时装' ? '#ffe89a' : eq.slot === '已换下' || eq.slot === '已收纳' ? '#c9b8ff' : '#9aa2c4', 'right', 700);
      drawText(ctx, eq.desc, cx + 76, iy + 15, 10, COLOR.textDim, 'left', 500, false);
    });
    const sy = 204;
    drawInnerBox(ctx, cx, sy, cw, 34, 0.58);
    view.stats.forEach((st, i) => {
      const sx = cx + 12 + i * 96;
      drawText(ctx, st.label, sx, sy + 3, 10, COLOR.textDim, 'left', 500, false);
      drawText(ctx, st.value, sx, sy + 16, 12, COLOR.text, 'left', 700, false);
    });
  } else {
    // 角色页同时展示当前服装的肖像和地图动作。
    const bx = px + 14;
    const by = 56;
    const bw = 142;
    const bh = 180;
    drawInnerBox(ctx, bx, by, bw, bh, 0.66);
    // 未完成稿底纹（铅笔格 / 青色故障点，不盖人物）
    ctx.strokeStyle = 'rgba(160,178,235,0.12)';
    ctx.lineWidth = 1;
    for (let gy = by + 20; gy < by + bh - 8; gy += 24) {
      ctx.beginPath();
      ctx.moveTo(bx + 8, gy);
      ctx.lineTo(bx + bw - 8, gy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(127,231,255,0.4)';
    ctx.fillRect(bx + 6, by + bh - 8, 6, 2);
    ctx.fillRect(bx + bw - 14, by + bh - 14, 4, 4);
    ctx.fillStyle = 'rgba(255,122,217,0.4)';
    ctx.fillRect(bx + bw - 8, by + bh - 6, 3, 3);
    const hero = view.hero;
    const cell = hero?.actor ?? 0;
    if (a.cast) {
      drawCastPortrait(ctx, a.cast, cell, bx + 6, by + 6, bw - 12);
      ctx.strokeStyle = COLOR.gold;
      ctx.strokeRect(bx + 6, by + 6, bw - 12, bw - 12);
    }
    drawActor(ctx, cell, bx + (a.cast ? 22 : bw / 2), by + bh - (a.cast ? 5 : 25),
      { sheets:a.actors, dir: 'down', time, phase: 0, stride: 0, moving: false }, a.cast ? 1.2 : 4.2);
    drawText(ctx, hero?.outfitName ?? '现代冲锋衣', bx + (a.cast ? 87 : bw / 2), by + bh - 24, 11, COLOR.gold, 'center', 700, false);

    const rx = 194;
    const rw = 238;
    drawText(ctx, '角色属性', rx, 58, 12, COLOR.gold, 'left', 800);
    ctx.fillStyle = 'rgba(240,199,90,0.35)';
    ctx.fillRect(rx, 74, rw, 1);
    if (hero) {
      const cells: [string, string][] = [
        ['觉醒度', `Lv.${hero.level}`],
        ['生命', `${hero.hp}/${hero.maxHp}`],
        ['魔力', `${hero.mp}/${hero.maxMp}`],
        ['技能点', `×${hero.skillPoints}`],
        ['挥剑 / 火球', `${hero.swordDmg} / ${hero.fireDmg}`],
        ['累计击杀', String(hero.kills)],
      ];
      cells.forEach(([label, value], i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x0 = rx + col * 122;
        const y0 = 80 + row * 29;
        drawText(ctx, label, x0, y0, 10, COLOR.textDim, 'left', 500, false);
        drawText(ctx, value, x0, y0 + 11, 12, i === 0 ? '#ffe89a' : COLOR.text, 'left', 700, false);
      });
    }
    ctx.fillStyle = 'rgba(240,199,90,0.25)';
    ctx.fillRect(rx, 174, rw, 1);
    drawText(ctx, '装备槽', rx, 180, 11, COLOR.gold, 'left', 700);
    view.equips.slice(0, 4).forEach((eq, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const ex = rx + col * 122;
      const ey = 196 + row * 23;
      drawIcon(ctx, a.icons, eq.icon, ex, ey - 1);
      const nm = eq.name.length > 9 ? `${eq.name.slice(0, 9)}…` : eq.name;
      drawText(ctx, nm, ex + 20, ey + 1, 10, eq.equipped ? COLOR.text : '#8f98b8', 'left', 600, false);
    });
  }

  const bottomHint =
    view.tab === 1
      ? view.touch
        ? '点技能行选择 · 点槽位装备 · 点加点按钮 · 右上角「关闭」'
        : 'W / S 选技能 · Enter 加点 · 1 / 2 / 3 装备到槽位 · Q / E 切页 · B 关闭'
      : view.tab === 2
        ? view.touch
          ? '点武器行确认 · 换目标可预览 · 格伦熔炉可锻造强化'
          : 'D 换目标 · W/S 选行 · Enter 确认 · 格伦熔炉可锻造强化'
        : view.touch
          ? '点击页签切换 · 点提示条读卷轴 · 右上角「关闭」'
          : 'Q / E 或 1–4 切换页签 · B / Esc 关闭 · H 使用回复药水';
  drawText(ctx, view.tab === 2 && view.skillMsg ? view.skillMsg : bottomHint, W / 2, py + ph - 20, 10, COLOR.textDim, 'center', 500);
}

// ---------- 暂停菜单 ----------
export function pauseChoiceAt(x: number, y: number, confirm: boolean): number | null {
  const left = confirm ? W / 2 - 121 : PAUSE_UI.px + 22;
  const dy = y - (confirm ? H / 2 - 7 : PAUSE_UI.py + 57);
  const step = confirm ? 28 : 30;
  if (x < left || x > W - left || dy < 0 || dy % step >= (confirm ? 24 : 25)) return null;
  const row = Math.floor(dy / step);
  return row < (confirm ? 2 : 4) ? row : null;
}

export function drawPauseMenu(ctx: CanvasRenderingContext2D, a: Assets, view: PauseView, time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.74)';
  ctx.fillRect(0, 0, W, H);
  const { px, py, pw, ph } = PAUSE_UI;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, '暂 停', W / 2, py + 9, 18, COLOR.gold, 'center', 800);
  drawText(ctx, `${view.regionName} · ${view.clockLabel}`, W / 2, py + 33, 11, COLOR.textDim, 'center', 600);
  ctx.fillStyle = 'rgba(240,199,90,0.32)';
  ctx.fillRect(px + 22, py + 49, pw - 44, 1);
  const options = ['继续冒险', '操作说明', `音效：${view.audioOn ? '开' : '关'}`, '返回标题'];
  for (let i = 0; i < options.length; i++) {
    const oy = py + 57 + i * 30;
    const sel = view.sel === i;
    drawInnerBox(ctx, px + 22, oy, pw - 44, 25, sel ? 0.88 : 0.42);
    if (sel) {
      ctx.strokeStyle = Math.floor(time * 3) % 2 === 0 ? COLOR.gold : '#b8903f';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 22.5, oy + 0.5, pw - 45, 24);
      drawText(ctx, '▶', px + 30, oy + 7, 10, COLOR.gold, 'left', 700);
    }
    drawText(ctx, options[i]!, W / 2, oy + 6, 12, sel ? '#fff6d8' : COLOR.textDim, 'center', sel ? 700 : 500);
  }
  drawText(
    ctx,
    view.touch ? '点按选项 · 继续冒险返回游戏' : 'W / S 选择 · Enter 确认 · Esc 继续',
    W / 2,
    py + ph - 19,
    10,
    COLOR.textDim,
    'center',
    500
  );

  // 返回标题二次确认
  if (view.confirm !== null) {
    ctx.fillStyle = 'rgba(5,7,18,0.78)';
    ctx.fillRect(0, 0, W, H);
    const cw = 290;
    const ch = 126;
    const cx0 = W / 2 - cw / 2;
    const cy0 = H / 2 - ch / 2;
    drawPanel(ctx, a.panel, cx0, cy0, cw, ch);
    drawText(ctx, view.saveFailed ? '进度尚未保存' : '返回标题？', W / 2, cy0 + 9, 15, COLOR.gold, 'center', 800);
    drawText(ctx, view.saveFailed ? '当前进度仍保留。请腾出存储空间后重试。' : '保存成功后返回标题，可从「继续游戏」接着玩。',
      W / 2, cy0 + 32, 10, '#eeeaf8', 'center', 500);
    const cops = ['取消', view.saveFailed ? '重试保存并返回' : '保存并返回'];
    for (let i = 0; i < 2; i++) {
      const oy = cy0 + 56 + i * 28;
      const sel = view.confirm === i;
      drawInnerBox(ctx, cx0 + 24, oy, cw - 48, 24, sel ? 0.88 : 0.4);
      if (sel) {
        ctx.strokeStyle = COLOR.gold;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx0 + 24.5, oy + 0.5, cw - 49, 23);
        drawText(ctx, '▶', cx0 + 32, oy + 7, 10, COLOR.gold, 'left', 700);
      }
      drawText(ctx, cops[i]!, W / 2, oy + 5, 11, sel ? '#fff6d8' : COLOR.textDim, 'center', sel ? 700 : 500);
    }
  }
}

export function drawHelpOverlay(ctx: CanvasRenderingContext2D, a: Assets, touch = false): void {
  ctx.fillStyle = 'rgba(5,7,18,0.86)';
  ctx.fillRect(0, 0, W, H);
  const { px, py, pw, ph } = HELP_UI;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, '操作说明', W / 2, py + 8, 16, COLOR.gold, 'center', 800);
  const rows: [string, string][] = touch
    ? [
        ['左下摇杆', '移动；推到底疾行；自动锁定最近魔物（金色准星）'],
        ['普攻', 'J 三段连击：连段窗口 + 输入缓冲；第 3 段重击击退'],
        ['3 技能槽', '火球 / 改写 / 跳斩：右下 3 键跟随技能槽（冷却显示）'],
        ['交互 / 药水', '交谈、调查、采集、落墨、推进对话 / 回复药水 +40'],
        ['行囊 / 暂停', '左上 / 右上小按钮；面板内点击行、槽位与加点按钮'],
        ['自动锁定', '技能与普攻自动对准锁定目标；离远或目标死亡自动取消'],
        ['技能页', '点技能行选择 · 点槽位装备 · 点加点按钮（技能点升级）'],
        ['装备页', '点武器行购买/切换武器 · 点时装行切换外观'],
        ['触屏布局', '横竖屏自适应，竖屏操作区位于画面下方'],
        ['点击画布', '菜单、存档槽位、对话、交易、锚点均可点击'],
      ]
    : [
        ['WASD / 方向键', '在晨星镇、野外与地牢内部移动'],
        ['Shift', '疾行；自动锁定：普攻/技能优先对准最近目标（金色准星）'],
        ['J', '三段连击（连段窗口 + 输入缓冲；第 3 段重击击退）'],
        ['K / L / U', '3 个主动技能槽（默认 火球 / 像素改写 / 跳斩）'],
        ['E / 空格', '交谈、调查、采集、落墨、进地牢、推进对话'],
        ['H', '饮用回复药水（+40 生命）'],
        ['B / Tab', '行囊：Q/E 切页 · W/S 选行 · Enter 加点/切换 · 1/2/3 装技能槽'],
        ['R', '行囊背包页：阅读旧卷轴（第 0 笔的线索）'],
        ['1 2 3 4', '行商交易：买药水 / 卖凝胶 / 卖耳朵 / 卖月光草'],
        ['Esc / P', '暂停（操作说明 / 音效 / 返回标题，进度自动保存）'],
      ];
  rows.forEach(([k, v], i) => {
    const y = py + 33 + i * 16;
    drawText(ctx, k, px + 14, y, 10, COLOR.cyan, 'left', 700);
    drawText(ctx, v, px + 124, y, 10, COLOR.text, 'left', 500);
  });
  drawText(
    ctx,
    touch ? '轻点任意处返回暂停 · L 改写由右下「改写」键触发' : '按 Esc / Enter / 点击 返回 · 标题、存档与锚点面板均支持鼠标点击',
    W / 2,
    py + ph - 17,
    10,
    COLOR.textDim,
    'center',
    500
  );
}

// ---------- 行商交易面板 ----------
export function drawShopPanel(ctx: CanvasRenderingContext2D, a: Assets, view: ShopView, _time: number): void {
  ctx.fillStyle = 'rgba(5,7,18,0.78)';
  ctx.fillRect(0, 0, W, H);
  const { px, py, pw, ph, rowY0, rowStep, rowH } = SHOP_UI;
  drawPanel(ctx, a.panel, px, py, pw, ph);
  drawText(ctx, `行商交易 · ${view.npcName}`, W / 2, py + 8, 15, COLOR.gold, 'center', 800);
  drawText(ctx, view.line, W / 2, py + 29, 10, '#f0ecfa', 'center', 500);
  drawText(ctx, `金币 ${view.coin}`, px + pw - 16, py + 29, 10, COLOR.gold, 'right', 700);
  ctx.fillStyle = 'rgba(240,199,90,0.32)';
  ctx.fillRect(px + 16, py + 44, pw - 32, 1);
  const rows: { key: string; icon: number; label: string; price: string }[] = [
    { key: '1', icon: 6, label: '购买 回复药水', price: `${POTION_PRICE} 金币` },
    { key: '2', icon: 8, label: '出售 史莱姆凝胶', price: `+${SELL_PRICES.gel} 金币` },
    { key: '3', icon: 9, label: '出售 哥布林耳', price: `+${SELL_PRICES.ear} 金币` },
    { key: '4', icon: 7, label: '出售 月光草', price: `+${SELL_PRICES.herb} 金币` },
  ];
  const counts = [view.potion, view.gel, view.ear, view.herb];
  rows.forEach((r, i) => {
    const iy = rowY0 + i * rowStep;
    drawInnerBox(ctx, px + 14, iy, pw - 28, rowH, 0.58);
    if (!view.touch) drawText(ctx, `[${r.key}]`, px + 20, iy + 7, 10, COLOR.cyan, 'left', 700);
    drawIcon(ctx, a.icons, r.icon, view.touch ? px + 24 : px + 46, iy + 4);
    drawText(ctx, r.label, px + 68, iy + 6, 11, COLOR.text, 'left', 700);
    drawText(ctx, `现有 ×${counts[i]}`, px + pw - 86, iy + 8, 10, COLOR.textDim, 'right', 500);
    drawText(ctx, r.price, px + pw - 20, iy + 6, 11, COLOR.gold, 'right', 700);
  });
  const msg = view.msg || (view.touch ? '点商品行交易 · 点击面板外离开' : '按 1 买药水 · 2/3/4 出售素材 · E / Esc 离开');
  drawText(ctx, msg, W / 2, py + ph - 22, 10, view.msg ? '#fff2b0' : COLOR.textDim, 'center', view.msg ? 700 : 500);
}

// ---------- 主线完成横幅 ----------
export function drawBanner(ctx: CanvasRenderingContext2D, a: Assets, view: BannerView): void {
  if (view.alpha <= 0.01) return;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * Math.min(1, view.alpha);
  const w = 304;
  const h = 58;
  const x = W / 2 - w / 2;
  const y = 74;
  drawPanel(ctx, a.panel, x, y, w, h);
  ctx.fillStyle = 'rgba(240,199,90,0.38)';
  ctx.fillRect(x + 18, y + 30, w - 36, 1);
  drawText(ctx, view.title, W / 2, y + 7, 14, '#ffe89a', 'center', 800);
  drawText(ctx, view.sub, W / 2, y + 37, 10, '#f0ecfa', 'center', 600);
  ctx.globalAlpha = prev;
}

// ---------- 死亡 / 重置 ----------
export function drawDeadOverlay(ctx: CanvasRenderingContext2D, a: Assets, t: number): void {
  const alpha = Math.min(0.84, t * 0.9);
  ctx.fillStyle = `rgba(10,4,14,${alpha.toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);
  if (t > 0.25) {
    drawText(ctx, '像 素 崩 坏 …', W / 2, 104, 24, COLOR.red, 'center', 800);
    drawText(ctx, '画面正把你一格一格拼回晨星镇（你不在重置名册里）', W / 2, 142, 11, COLOR.text, 'center', 600);
    drawPanel(ctx, a.panel, W / 2 - 68, 166, 136, 30);
    drawText(ctx, '请稍候 …', W / 2, 175, 11, COLOR.textDim, 'center', 600);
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
  ctx.save();
  ctx.resetTransform();
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.restore();
  ctx.globalAlpha = 1;
}

export const FORGE_UI = { x: 34, y: 44, step: 28, w: 146, okX: 202, okY: 210, okW: 236, closeX: 382 } as const;
export interface ForgeView {
  labels: string[];
  sel: number;
  rows: { name: string; need: number; have: number; source: string }[];
  tip: string;
  details: string[];
  error: string;
  msg: string;
  touch: boolean;
}

export function drawForge(ctx: CanvasRenderingContext2D, assets: Assets, v: ForgeView): void {
  const f = FORGE_UI;
  ctx.fillStyle = 'rgba(6,8,24,.76)';
  ctx.fillRect(0, 0, W, H);
  drawPanel(ctx, assets.panel, 20, 8, 440, 254);
  drawText(ctx, '格伦的熔炉', f.x, 17, 15, COLOR.gold, 'left', 800);
  drawText(ctx, v.touch ? '点配方预览，再点确认' : '1–7 / W S 预览 · Enter 确认', 250, 20, 10, COLOR.textDim, 'center', 600);
  drawInnerBox(ctx, f.closeX, 12, 64, 26);
  drawText(ctx, v.touch ? '关闭' : 'Esc 离开', f.closeX + 32, 19, 11, COLOR.text, 'center', 700);
  v.labels.forEach((label, i) => {
    const y = f.y + i * f.step;
    drawInnerBox(ctx, f.x, y, f.w, 26, i === v.sel ? .95 : .45);
    if (i === v.sel) {
      ctx.fillStyle = COLOR.gold;
      ctx.fillRect(f.x, y, 3, 26);
    }
    drawText(ctx, String(i + 1), f.x + 11, y + 6, 11, i >= 5 ? '#ddaaff' : COLOR.cyan);
    drawText(ctx, label, f.x + 28, y + 6, 11, i === v.sel ? COLOR.gold : COLOR.text);
  });
  drawInnerBox(ctx, 188, 44, 258, 162, .6);
  drawText(ctx, v.tip, 200, 51, 11, COLOR.gold);
  v.details.forEach((line, i) => drawText(ctx, line, 200, 69 + 15 * i, 10, i ? COLOR.cyan : COLOR.text));
  ctx.fillStyle = '#494969';
  ctx.fillRect(200, 103, 234, 1);
  drawText(ctx, '材料', 200, 110, 10, COLOR.textDim);
  drawText(ctx, '持有 / 所需', 295, 110, 10, COLOR.textDim, 'center');
  drawText(ctx, '来源', 356, 110, 10, COLOR.textDim);
  v.rows.forEach((r, i) => {
    const y = 128 + i * 18;
    drawText(ctx, r.name, 200, y, 11, COLOR.text);
    drawText(ctx, `${r.have} / ${r.need}`, 295, y, 11, r.have < r.need ? '#ff9480' : COLOR.green, 'center');
    drawText(ctx, r.source, 356, y, 10, COLOR.textDim);
  });
  drawText(ctx, v.error || '材料齐全', 200, 187, 10, v.error ? '#ffb29a' : COLOR.green);
  drawInnerBox(ctx, f.okX, f.okY, f.okW, 28, .85);
  ctx.strokeStyle = v.error ? '#68667e' : COLOR.gold;
  ctx.strokeRect(f.okX + .5, f.okY + .5, f.okW - 1, 27);
  drawText(ctx, v.error ? '暂不可制作' : '确认 · ' + v.labels[v.sel], 320, 217, 12, v.error ? COLOR.textDim : COLOR.gold, 'center', 700);
  drawText(ctx, v.msg || '锻造和强化后自动装备 · 离开预览不消耗材料', W / 2, 244, 10, v.msg ? COLOR.cyan : COLOR.textDim, 'center');
}
