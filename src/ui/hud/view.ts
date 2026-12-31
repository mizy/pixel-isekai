import type { QuestGuide } from '../quests/guide';
export type KnownPoiView = Readonly<{ count: number; name: string; direction: string }>;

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
  mapVisible?: boolean;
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
  fog?: HTMLCanvasElement;
  heading?: number;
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
