import { drawVitals, plaque } from './vitals';
import type { QuestGuide } from '../quests/guide';
import { drawQuestTracker, type KnownPoiView } from '../quests/tracker';
import type { Assets } from '../../assets';
import { drawIcon } from '../../assets';
import { COLOR, CONTROL_ICONS, W } from '../../data';
import { drawBar, drawInnerBox, drawPanel, drawText, textWidth } from '../components/paint';

export interface UiMarker {
  x: number;
  y: number;
  color: string;
  size?: number;
  blink?: boolean;
  outline?: string;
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
  navigation?: boolean;
  combatAlpha?: number;
  portraitIndex?: number;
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
  /** 与小地图粉色支线标记同一目标的方位和直线距离，不是可通行路径。 */
  sideHint?: string;
  sideShared?: boolean;
  /** Only already discovered, not yet completed POIs; no route claim or undiscovered coordinates. */
  knownPoi?: KnownPoiView | null;
  valleyDirection?: string;
  questTitle: string;
  questLines: readonly string[];
  questProgress: string;
  herbs: number;
  potions: number;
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
  /** 与受袭墨锚红标一致的方位、直线距离和当前失败后果。 */
  tideDirection: string;
  tideRisk: string;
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
  brush?: HudSkillSlot;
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

function drawFerryClue(ctx: CanvasRenderingContext2D, d: HudData, touch: boolean): void {
  if (!d.sideGoal || d.tideAlert) return;
  // 两行只占原HUD顶部安全区，粉标/方位来自同一支线目标，金色主线箭头保持不变。
  const x = touch ? 164 : 174;
  const w = touch ? 206 : 178;
  const center = x + w / 2;
  drawInnerBox(ctx, x, 7, w, 28, 0.75);
  const title = `渡口支线 · ${d.sideShared ? '与主线同一墨锚' : d.sideHint || '可选'}`;
  drawText(ctx, title, center, 9, 9, COLOR.sideQuest, 'center', 800);
  drawText(ctx, d.sideGoal, center, 21, 10, COLOR.text, 'center', 600);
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
    // A two-pixel POI must retain its own color rather than turn entirely white.
    if (sz >= 3) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(cx, cy, Math.min(2, sz), Math.min(2, sz));
    }
    if (m.outline) {
      ctx.strokeStyle = m.outline;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 1.5, cy - 1.5, sz + 3, sz + 3);
    }
  }
  const ppx = Math.round(mx + d.playerX * sc);
  const ppy = Math.round(my + d.playerY * sc);
  ctx.fillStyle = '#070812';
  ctx.fillRect(ppx - 4, ppy - 4, 9, 9);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ppx - 3, ppy - 3, 7, 7);
  ctx.fillStyle = COLOR.cyan;
  ctx.fillRect(ppx - 1, ppy - 1, 3, 3);
  // 全局小地图在镇内尺度下，支线点会与玩家方框重叠。按真实坐标保留粉色轮廓，
  // 不挪动点、不遮盖玩家中心，远处仍沿用原有方块与脉冲。
  for (const m of d.markers) {
    if (m.color !== COLOR.sideQuest && m.outline !== COLOR.sideQuest) continue;
    const sx = Math.round(mx + m.x * sc);
    const sy = Math.round(my + m.y * sc);
    if (Math.abs(sx - ppx) > 5 || Math.abs(sy - ppy) > 5) continue;
    ctx.strokeStyle = COLOR.sideQuest;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx - 4.5, sy - 4.5, 9, 9);
    // 如果支线轮廓穿过玩家中心，重绘其原有青色定位点。
    ctx.fillStyle = COLOR.cyan;
    ctx.fillRect(ppx - 1, ppy - 1, 3, 3);
  }
  if (showDiscovery)
    drawText(ctx, d.discoveryLine, mx + ms / 2, my + ms + 4, 8, COLOR.textDim, 'center', 600, false);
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

  if (d.navigation) {
  // 右上：小地图 + 任务标题一行
  drawPanel(ctx, a.panel, 378, 6, 96, d.knownPoi ? 151 : d.valleyDirection ? 136 : 112);
  drawText(ctx, d.regionName, 384, 10, 9, COLOR.gold, 'left', 700);
  drawMinimap(ctx, d, 386, 23, 80, time, false);
  drawQuestTracker(ctx, a, d, true);

  drawFerryClue(ctx, d, true);
  }
  // 夜潮警示：只在夜潮时出现在顶部中央
  if (d.tideAlert) {
    const blink = Math.floor(time * 4) % 2 === 0;
    // Use the gap between the left status bars and right minimap; no extra floating panel.
    const tideCenter = 264;
    drawPanel(ctx, a.panel, 160, 6, 208, 65);
    ctx.fillStyle = blink ? 'rgba(255,107,107,0.3)' : 'rgba(255,107,107,0.12)';
    ctx.fillRect(164, 10, 200, 14);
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
  if (!d.navigation) drawText(ctx, d.clockLabel, 370, 12, 10, COLOR.gold);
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
  drawVitals(ctx, a, d, d.portraitIndex ?? 0);
  if (d.navigation) {
  if (d.captured > 0 || d.tideAlert || d.ink > 0) {
    plaque(ctx, 6, 67, 166, d.tideAlert ? 67 : 43);
    drawText(ctx, d.territoryLine, 13, 72, 9, COLOR.gold, 'left', 700, false);
    drawText(ctx, d.tideLine, 13, 84, 9, d.tideAlert ? '#ff9f92' : COLOR.text, 'left', 700, false);
    drawText(ctx, d.strongholdLine, 13, 96, 9, COLOR.textDim, 'left', 500, false);
    if (d.tideAlert && d.tideDirection) drawText(ctx, d.tideDirection, 13, 108, 9, COLOR.text, 'left', 700, false);
    if (d.tideAlert && d.tideRisk) drawText(ctx, d.tideRisk, 13, 120, 9, '#ffe4a3', 'left', 600, false);
  }

  plaque(ctx, 360, 6, 114, 116);
  drawText(ctx, d.regionName, 366, 11, 9, COLOR.gold, 'left', 700, false);
  drawText(ctx, d.clockLabel, 468, 11, 8, COLOR.textDim, 'right', 600, false);
  drawMinimap(ctx, d, 376, 23, 82, time, true);

  drawQuestTracker(ctx, a, d, false);

  drawFerryClue(ctx, d, false);
  } else drawText(ctx, d.clockLabel, 460, 12, 10, COLOR.gold, 'right');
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
