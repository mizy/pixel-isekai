import { drawTouchVitals, drawVitals, plaque } from './vitals';
import { drawMinimap } from '../map/minimap';
import { drawQuestTracker } from '../quests/tracker';
import type { Assets } from '../../assets';
import { drawIcon } from '../../assets';
import { COLOR, CONTROL_ICONS, W } from '../../data';
import { drawInnerBox, drawPanel, drawText, textWidth } from '../components/paint';

import type { HudData, HudSkillSlot } from './view';
export type { HudData, HudSkillSlot, UiMarker } from './view';

// ---------- HUD ----------
/** 3 个主动技能槽：图标 + 键位 + MP + 冷却遮罩（桌面左下 / 触屏底部居中） */
export function drawSkillBar(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  slots: readonly HudSkillSlot[],
  x: number,
  y: number,
  size: number,
  gap: number,
  time: number,
  availableMp = Infinity,
): void {
  for (let i = 0; i < 3 && i < slots.length; i++) {
    const s = slots[i]!;
    const sx = Math.round(x + i * (size + gap));
    const compact = size < 36;
    const cooling = !s.locked && s.cd > 0.01;
    const ready = !s.locked && !cooling && availableMp >= s.mp;
    drawInnerBox(ctx, sx, y, size, size, 0.84);
    ctx.strokeStyle = ready ? s.color : '#777c99';
    ctx.lineWidth = ready ? 1.5 + Math.sin(time * 5 + i) * 0.5 : 1;
    ctx.strokeRect(sx + 0.5, y + 0.5, size - 1, size - 1);
    const opacity = ctx.globalAlpha;
    ctx.globalAlpha *= ready ? 1 : 0.64;
    drawIcon(ctx, a.icons, s.icon, sx + 10, y + 2, compact ? 1 : 1.5);
    ctx.globalAlpha = opacity;
    if (cooling) {
      const remaining = Math.min(1, s.cd / Math.max(0.01, s.cdMax));
      const height = Math.round((size - 2) * remaining);
      ctx.fillStyle = '#06071088';
      ctx.fillRect(sx + 1, y + size - 1 - height, size - 2, height);
    }
    // 遮罩之后绘字。键位、状态和消耗各占一角，短冷却不提前显示 0。
    drawText(ctx, s.key, sx + 3, y + 3, 9, ready ? COLOR.gold : COLOR.textDim, 'left', 800, false);
    const seconds = s.cd >= 1 ? String(Math.ceil(s.cd)) : Math.max(0.1, s.cd).toFixed(1);
    const status = s.locked ? '锁' : cooling ? seconds : ready ? '' : 'MP';
    if (status) drawText(ctx, status, sx + 3, y + size - 11, 9, '#fff3c4', 'left', 800);
    if (!compact && status !== 'MP')
      drawText(ctx, s.mp + 'MP', sx + size - 2, y + size - 10, 8, '#9be6ff', 'right', 700, false);
  }
}

export function drawCombatKeys(ctx: CanvasRenderingContext2D, a: Assets,
  d: Pick<HudData, 'skillSlots' | 'brush' | 'mp'>, time: number) {
  const slots = d.skillSlots ?? [];
  const skills = d.brush ? slots.filter(s => s.id !== 'rewrite') : slots;
  drawSkillBar(ctx, a, skills, 8, 200, 38, 5, time, d.mp);
  if (!d.brush) return;
  const x = W - 46;
  drawText(ctx, '画笔', x + 19, 186, 10, '#e0c9ff', 'center', 700);
  drawSkillBar(ctx, a, [d.brush], x, 200, 38, 5, time, d.mp);
}

export function hudTarget(x: number, y: number, touch: boolean, width: number) {
  const right = 474 + (touch ? Math.max(0, (width-W)/2) : 0);
  if (x >= right-96 && x <= right && y >= 6 && y < 112) return 'map';
  if (!touch && x >= 348 && x <= 474 && y >= 116 && y <= 140) return 'quest';
  return null;
}

function drawNearby(ctx: CanvasRenderingContext2D, d: HudData, time: number) {
  plaque(ctx, 378, 6, 96, 106);
  ctx.fillStyle = '#b29868';
  ctx.fillRect(381, 9, 90, 88);
  drawMinimap(ctx, d, 383, 10, 86, time, false);
  ctx.fillStyle='#172039';
  ctx.fillRect(384,11,10,11);
  drawText(ctx,'N',389,12,8,'#ffe4a3','center',700,false);
  drawText(ctx, d.clockLabel, 426, 98, 9, COLOR.textDim, 'center', 600, false);
}

