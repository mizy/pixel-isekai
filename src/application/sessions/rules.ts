import type { Dir, Monster } from '../../data';
import { WEAPON_BY_ID, type ActiveSkillId, type StrongholdId } from '../../data';
import { RESOURCE } from '../../economy';
import { type Inventory } from '../../inventory';
import { ST } from '../../story';
import type { HudData } from '../../ui';
import { type DungeonData } from '../../world';

export type Mode =
  | 'title'
  | 'prologue'
  | 'slots'
  | 'play'
  | 'dialogue'
  | 'panel'
  | 'pause'
  | 'help'
  | 'dead'
  | 'forge'
  | 'shop'
  | 'anchor'
  | 'ending';

export type PrologueMode = 'none' | 'watched' | 'skipped';

/** Read-only HUD frame for alternate presentation surfaces (e.g. the WebGPU preview overlay). */
export interface HudView {
  /** Frozen snapshot of UI.drawHud inputs; live game collections are copied, not exposed. */
  readonly data: Readonly<HudData>;
  /** Logical HUD top offset in 480×270 coordinates, matching the Canvas 2D hudTransform(). */
  readonly hudTop: number;
  /** Prompt y passed to UI.drawHud in portrait/touch layouts; undefined in landscape. */
  readonly promptY?: number;
}

export interface TideState {
  active: boolean;
  strongholdId: StrongholdId | null;
  timeLeft: number;
  waveTotal: number;
  waveLeft: number;
  damaged: boolean;
}

export type DungeonState = ActiveDungeon;
interface ActiveDungeon {
  data: DungeonData;
  monsters: Monster[];
  boss: Monster | null;
  bossStarted: boolean;
  bossDefeatedHere: boolean;
  entered: boolean;
}

// 装备真实加成（目标：行囊/装备页描述、属性栏、HUD 与实战数值一致）
// v1.2：新档 60 HP / 0 金币 / 现代冲锋衣；学徒短剑 +2 攻（12 金币，格伦）；旧冒险装 +10 HP（8 金币，莉莉）
export const BASE_HP = 60;

export const SWORD_BASE_DMG = 4;

export const CLOAK_HP_BONUS = 10;

export const AMULET_MP_REGEN = 0.4;

export const BASE_MP_REGEN = 1.6;

export const BOOTS_SPEED_BONUS = 0.1;

export const SWORD_PRICE = WEAPON_BY_ID.apprentice_sword.price;

export const OUTFIT_PRICE = 8;

export const ITEM_NAME: Record<keyof Inventory, string> = Object.freeze({
  ...RESOURCE,
  potion: '回复药水',
  ink: '墨',
  scroll: '旧卷轴',
  crown: '哥布林王冠',
});

// 觉醒与技能
export const SKILL_MAX_RANK = 3;

export const REWRITE_CD = 6;

/** 区域名（与 regionName() 的返回值一致，用于探索计数） */
export const REGION_NAMES = [
  '晨星镇',
  '农田',
  '药草园',
  '月影池塘',
  '西北遗迹',
  '星界传送门',
  '东部森林',
  '腐朽地牢',
  '月影河畔',
  '世界边缘',
  '镇外荒野',
] as const;

export const MAX_STAGE = 10;

export const RECAPTURE_STAGE = ST.ANCHORS;

export const NEXT_CANVAS_LINE = 'NEXT CANVAS: ? / 96×96 GRID · 1536×1536 / UNTITLED';

// 技能索引（v1.6：基础斩击 + 6 个主动技能 + 2 个被动）
export type SkillKey =
  'slash' | 'fire' | 'ward' | 'step' | 'rewrite' | 'jumpSlash' | 'starlight' | 'gust' | 'crescent';

export const SKILL_KEYS: readonly SkillKey[] = Object.freeze([
  'slash',
  'fire',
  'rewrite',
  'jumpSlash',
  'starlight',
  'gust',
  'crescent',
  'ward',
  'step',
]);

