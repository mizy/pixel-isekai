import { drawActor } from '../../animation';
// 统一的像素 UI 层：全部绘制在 480×270 逻辑画布上，随画布整数放大。
// 绘制基元（ui-primitives）、HUD（ui-hud）、标题界面（ui-title）与行囊面板（ui-inventory）已拆出，本文件保留公开导出以兼容调用方。
import type { Assets } from '../../assets';
import { CAST_CELL, drawHdPortrait, drawIcon, drawPortrait, portraitHdImage } from '../../assets';
import type { DialogueState } from '../../data';
import { COLOR, H, W } from '../../data';
import { POTION_PRICE, SELL_PRICES } from '../../economy';
import { drawCastPortrait, drawInnerBox, drawPanel, drawText, textWidth, wrapText } from '../components/paint';
import type { HudSkillSlot } from './status';

export { drawBar, drawInkIcon, drawInnerBox, drawItemIcon, drawPanel, drawText, textWidth, wrapText } from '../components/paint';
export { drawTitleScreen, TITLE_UI } from '../components/title';
export type { TitleMenuItem, TitleMenuView } from '../components/title';
export { drawInventoryPanel, INV_UI } from '../inventory/panels';
export type { InventorySkillRow, InventoryView } from '../inventory/panels';
export { drawHud, drawQuestGuide, drawSkillBar, drawToasts } from './status';
export type { HudData, HudSkillSlot, QuestGuide, UiMarker } from './status';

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
  rows: readonly { key: string; label: string; cost: string; disabled: boolean }[];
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
  skillSlots?: readonly HudSkillSlot[];
  weaponName?: string;
  comboStage?: number;
  comboActive?: boolean;
}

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

// ---------- 对话框（80×80 高清头像 + 12px 正文） ----------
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
    500,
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
    drawText(
      ctx,
      view.saveFailed ? '当前进度仍保留。请腾出存储空间后重试。' : '保存成功后返回标题，可从「继续游戏」接着玩。',
      W / 2,
      cy0 + 32,
      10,
      '#eeeaf8',
      'center',
      500,
    );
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
    500,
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

export const FORGE_UI = { x: 34, y: 44, step: 28, w: 146, okX: 202, okY: 210, okW: 236, closeX: 382 } as const;
export interface ForgeView {
  labels: readonly string[];
  sel: number;
  rows: readonly { name: string; need: number; have: number; source: string }[];
  tip: string;
  details: readonly string[];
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
    drawInnerBox(ctx, f.x, y, f.w, 26, i === v.sel ? 0.95 : 0.45);
    if (i === v.sel) {
      ctx.fillStyle = COLOR.gold;
      ctx.fillRect(f.x, y, 3, 26);
    }
    drawText(ctx, String(i + 1), f.x + 11, y + 6, 11, i >= 5 ? '#ddaaff' : COLOR.cyan);
    drawText(ctx, label, f.x + 28, y + 6, 11, i === v.sel ? COLOR.gold : COLOR.text);
  });
  drawInnerBox(ctx, 188, 44, 258, 162, 0.6);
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
  drawInnerBox(ctx, f.okX, f.okY, f.okW, 28, 0.85);
  ctx.strokeStyle = v.error ? '#68667e' : COLOR.gold;
  ctx.strokeRect(f.okX + 0.5, f.okY + 0.5, f.okW - 1, 27);
  drawText(ctx, v.error ? '暂不可制作' : '确认 · ' + v.labels[v.sel], 320, 217, 12, v.error ? COLOR.textDim : COLOR.gold, 'center', 700);
  drawText(ctx, v.msg || '锻造和强化后自动装备 · 离开预览不消耗材料', W / 2, 244, 10, v.msg ? COLOR.cyan : COLOR.textDim, 'center');
}
