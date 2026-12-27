import type { Assets } from '../../assets';
import { COLOR, H, W } from '../../data';
import { drawPanel, drawText } from '../components/paint';
import type { HudSkillSlot } from './status';

export { drawBar, drawInkIcon, drawInnerBox, drawItemIcon, drawPanel, drawText, textWidth, wrapText } from '../components/paint';
export { drawTitleScreen, drawTitleBackdrop, TITLE_UI } from '../components/title';
export type { TitleMenuItem, TitleMenuView } from '../components/title';
export { drawInventoryPanel, INV_UI } from '../inventory/panels';
export type { InventorySkillRow, InventoryView } from '../inventory/panels';
export { drawHud, drawSkillBar } from './status';
export type { HudData, HudSkillSlot, UiMarker } from './status';

export interface SlotsView {
  mode: 'new' | 'manage';
  slots: readonly { summary: string | null }[];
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
  rows: readonly { key: string; label: string; cost: string; disabled: boolean; detail?: string; alert?: boolean }[];
  /** Read-only resource, investment and travel decision context. */
  decision?: readonly string[];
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
  potions: number;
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
  skillSlots?: readonly HudSkillSlot[];
  brush?: HudSkillSlot;
  weaponName?: string;
  comboStage?: number;
  comboActive?: boolean;
}

export const SLOTS_UI = Object.freeze({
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
  btnH: 32,
  btnOffY: 2,
  footX: Object.freeze([66, 184, 302] as const),
  footY: 192,
  footW: 112,
  footH: 32,
  confirmW: 280,
  confirmH: 118,
  confirmBtnX: 24,
  confirmBtnW: 108,
  confirmBtnY: 66,
  confirmBtnH: 32,
  confirmBtnGap: 16,
} as const);
export const ANCHOR_UI = Object.freeze({
  px: 48,
  py: 20,
  pw: 384,
  ph: 232,
  rowX: 64,
  rowY0: 90,
  rowStep: 23,
  rowW: 352,
  rowH: 22,
} as const);
export const ENDING_UI = Object.freeze({ btnY: 228, btnH: 26, btnW: 136, btnGap: 16 } as const);

export { drawBanner, drawToasts, type BannerView } from './notices';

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
    const x = Math.floor((Math.sin(i * 33.3 + time * 9) * 0.5 + 0.5) * W);
    const w = 20 + Math.floor(Math.abs(Math.sin(i * 7.1)) * 90);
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
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
  ctx.globalAlpha = 1;
}