/** 移动端紧凑 HUD：只保留血/魔条 + 小地图 + 任务一行 + 3 技能槽，主体画面不被遮挡 */
function drawTouchHud(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  d: HudData,
  time: number,
  promptY?: number,
  viewportWidth: number = W,
): void {
  // 左上：紧凑状态条
  drawTouchVitals(ctx, a, d, viewportWidth);
  const extra = Math.max(0, (viewportWidth - W) / 2);
  if (d.mapVisible ?? d.navigation) {
    ctx.save();
    if (extra) ctx.translate(extra, 0);
    drawNearby(ctx, d, time);
    ctx.restore();
  }
  // 夜潮警示：只在夜潮时出现在顶部中央
  if (d.tideAlert) {
    const blink = Math.floor(time * 4) % 2 === 0;
    // Use the gap between the left status bars and right minimap; no extra floating panel.
    const tideCenter = 242;
    drawPanel(ctx, a.panel, 162, 6, 160, 65);
    ctx.fillStyle = blink ? 'rgba(255,107,107,0.3)' : 'rgba(255,107,107,0.12)';
    ctx.fillRect(164, 10, 156, 14);
    drawText(ctx, d.tideLine, tideCenter, 11, 11, '#ffd0d0', 'center', 700, false);
    drawText(ctx, d.strongholdLine, tideCenter, 26, 11, COLOR.text, 'center', 600, false);
    if (d.tideDirection) drawText(ctx, d.tideDirection, tideCenter, 40, 10, COLOR.text, 'center', 700, false);
    if (d.tideRisk) drawText(ctx, d.tideRisk, tideCenter, 53, 11, '#ffe4a3', 'center', 600, false);
  }

  // 交互提示（紧凑）
  if (d.prompt) {
    const tw = textWidth(ctx, d.prompt, 10, 700);
    const pw = Math.min(W - 20, tw + 24);
    drawPanel(ctx, a.panel, W / 2 - pw / 2, promptY ?? 190, pw, 24);
    drawText(ctx, d.prompt, W / 2, (promptY ?? 190) + 7, 10, '#ffffff', 'center', 700);
  }

  // 连段提示 + 3 技能槽（底部居中，避开左右拇指区）
  if (d.comboActive && d.comboStage !== undefined) {
    drawText(ctx, `连段 ${d.comboStage + 1}/3`, W / 2, (promptY ?? 190) + 32, 9, '#ffe89a', 'center', 700);
  }
  if (!(d.mapVisible ?? d.navigation)) drawText(ctx, d.clockLabel, 470 + extra, 12, 10, COLOR.gold, 'right');
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  d: HudData,
  time: number,
  promptY?: number,
  viewportWidth: number = W,
): void {
  if (d.touch) {
    drawTouchHud(ctx, a, d, time, promptY, viewportWidth);
    return;
  }
  drawVitals(ctx, a, d, d.portraitIndex ?? 0);
  if (d.navigation && (d.captured > 0 || d.tideAlert || d.ink > 0)) {
    plaque(ctx, 6, 67, 166, d.tideAlert ? 67 : 43);
    drawText(ctx, d.territoryLine, 13, 72, 9, COLOR.gold, 'left', 700, false);
    drawText(ctx, d.tideLine, 13, 84, 9, d.tideAlert ? '#ff9f92' : COLOR.text, 'left', 700, false);
    drawText(ctx, d.strongholdLine, 13, 96, 9, COLOR.textDim, 'left', 500, false);
    if (d.tideAlert && d.tideDirection) drawText(ctx, d.tideDirection, 13, 108, 9, COLOR.text, 'left', 700, false);
    if (d.tideAlert && d.tideRisk) drawText(ctx, d.tideRisk, 13, 120, 9, '#ffe4a3', 'left', 600, false);
  }
  if (d.mapVisible ?? d.navigation) {
    drawNearby(ctx, d, time);
  } else drawText(ctx, d.clockLabel, 460, 12, 10, COLOR.gold, 'right');
  drawQuestTracker(ctx, d);
  ctx.save();
  ctx.globalAlpha = d.combatAlpha ?? 1;
  // v1.6：左下武器/连段 + 3 个主动技能槽
  if (d.weaponName) {
    const combo = d.comboActive && d.comboStage !== undefined ? ` · 连段 ${d.comboStage + 1}/3` : '';
    drawIcon(ctx, a.icons, CONTROL_ICONS.attack, 8, 182);
    drawText(ctx, `${d.weaponName}${combo}`, 27, 186, 10, d.comboActive ? '#ffe89a' : '#d6dcf5', 'left', 700);
  }
  drawCombatKeys(ctx, a, d, time);

  ctx.restore();
  // 交互提示
  if (d.prompt) {
    const tw = textWidth(ctx, d.prompt, 11, 700);
    const pw = tw + 34;
    drawPanel(ctx, a.panel, W / 2 - pw / 2, 200, pw, 28);
    drawText(ctx, d.prompt, W / 2, 208, 11, '#ffffff', 'center', 700);
  }

  // 底部按键提示：仅探索态显示；半透明深色底条保证在亮石砖/灯光上也可读
  if (d.showKeybar && !d.prompt && d.keybarAlpha > 0.02) {
    const ka = Math.max(0, Math.min(1, d.keybarAlpha));
    ctx.globalAlpha = ka;
    ctx.fillStyle = 'rgba(8,9,22,0.84)';
    ctx.fillRect(0, 246, W, 24);
    ctx.fillStyle = 'rgba(240,199,90,0.35)';
    ctx.fillRect(0, 246, W, 1);
    drawText(
      ctx,
      'WASD 移动 · Shift 疾行 · J 普攻 · K/L/U 技能 · F 画笔 · H 药水 · E 交互 · B 行囊 · Esc 暂停',
      8,
      253,
      10,
      '#eef1ff',
      'left',
      600,
    );
    ctx.globalAlpha = 1;
  }
}
