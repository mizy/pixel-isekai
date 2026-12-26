// HUD 与 HUD 级覆盖层：状态/地盘/小地图/任务追踪、技能栏、任务方向指引与提示消息。
// 公开入口：drawHud / drawTouchHud(私有) / drawSkillBar / drawQuestGuide / drawToasts 及 HudData 等公开类型。
// 状态归属：无状态，纯绘制；输入全部来自公开的 HudData / QuestGuide / Toast 快照。
// 依赖方向：ui-hud -> ui-primitives / assets / config / types（不反向依赖 ui.ts）。
import type { Assets } from '../../assets';
import { drawIcon } from '../../assets';
import type { Toast } from '../../data';
import { COLOR, H, W } from '../../data';
import { drawBar, drawInnerBox, drawPanel, drawText, textWidth, wrapText } from '../components/paint';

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
  questLines: readonly string[];
  questProgress: string;
  herbs: number;
  prompt: string | null;
  minimap: HTMLCanvasElement;
  playerX: number;
  playerY: number;
  worldSize: number;
  markers: readonly UiMarker[];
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
  exploredRows: readonly number[];
  exploreGrid: number;
  /** v1.4：发现点 / 区域进度 */
  discoveryLine: string;
  /** 是否在触屏模式（底栏 / 提示文案用） */
  touch?: boolean;
  /** v1.6：3 个主动技能槽（图标 + 冷却 + 键位） */
  skillSlots?: readonly HudSkillSlot[];
  /** v1.6：当前武器名与连段状态 */
  weaponName?: string;
  comboStage?: number;
  comboActive?: boolean;
  /** v1.6：锁定目标名（无目标为空） */
  lockName?: string | null;
}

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
    if (size >= 36)
      drawText(
        ctx,
        `${s.mp}MP`,
        sx + size - 3,
        y + size - 10,
        8,
        s.locked ? COLOR.textDim : '#9be6ff',
        'right',
        700,
        false,
      );
    if (s.locked) {
      ctx.fillStyle = 'rgba(8,9,22,0.5)';
      ctx.fillRect(sx + 1, y + 1, size - 2, size - 2);
      drawText(ctx, '锁', sx + size / 2, y + size / 2 - 5, 10, '#c9d2e8', 'center', 700);
    } else if (s.cd > 0.01) {
      const p = Math.max(0, Math.min(1, s.cd / Math.max(0.01, s.cdMax)));
      ctx.fillStyle = 'rgba(6,7,16,0.68)';
      ctx.fillRect(sx + 1, y + 1 + Math.round((size - 2) * (1 - p)), size - 2, Math.round((size - 2) * p));
      drawText(
        ctx,
        s.cd >= 1 ? String(Math.ceil(s.cd)) : s.cd.toFixed(1),
        sx + size / 2,
        y + size / 2 - 6,
        size >= 36 ? 12 : 10,
        '#fff3c4',
        'center',
        800,
      );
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
  showDiscovery: boolean,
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
          ctx.fillRect(
            mx + Math.floor(cx * cell),
            my + Math.floor(cz * cell),
            Math.ceil(cell),
            Math.ceil(cell),
          );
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
  if (showDiscovery)
    drawText(ctx, d.discoveryLine, mx + ms / 2, my + ms + 3, 9, COLOR.textDim, 'center', 600, false);
}

/** 移动端紧凑 HUD：只保留血/魔条 + 小地图 + 任务一行 + 3 技能槽，主体画面不被遮挡 */
function drawTouchHud(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  d: HudData,
  time: number,
  promptY?: number,
): void {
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
    drawInnerBox(ctx, 164, 9, 160, 20, 0.75);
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
    drawText(ctx, d.prompt, W / 2, (promptY ?? 190) + 7, 10, '#ffffff', 'center', 700);
  }

  // 连段提示 + 3 技能槽（底部居中，避开左右拇指区）
  if (d.comboActive && d.comboStage !== undefined) {
    drawText(ctx, `连段 ${d.comboStage + 1}/3`, W / 2, (promptY ?? 190) + 32, 9, '#ffe89a', 'center', 700);
  }
  if (promptY === undefined && d.skillSlots) drawSkillBar(ctx, a, d.skillSlots, W / 2 - 49, 234, 30, 4, time);
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  a: Assets,
  d: HudData,
  time: number,
  promptY?: number,
): void {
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
  drawText(
    ctx,
    d.tideLine,
    12,
    86,
    10,
    d.tideAlert ? '#ffc0c0' : COLOR.text,
    'left',
    d.tideAlert ? 700 : 500,
    false,
  );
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
    drawInnerBox(ctx, 188, 10, 148, 22, 0.75);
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
      600,
    );
    ctx.globalAlpha = 1;
  }
}

// ---------- 任务方向指引（屏幕内标记 / 边缘箭头 + 距离） ----------
export function drawQuestGuide(
  ctx: CanvasRenderingContext2D,
  g: QuestGuide,
  time: number,
  width: number = W,
  height: number = H,
): void {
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
  const x1 = width - (height > width ? 18 : 142);
  const y0 = height > width ? height * 0.22 : 114;
  const y1 = height - (height > width ? 130 : 84);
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
  const label = height > width ? `${g.distTiles} 格` : `任务目标 ${g.distTiles} 格`;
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