/** 3 段普攻基础参数（会被武器 speed / comboScale / reach / knockback 修正） */
export const COMBO_BASE = [
  { dur: 0.34, hitAt: 0.1, reach: 1.0, dmg: 1.0, kb: 5, heavy: false, dot: 0.05, sweep: 1.9, lunge: 4 },
  { dur: 0.36, hitAt: 0.11, reach: 1.06, dmg: 1.15, kb: 6, heavy: false, dot: -0.15, sweep: 2.5, lunge: 6 },
  { dur: 0.52, hitAt: 0.17, reach: 1.24, dmg: 1.7, kb: 15, heavy: true, dot: -0.5, sweep: 3.6, lunge: 10 },
] as const;

/** 连段窗口（秒）：上一段收招后仍可继续下一段 */
export const COMBO_WINDOW = 0.62;

/** 普攻命中后可提前接下一段/技能的取消宽限（秒） */
export const COMBO_CANCEL_GRACE = 0.06;

/** 自动锁定参数 */
export const LOCK_RANGE = 158;

export const LOCK_CANCEL_RANGE = 238;

export const LOCK_HOLD = 1.25;

export const LOCK_SWITCH_WEIGHT = 26;

export interface SlashArcFx {
  x: number;
  y: number;
  angle: number;
  radius: number;
  sweep: number;
  color: string;
  accent: string;
  t: number;
  maxT: number;
  kind: 'arc' | 'ring' | 'burst' | 'hit';
  reverse: boolean;
}

export interface PendingSkill {
  id: ActiveSkillId;
  t: number;
  windup: number;
  recover: number;
  target: Monster | null;
}

export interface JumpState {
  t: number;
  total: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  dmg: number;
  radius: number;
  color: string;
  accent: string;
}

export type DashState = ActiveDash;
interface ActiveDash {
  t: number;
  vx: number;
  vy: number;
  dmg: number;
  color: string;
  hit: Set<Monster>;
}

export interface Landmark {
  name: string;
  x: number;
  y: number;
  r: number;
}

export interface PlayerState {
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  animT: number;
  attackT: number;
  castT: number;
  hurtT: number;
  flashT: number;
  phase: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  level: number;
  exp: number;
  expNext: number;
  invulnT: number;
  attackCd: number;
  castCd: number;
  /** 像素改写冷却与屏障剩余时间 */
  rewriteCd: number;
  barrierT: number;
  /** v1.6：3 段连击状态 */
  attackStage: number;
  attackHitDone: boolean;
  attackDur: number;
  attackHitAt: number;
  attackElapsed: number;
  comboNext: number;
  comboT: number;
  /** v1.6：每个主动技能独立冷却 */
  skillCd: Record<ActiveSkillId, number>;
  /** v1.6：星辉护体护盾剩余时间与可挡次数 */
  starlightT: number;
  starlightCharges: number;
  /** v1.6：技能后摇剩余 */
  recoverT: number;
}

export function dirFromVec(dx: number, dy: number): Dir {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

export function clockText(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  const period = h >= 19 || h < 5 ? '夜' : h < 7 ? '晨' : h < 17 ? '昼' : '黄昏';
  return `${period} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function nightFactorAt(hours: number): number {
  const h = ((hours % 24) + 24) % 24;
  if (h >= 21 || h < 5) return 1;
  if (h >= 18) return (h - 18) / 3;
  if (h < 7) return 1 - (h - 5) / 2;
  return 0;
}

// 首站使用 NPC 出生点。沿同一组路标原路往返，避免换班时直穿摊位、房屋和水渠。
export const townRoutes: Record<string, { stops: [number, number][]; leave: number; returnAt: number }> =
  Object.freeze({
    balo: {
      stops: [
        [159, 160],
        [159, 168],
        [152, 168],
      ],
      leave: 21,
      returnAt: 7,
    },
    tom: {
      stops: [
        [167, 162],
        [167, 168],
        [166, 171],
        [166, 180],
        [169, 181],
      ],
      leave: 18,
      returnAt: 8,
    },
    pip: {
      stops: [
        [166, 181],
        [166, 167],
        [166, 162],
      ],
      leave: 9,
      returnAt: 17,
    },
    bain: {
      stops: [
        [159, 139],
        [159, 145],
        [159, 152],
      ],
      leave: 0,
      returnAt: 0,
    },
  });
