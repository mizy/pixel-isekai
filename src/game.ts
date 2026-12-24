import { bloom, impact, plazaLight, sigil } from './radiance';
import { drawActor } from './actors';
// 游戏核心：状态机、玩家、NPC、魔物、任务、据点/夜潮、地牢、序章、终章、存档、对话、交易与渲染调度
import {
  CAST_CELL, drawMonsterSprite,
  type Assets,
} from './assets';
import { ITEM_LIMITS, quoteAction, RESOURCE, SELL_PRICES, SOURCE, type Action, type Economy, type Inventory } from './economy';
import { advanceQuest, getQuestView, type QuestState } from './sidequest';
import { AudioEngine } from './audio';
import { COLOR, DIR_VEC, H, TILE, W, WORLD } from './config';
import { createDungeon, type DungeonData } from './dungeon';
import type { Input } from './input';
import { DEFAULT_OUTFIT_ID, OUTFIT_BY_ID, isOutfitId, type OutfitId } from './outfits';
import { drawModernInset, PrologueScene, SKIP_RECT } from './prologue';
import {
  ACTIVE_SKILL_BY_ID,
  ACTIVE_SKILL_RANK_KEY,
  ACTIVE_SKILLS,
  DEFAULT_SKILL_SLOTS,
  SKILL_SLOT_KEYS,
  SKILL_SLOT_LABELS,
  type ActiveSkillId,
} from './skills';
import { DEFAULT_WEAPON_ID, WEAPON_BY_ID, resolveWeaponStats, MAX_REFINE, WEAPONS, isWeaponId, type WeaponDef, type WeaponId } from './weapons';
import type { TouchButtonId, TouchHudState, TouchSkillState } from './touch';
import {
  capturedCount,
  defaultSave,
  deleteSlot,
  formatPlayTime,
  listSlots,
  normalizeSave,
  parseSaveJson,
  readSlot,
  SAVE_VERSION,
  summarizeSave,
  writeSlot,
  type SaveData,
  type SaveFlags,
  type StrongholdSave,
} from './save';
import {
  FORTIFY_COST,
  INK_CAPTURE_COST,
  STABILITY_MAX,
  STRONGHOLDS,
  STRONGHOLD_BY_ID,
  SUPPLY_COOLDOWN_HOURS,
  SUPPRESS_RADIUS,
  TIDE_DURATION,
  TIDE_HOURS,
  YIELD_AMOUNT,
  YIELD_INTERVAL_HOURS,
  strongholdAnchorPos,
  type StrongholdDef,
  type StrongholdId,
} from './strongholds';
import type {
  BossMove,
  DialogueLine,
  DialogueState,
  Dir,
  FloatingText,
  Interactable,
  Monster,
  MonsterKind,
  MonsterRole,
  Npc,
  Particle,
  Pickup,
  Projectile,
  Toast,
} from './types';
import * as UI from './ui';
import type {
  AnchorView,
  DungeonHudView,
  EndingView,
  HudData,
  InventoryView,
  PauseView,
  QuestGuide,
  ShopView,
  SlotsView,
  TitleMenuView,
} from './ui';
import { drawAnchorPanel, drawDungeonDeadOverlay, drawDungeonHud, drawEndingScreen, drawSlotsPanel } from './ui-extra';
import { rollMonsterDrops } from './drops';
import { EXPLORE_CELL_TILES, EXPLORE_GRID, PLACES } from './places';
import { POIS, POI_BY_ID, POI_TOTAL, type PoiDef, type PoiSave } from './pois';
import { createWorld, drawPoiSprite, drawShadow, type World } from './world';

type Mode =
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

type PrologueMode = 'none' | 'watched' | 'skipped';

interface TideState {
  active: boolean;
  strongholdId: StrongholdId | null;
  timeLeft: number;
  waveTotal: number;
  waveLeft: number;
  damaged: boolean;
}

interface DungeonState {
  data: DungeonData;
  monsters: Monster[];
  boss: Monster | null;
  bossStarted: boolean;
  bossDefeatedHere: boolean;
  entered: boolean;
}

// 装备真实加成（目标：行囊/装备页描述、属性栏、HUD 与实战数值一致）
// v1.2：新档 60 HP / 0 金币 / 现代冲锋衣；学徒短剑 +2 攻（12 金币，格伦）；旧冒险装 +10 HP（8 金币，莉莉）
const BASE_HP = 60;
const SWORD_BASE_DMG = 4;
const CLOAK_HP_BONUS = 10;
const AMULET_MP_REGEN = 0.4;
const BASE_MP_REGEN = 1.6;
const BOOTS_SPEED_BONUS = 0.1;
const SWORD_PRICE = WEAPON_BY_ID.apprentice_sword.price;
const OUTFIT_PRICE = 8;
const ITEM_NAME: Record<keyof Inventory, string> = {
  ...RESOURCE, potion: '回复药水', ink: '墨', scroll: '旧卷轴', crown: '哥布林王冠',
};
const RECIPES: { label: string; action: Action; tip: string }[] = [
  { label: '炼制 · 回复药水', action: { kind: 'brew' }, tip: '恢复 40 生命 · 可重复炼制' },
  { label: '锻造 · 铁剑', action: { kind: 'forge', id: 'iron_sword' }, tip: '重刃 · 击退强，第三击破阵' },
  { label: '锻造 · 疾风双刃', action: { kind: 'forge', id: 'gale_dualblade' }, tip: '轻刃 · 连击快，暴击率高' },
  { label: '强化 · 铁剑', action: { kind: 'upgrade', id: 'iron_sword' }, tip: '每级攻击 +2 · 上限 +2 级' },
  { label: '强化 · 疾风双刃', action: { kind: 'upgrade', id: 'gale_dualblade' }, tip: '每级暴击 +8% · 上限 +2 级' },
  { label: '渡口 · 引路灯', action: { kind: 'story', branch: 'light' }, tip: '救旅人，失去名字 · 获旅人靴与药水' },
  { label: '渡口 · 刻名碑', action: { kind: 'story', branch: 'stone' }, tip: '留名字，渡口无灯 · 获星辉护符与墨' },
];
// 觉醒与技能
const SKILL_MAX_RANK = 3;
const REWRITE_CD = 6;
const TIDE_WAVE_HP = 20;
/** 主线阶段（v1.2 · 11 阶段）：与 save.ts 的 STAGE_LABELS 一一对应 */
const ST = {
  WAKE: 0,
  GEAR: 1,
  REPORT: 2,
  CLEAR: 3,
  DUNGEON_DOOR: 4,
  AILA: 5,
  ANCHORS: 6,
  WATCH: 7,
  DUNGEON: 8,
  FINALE: 9,
  EPILOGUE: 10,
} as const;
/** 区域名（与 regionName() 的返回值一致，用于探索计数） */
const REGION_NAMES = ['晨星镇', '农田', '药草园', '月影池塘', '西北遗迹', '星界传送门', '东部森林', '腐朽地牢', '月影河畔', '世界边缘', '镇外荒野'] as const;
const MAX_STAGE = 10;
const RECAPTURE_STAGE = ST.ANCHORS;
const NEXT_CANVAS_LINE = 'NEXT CANVAS: ? / 96×96 GRID · 1536×1536 / UNTITLED';
// 技能索引（v1.6：基础斩击 + 6 个主动技能 + 2 个被动）
export type SkillKey = 'slash' | 'fire' | 'ward' | 'step' | 'rewrite' | 'jumpSlash' | 'starlight' | 'gust' | 'crescent';
const SKILL_KEYS: SkillKey[] = ['slash', 'fire', 'rewrite', 'jumpSlash', 'starlight', 'gust', 'crescent', 'ward', 'step'];

/** 3 段普攻基础参数（会被武器 speed / comboScale / reach / knockback 修正） */
const COMBO_BASE = [
  { dur: 0.34, hitAt: 0.1, reach: 1.0, dmg: 1.0, kb: 5, heavy: false, dot: 0.05, sweep: 1.9, lunge: 4 },
  { dur: 0.36, hitAt: 0.11, reach: 1.06, dmg: 1.15, kb: 6, heavy: false, dot: -0.15, sweep: 2.5, lunge: 6 },
  { dur: 0.52, hitAt: 0.17, reach: 1.24, dmg: 1.7, kb: 15, heavy: true, dot: -0.5, sweep: 3.6, lunge: 10 },
] as const;
/** 连段窗口（秒）：上一段收招后仍可继续下一段 */
const COMBO_WINDOW = 0.62;
/** 普攻命中后可提前接下一段/技能的取消宽限（秒） */
const COMBO_CANCEL_GRACE = 0.06;
/** 自动锁定参数 */
const LOCK_RANGE = 158;
const LOCK_CANCEL_RANGE = 238;
const LOCK_HOLD = 1.25;
const LOCK_SWITCH_WEIGHT = 26;

interface SlashArcFx {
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

interface PendingSkill {
  id: ActiveSkillId;
  t: number;
  windup: number;
  recover: number;
  target: Monster | null;
}

interface JumpState {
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

interface DashState {
  t: number;
  vx: number;
  vy: number;
  dmg: number;
  color: string;
  hit: Set<Monster>;
}

interface Landmark {
  name: string;
  x: number;
  y: number;
  r: number;
}

interface PlayerState {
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

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function dirFromVec(dx: number, dy: number): Dir {
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

function clockText(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  const period = h >= 19 || h < 5 ? '夜' : h < 7 ? '晨' : h < 17 ? '昼' : '黄昏';
  return `${period} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function nightFactorAt(hours: number): number {
  const h = ((hours % 24) + 24) % 24;
  if (h >= 21 || h < 5) return 1;
  if (h >= 18) return (h - 18) / 3;
  if (h < 7) return 1 - (h - 5) / 2;
  return 0;
}

// 首站使用 NPC 出生点。沿同一组路标原路往返，避免换班时直穿摊位、房屋和水渠。
const townRoutes: Record<string, { stops: [number, number][]; leave: number; returnAt: number }> = {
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
};
const WORLD_ACTOR_SCALE = .85;

export class Game {
  readonly assets: Assets;
  readonly ctx: CanvasRenderingContext2D;
  readonly world: World;
  readonly audio = new AudioEngine();
  input!: Input;

  mode: Mode = 'title';
  time = 0;
  hours = 20;
  /** 游戏内第几天（1 起）与累计游玩秒数 */
  day = 1;
  playTime = 0;
  fadeIn = 0;
  glitchT = 0;
  deathT = 0;

  player: PlayerState;
  npcs: Npc[] = [];
  monsters: Monster[] = [];
  pickups: Pickup[] = [];
  projectiles: Projectile[] = [];
  particles: Particle[] = [];
  floaters: FloatingText[] = [];
  toasts: Toast[] = [];
  private pendingIncome: { name: string; gained: string; count: number }[] = [];
  interactables: Interactable[] = [];

  dialogue: DialogueState | null = null;
  /** 行囊页签：0 背包 / 1 技能 / 2 装备 / 3 角色（高清立绘 + 属性摘要） */
  panelTab: 0 | 1 | 2 | 3 = 0;
  pauseSel = 0;
  /** 当前 canvas backing / 逻辑坐标倍率（由 main.ts 按 CSS 显示尺寸 × DPR 动态设置） */
  renderScale = 3;
  lowDetail = navigator.hardwareConcurrency <= 4 || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || new URLSearchParams(location.search).get('quality') === 'low';
  pauseConfirm: number | null = null;
  levels: SaveData['levels'] = { iron_sword: 0, gale_dualblade: 0 };
  side: QuestState = 'idle';
  private forgeSel = 0;
  private forgeMsg = '';
  private alternateWeapon = false;
  private saveFailed = false;
  shopNpc = '';
  shopMsg = '';
  bannerT = 0;
  bannerTitle = '';
  bannerSub = '';
  /** 底部按键条剩余可见时间（秒）；任何操作键都会刷新 */
  hintBarT = 10;
  private jBuffered = false;
  /** v1.6：战斗手感与自动锁定 */
  private hitstopT = 0;
  private shakeT = 0;
  private shakeMag = 0;
  private lockTarget: Monster | null = null;
  private lockT = 0;
  private pendingSkill: PendingSkill | null = null;
  private jump: JumpState | null = null;
  private dash: DashState | null = null;
  private arcFx: SlashArcFx[] = [];
  /** 调试/验收：累计连段命中次数 */
  comboHits = 0;

  cam = { x: 0, y: 0 };
  private rng = mulberry32(99173);

  items = { herb: 0, potion: 0, gel: 0, ear: 0, coin: 0, ink: 0, scroll: 0, crown: 0 };
  /** 装备/着装（真实加成）：sword/cloak 旧字段保留；weapon/outfit 决定普攻表现与外观（v1.6） */
  equipment: {
    sword: boolean;
    cloak: boolean;
    amulet: boolean;
    boots: boolean;
    crown: boolean;
    weapon: WeaponId | '';
    outfit: OutfitId;
  } = { sword: false, cloak: false, amulet: false, boots: false, crown: false, weapon: '', outfit: DEFAULT_OUTFIT_ID };
  /** v1.6：已拥有的武器（学徒短剑/铁剑/疾风双刃） */
  ownedWeapons: WeaponId[] = [];
  /** v1.6：3 个主动技能槽（键位 K / L / U） */
  skillSlots: ActiveSkillId[] = [...DEFAULT_SKILL_SLOTS];
  quest = { stage: 0, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false };

  // ---------- 第一幕 / 存档 ----------
  prologueSeen = false;
  prologueMode: PrologueMode = 'none';
  prologue: PrologueScene | null = null;
  activeSlot: number | null = null;
  titleSel = 0;
  slotSel = 0;
  slotMode: 'new' | 'manage' = 'manage';
  slotConfirm: { kind: 'delete' | 'overwrite'; slot: number; sel: number } | null = null;
  slotMsg = '';
  private saveTimer = 9;
  private importInput: HTMLInputElement | null = null;

  // ---------- 第三幕：觉醒 / 据点 / 夜潮 ----------
  skills: Record<SkillKey, number> = {
    slash: 0,
    fire: 0,
    ward: 0,
    step: 0,
    rewrite: 0,
    jumpSlash: 0,
    starlight: 0,
    gust: 0,
    crescent: 0,
  };
  skillPoints = 0;
  skillSel = 0;
  panelMsg: string | null = null;
  panelMsgT = 0;
  strongholds: Record<StrongholdId, StrongholdSave> = this.freshStrongholds();
  tide: TideState = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
  nextTideAbs = 21;
  flags: SaveFlags = this.freshFlags();
  anchorId: StrongholdId | null = null;
  anchorMsg = '';
  /** 墨锚面板内的传送子页（v1.4） */
  anchorTeleport = false;
  /** 沿路发现点状态（v1.4） */
  poiFound: Record<string, PoiSave> = {};
  /** 探索雾格（v1.4）：24 行 × 24 位 */
  exploredRows: number[] = Array.from({ length: EXPLORE_GRID }, () => 0);
  /** 已踏足的区域（v1.4） */
  seenRegions: string[] = [];
  private exploreT = 0;
  thought: { text: string; t: number } | null = null;
  reviveFxT = 0;
  private dungeonReturnPos = { x: PLACES.dungeonReturn.tx * TILE + 8, y: PLACES.dungeonReturn.tz * TILE };

  // ---------- 终章 / 地牢 ----------
  endingSel = 0;
  cutsceneFlash = false;
  inDungeon = false;
  dungeon: DungeonState | null = null;
  deathInDungeon = false;
  /** 仅验收截图用的镜头锁定（null = 正常跟随玩家） */
  private debugCamPos: { x: number; y: number } | null = null;

  /** 靠近时显示名称浮层的关键地点（H1：建筑/区域可读） */
  private readonly landmarks: Landmark[] = [
    { name: '西街礼拜堂', x: 142.5*TILE, y: 154*TILE, r: 58 },
    { name: '东街面包坊', x: 168.5*TILE, y: 160*TILE, r: 49 },
    { name: '南岸水磨坊', x: 155*TILE, y: 175*TILE, r: 65 },
    { name: '北门', x: 159.5*TILE, y: 132*TILE, r: 60 },
    { name: '冒险者公会', x: 151.5 * TILE, y: 154.5 * TILE, r: 100 },
    { name: '铁匠铺', x: 175.5 * TILE, y: 153 * TILE, r: 84 },
    { name: '醉月鹿酒馆', x: 173.5 * TILE, y: 180 * TILE, r: 90 },
    { name: '星辉魔法塔', x: 147 * TILE, y: 179 * TILE, r: 92 },
    { name: '药草园', x: 145 * TILE, y: 189 * TILE, r: 112 },
    { name: '月影池塘', x: 188 * TILE, y: 69.5 * TILE, r: 92 },
    { name: '腐朽地牢', x: 318 * TILE, y: 158.5 * TILE, r: 100 },
    { name: '西北遗迹', x: 76 * TILE, y: 73 * TILE, r: 112 },
    { name: '星界传送门', x: 184 * TILE, y: 141.5 * TILE, r: 84 },
    { name: '世界边缘 · 西', x: 6 * TILE, y: 162 * TILE, r: 74 },
    { name: '世界边缘 · 北', x: 160 * TILE, y: 6 * TILE, r: 74 },
  ];

  constructor(assets: Assets, ctx: CanvasRenderingContext2D) {
    this.assets = assets;
    this.ctx = ctx;
    this.world = createWorld(assets.tileset, assets.env, assets);
    this.player = this.makePlayer();
    this.resetRun();
  }

  /** 是否已购置旧冒险装（拥有 +10 HP 的旧装备加成；与当前穿哪套时装无关） */
  private hasAdventurerOutfit(): boolean {
    return this.equipment.cloak || this.flags.outfitBought;
  }

  /** 当前时装 id（地图小人 / 头像 / 立绘 / 装备页统一读取） */
  private currentOutfit(): OutfitId {
    const id = this.equipment.outfit;
    if (id === 'adventurer' && !this.hasAdventurerOutfit()) return DEFAULT_OUTFIT_ID;
    if (id === 'starlight') return DEFAULT_OUTFIT_ID;
    return isOutfitId(id) ? id : DEFAULT_OUTFIT_ID;
  }

  private heroCell(): number {
    return CAST_CELL[this.heroPortrait()];
  }

  /** 当前装备的武器定义（未持武器时返回 null） */
  private weaponDef(): WeaponDef | null {
    const id = this.equipment.weapon;
    return id && isWeaponId(id) ? resolveWeaponStats(id, this.levels) : null;
  }

  private skillRank(id: ActiveSkillId): number {
    return this.skills[ACTIVE_SKILL_RANK_KEY[id]] ?? 0;
  }

  private mpRegenRate(): number {
    return BASE_MP_REGEN + (this.equipment.amulet ? AMULET_MP_REGEN : 0);
  }

  private maxHpAt(level: number): number {
    return BASE_HP + (this.hasAdventurerOutfit() ? CLOAK_HP_BONUS : 0) + Math.max(0, level - 1) * 15;
  }

  private makePlayer(): PlayerState {
    const maxHp = this.maxHpAt(1);
    return {
      x: this.world.playerSpawn.x,
      y: this.world.playerSpawn.y,
      dir: 'down',
      moving: false,
      animT: 0,
      attackT: 0,
      castT: 0,
      hurtT: 0,
      flashT: 0,
      phase: 0,
      hp: maxHp,
      maxHp,
      mp: 30,
      maxMp: 30,
      level: 1,
      exp: 0,
      expNext: 40,
      invulnT: 0,
      attackCd: 0,
      castCd: 0,
      rewriteCd: 0,
      barrierT: 0,
      attackStage: 0,
      attackHitDone: true,
      attackDur: 0,
      attackHitAt: 0,
      attackElapsed: 0,
      comboNext: 0,
      comboT: 0,
      skillCd: { fire: 0, rewrite: 0, jump_slash: 0, starlight: 0, gust: 0, crescent: 0 },
      starlightT: 0,
      starlightCharges: 0,
      recoverT: 0,
    };
  }

  private freshStrongholds(): Record<StrongholdId, StrongholdSave> {
    const out = {} as Record<StrongholdId, StrongholdSave>;
    for (const s of STRONGHOLDS) {
      out[s.id] = { captured: false, stability: 0, anchorLevel: 1, nextYieldAbs: 0, lastTideAbs: -999, supplyReadyAbs: 0 };
    }
    return out;
  }

  private freshFlags(): SaveFlags {
    return {
      firstKill: false,
      firstRespawnSeen: false,
      firstDeathSeen: false,
      rewriteUnlocked: false,
      rewriteTried: false,
      bossDefeated: false,
      firstPageFinalized: false,
      endingSeen: false,
      epilogue: false,
      tidesDefended: 0,
      tidesFailed: 0,
      strongholdsLost: 0,
      swordBought: false,
      outfitBought: false,
      fireLearned: false,
    };
  }

  resetRun(): void {
    this.rng = mulberry32(99173);
    this.equipment = { sword: false, cloak: false, amulet: false, boots: false, crown: false, weapon: '', outfit: DEFAULT_OUTFIT_ID };
    this.ownedWeapons = [];
    this.levels = { iron_sword: 0, gale_dualblade: 0 };
    this.side = 'idle';
    this.forgeSel = 0;
    this.forgeMsg = '';
    this.alternateWeapon = false;
    this.saveFailed = false;
    this.skillSlots = [...DEFAULT_SKILL_SLOTS];
    this.player = this.makePlayer();
    this.hitstopT = 0;
    this.shakeT = 0;
    this.shakeMag = 0;
    this.lockTarget = null;
    this.lockT = 0;
    this.pendingSkill = null;
    this.jump = null;
    this.dash = null;
    this.arcFx = [];
    this.comboHits = 0;
    this.hours = 20;
    this.day = 1;
    this.playTime = 0;
    this.pickups = [];
    this.projectiles = [];
    this.particles = [];
    this.floaters = [];
    this.toasts = [];
    this.pendingIncome = [];
    this.dialogue = null;
    this.panelTab = 0;
    this.pauseSel = 0;
    this.pauseConfirm = null;
    this.shopNpc = '';
    this.shopMsg = '';
    this.bannerT = 0;
    this.bannerTitle = '';
    this.bannerSub = '';
    this.hintBarT = 10;
    this.jBuffered = false;
    this.glitchT = 0;
    this.deathT = 0;
    this.items = { herb: 0, potion: 0, gel: 0, ear: 0, coin: 0, ink: 0, scroll: 0, crown: 0 };
    this.quest = { stage: 0, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false };
    this.prologueSeen = false;
    this.prologueMode = 'none';
    this.prologue = null;
    this.skills = { slash: 0, fire: 0, ward: 0, step: 0, rewrite: 0, jumpSlash: 0, starlight: 0, gust: 0, crescent: 0 };
    this.skillPoints = 0;
    this.skillSel = 0;
    this.panelMsg = null;
    this.panelMsgT = 0;
    this.strongholds = this.freshStrongholds();
    this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
    this.nextTideAbs = 21;
    this.flags = this.freshFlags();
    this.anchorId = null;
    this.anchorMsg = '';
    this.anchorTeleport = false;
    this.poiFound = {};
    this.exploredRows = Array.from({ length: EXPLORE_GRID }, () => 0);
    this.seenRegions = [];
    this.exploreT = 0;
    this.thought = null;
    this.reviveFxT = 0;
    this.endingSel = 0;
    this.cutsceneFlash = false;
    this.inDungeon = false;
    this.dungeon = null;
    this.deathInDungeon = false;
    this.audio.setMusic(false);

    this.npcs = this.world.npcSpawns.map((s) => {
      const x = s.tx * TILE + 8;
      const y = s.tz * TILE + 8;
      return {
        id: s.id,
        name: s.name,
        sprite: s.sprite,
        portrait: s.portrait,
        x,
        y,
        homeX: x,
        homeY: y,
        targetX: x,
        targetY: y,
        dir: 'down',
        moving: false,
        animT: this.rng() * 3,
        attackT: 0,
        castT: 0,
        hurtT: 0,
        flashT: 0,
        phase: this.rng() * 4,
        waitT: this.rng() * 2.5,
        wander: s.wander,
        range: s.range,
        speed: s.speed,
      } satisfies Npc;
    });

    this.monsters = [];
    for (const m of this.world.monsterSpawns) {
      const pos = this.openSpawnPos(m.tx, m.tz);
      const over: Partial<Monster> = {};
      if (m.elite) over.elite = true;
      if (m.name) over.name = m.name;
      this.monsters.push(this.createMonster(m.kind, pos.x, pos.y, 'normal', over));
    }
    // 据点的守卫（清掉后才能落墨定稿）
    for (const def of STRONGHOLDS) {
      for (let i = 0; i < def.guardCount; i++) {
        const off = def.guardOffsets[i] ?? [0, 1.2];
        const pos = this.openSpawnPos(def.tx + off[0], def.tz + off[1]);
        this.monsters.push(this.createGuard(def, pos.x, pos.y));
      }
    }

    // 交互列表：物件 + 墨锚 + 月光草 + NPC
    this.interactables = this.world.objectInteractables.map((o) => ({ ...o }));
    for (const def of STRONGHOLDS) {
      const pos = strongholdAnchorPos(def);
      this.interactables.push({
        id: `anchor_${def.id}`,
        kind: 'anchor',
        x: pos.x,
        y: pos.y,
        r: 28,
        label: `墨锚·${def.name}`,
        strongholdId: def.id,
      });
    }
    this.npcs.forEach((n, i) => {
      this.interactables.push({
        id: `npc_${n.id}`,
        kind: 'npc',
        get x() { return n.x; },
        get y() { return n.y; },
        r: 24,
        label: n.name,
        npcIndex: i,
      });
    });

    this.cam.x = Math.max(0, Math.min(WORLD - W, this.player.x - W / 2));
    this.cam.y = Math.max(0, Math.min(WORLD - H, this.player.y - H / 2));
  }

  /** 在 (tx,tz) 附近找一个不被阻挡的落点（水/未加载格除外） */
  private openSpawnPos(tx: number, tz: number): { x: number; y: number } {
    let px = tx * TILE + 8;
    let py = tz * TILE + 8;
    const ok = (x: number, y: number, cx: number, cz: number): boolean => {
      const kindAt = this.world.tileKindAt(cx, cz);
      return !this.world.circleBlocked(x, y, 5) && kindAt !== 'water' && kindAt !== 'void';
    };
    if (ok(px, py, tx, tz)) return { x: px, y: py };
    const itx = Math.floor(tx);
    const itz = Math.floor(tz);
    for (let r = 1; r <= 8; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const nx = (itx + dx) * TILE + 8;
          const ny = (itz + dz) * TILE + 8;
          if (ok(nx, ny, itx + dx, itz + dz)) return { x: nx, y: ny };
        }
      }
    }
    return { x: px, y: py };
  }

  createMonster(kind: MonsterKind, px: number, py: number, role: MonsterRole = 'normal', over: Partial<Monster> = {}): Monster {
    const stats: Record<MonsterKind, { name: string; hp: number; dmg: number; speed: number; exp: number; aggroR: number; ink: number }> = {
      slime: { name: '史莱姆', hp: 14, dmg: 6, speed: 28, exp: 10, aggroR: 62, ink: 1 },
      goblin: { name: '哥布林', hp: 24, dmg: 9, speed: 40, exp: 18, aggroR: 78, ink: 2 },
      eraser: { name: '擦除团', hp: TIDE_WAVE_HP, dmg: 6, speed: 36, exp: 6, aggroR: 64, ink: 1 },
      goblin_king: { name: '哥布林王', hp: 260, dmg: 16, speed: 44, exp: 120, aggroR: 220, ink: 15 },
    };
    const st = stats[kind];
    const m: Monster = {
      kind,
      name: st.name,
      x: px,
      y: py,
      dir: 'down',
      moving: false,
      animT: this.rng() * 3,
      attackT: 0,
      castT: 0,
      hurtT: 0,
      flashT: 0,
      phase: this.rng() * 4,
      hp: st.hp,
      maxHp: st.hp,
      dmg: st.dmg,
      speed: st.speed,
      exp: st.exp,
      aggroR: st.aggroR,
      attackCd: 0,
      homeX: px,
      homeY: py,
      dead: false,
      respawnT: 0,
      idleT: this.rng() * 2,
      targetX: px,
      targetY: py,
      role,
      stunT: 0,
      inkDrop: st.ink,
      ...over,
    };
    if (over.elite) {
      m.elite = true;
      m.hp = Math.round(m.hp * 2.6);
      m.maxHp = m.hp;
      m.dmg = Math.round(m.dmg * 1.4);
      m.exp = Math.round(m.exp * 3);
      m.aggroR += 16;
      m.inkDrop = (m.inkDrop ?? 1) + 3;
    }
    if (over.hp !== undefined) {
      m.hp = over.hp;
      m.maxHp = over.maxHp ?? over.hp;
    }
    if (kind === 'goblin_king') {
      m.bossPhase = 1;
      m.bossActT = 1.4;
      m.bossTelegraph = 0;
      m.bossMove = null;
      m.bossActive = false;
      m.bossSummoned = { p2: false, p3: false };
      m.bossChargeT = 0;
      m.attackCd = 0;
    }
    return m;
  }

  private createGuard(def: StrongholdDef, px: number, py: number): Monster {
    const isSlime = def.guardKind === 'slime';
    return this.createMonster(def.guardKind, px, py, 'guard', {
      name: `${def.name}守卫`,
      hp: isSlime ? 20 : 30,
      dmg: isSlime ? 7 : 9,
      exp: isSlime ? 13 : 19,
      inkDrop: 3,
      strongholdId: def.id,
      aggroR: isSlime ? 72 : 86,
    });
  }

  // ---------- 外部入口 ----------
  attachInput(input: Input): void {
    this.input = input;
  }

  /** 调试/继续：直接进入已加载的一轮（不重置进度） */
  startRun(): void {
    this.mode = 'play';
    this.fadeIn = 1;
    this.hintBarT = 10;
    this.audio.unlock();
    this.audio.setMusic(true);
    this.addToast(`欢迎来到晨星镇，异乡人（${this.clockLabel()}）`, COLOR.gold);
    this.addToast('先往西北走，到蓝顶的冒险者公会找米拉（小地图金色标记 / 金色箭头）', COLOR.text);
    this.addToast('你身上只有一件现代冲锋衣——没有剑、没有魔法、也没有金币', COLOR.textDim);
  }

  /** 由 main.ts 在首次按键/点击时调用，解锁 WebAudio（需用户手势） */
  unlockAudio(): void {
    this.audio.unlock();
  }

  // ---------- 存档 / 槽位 / 序章 ----------
  private buildTitleMenu(): { view: TitleMenuView; latest: number | null } {
    const slots = listSlots();
    let latest: number | null = null;
    let bestT = -1;
    slots.forEach((s, i) => {
      if (s && s.savedAt > bestT) {
        bestT = s.savedAt;
        latest = i;
      }
    });
    const items: TitleMenuView['items'] = [];
    if (latest !== null) {
      const d = slots[latest]!;
      items.push({
        label: '继续游戏',
        sub: `槽位 ${latest + 1} · 觉醒 Lv.${d.player.level} · 据点 ${capturedCount(d)}/4 · ${formatPlayTime(d.playTime)}`,
      });
    }
    items.push({ label: '新游戏', sub: '从第一幕 · 现代《没画完的稿》开始' });
    items.push({ label: '存档管理', sub: '读取 / 删除（二次确认）/ 导出与导入 JSON' });
    return { view: { sel: Math.min(this.titleSel, items.length - 1), items }, latest };
  }

  titleView(): TitleMenuView {
    return this.buildTitleMenu().view;
  }

  private openSlots(mode: 'new' | 'manage'): void {
    this.slotMode = mode;
    this.slotSel = 0;
    this.slotConfirm = null;
    this.slotMsg = '';
    this.mode = 'slots';
    this.audio.play('menu');
  }

  slotsView(): SlotsView {
    const slots = listSlots();
    return {
      mode: this.slotMode,
      slots: slots.map((s) => ({ summary: s ? summarizeSave(s) : null })),
      sel: this.slotSel,
      confirm: this.slotConfirm,
      msg: this.slotMsg,
      touch: this.input.touchMode,
    };
  }

  private slotOccupied(slot: number): boolean {
    return readSlot(slot) !== null;
  }

  private mainSlotAction(slot: number): void {
    const occupied = this.slotOccupied(slot);
    if (this.slotMode === 'new') {
      if (occupied) {
        this.slotConfirm = { kind: 'overwrite', slot, sel: 0 };
        this.audio.play('menu');
      } else {
        this.startNewGame(slot);
      }
      return;
    }
    if (occupied) {
      this.loadSlot(slot);
    } else {
      this.slotMsg = `槽位 ${slot + 1} 为空`;
      this.audio.play('menu');
    }
  }

  private confirmSlots(ok: boolean): void {
    const c = this.slotConfirm;
    if (!c) return;
    this.slotConfirm = null;
    if (!ok) {
      this.audio.play('menu');
      return;
    }
    if (c.kind === 'delete') {
      deleteSlot(c.slot);
      this.slotMsg = `已删除槽位 ${c.slot + 1}`;
      this.audio.play('menu');
    } else {
      this.audio.play('quest');
      this.startNewGame(c.slot);
    }
  }

  private updateSlots(): void {
    const click = this.input.takeClick();
    // 二次确认
    if (this.slotConfirm) {
      if (this.pressed('escape')) {
        this.confirmSlots(false);
        return;
      }
      if (
        this.pressed('a') || this.pressed('arrowleft') || this.pressed('d') || this.pressed('arrowright') ||
        this.pressed('w') || this.pressed('s') || this.pressed('arrowup') || this.pressed('arrowdown')
      ) {
        this.slotConfirm.sel = this.slotConfirm.sel === 0 ? 1 : 0;
        this.audio.play('menu');
        return;
      }
      if (click) {
        const x0 = W / 2 - UI.SLOTS_UI.confirmW / 2;
        const y0 = H / 2 - UI.SLOTS_UI.confirmH / 2;
        for (let i = 0; i < 2; i++) {
          const bx = x0 + UI.SLOTS_UI.confirmBtnX + i * (UI.SLOTS_UI.confirmBtnW + UI.SLOTS_UI.confirmBtnGap);
          const by = y0 + UI.SLOTS_UI.confirmBtnY;
          if (click.x >= bx && click.x <= bx + UI.SLOTS_UI.confirmBtnW && click.y >= by && click.y <= by + UI.SLOTS_UI.confirmBtnH) {
            this.confirmSlots(i === 1);
            return;
          }
        }
        this.confirmSlots(false);
        return;
      }
      if (this.pressed('enter') || this.pressed('space')) {
        this.confirmSlots(this.slotConfirm.sel === 1);
      }
      return;
    }
    if (this.pressed('escape')) {
      this.mode = 'title';
      this.titleSel = 0;
      this.audio.play('menu');
      return;
    }
    if (this.pressed('w') || this.pressed('arrowup')) {
      this.slotSel = (this.slotSel + 2) % 3;
      this.audio.play('menu');
    }
    if (this.pressed('s') || this.pressed('arrowdown')) {
      this.slotSel = (this.slotSel + 1) % 3;
      this.audio.play('menu');
    }
    if (this.pressed('d') || this.pressed('delete') || this.pressed('backspace')) {
      if (this.slotMode === 'manage' && this.slotOccupied(this.slotSel)) {
        this.slotConfirm = { kind: 'delete', slot: this.slotSel, sel: 0 };
        this.audio.play('menu');
      } else if (this.slotMode === 'manage') {
        this.slotMsg = `槽位 ${this.slotSel + 1} 为空，无需删除`;
      }
    }
    if (this.pressed('e') && this.slotMode === 'manage') this.exportSlot(this.slotSel);
    if (this.pressed('i') && this.slotMode === 'manage') this.triggerImport(this.slotSel);
    if (this.pressed('enter') || this.pressed('space')) {
      this.mainSlotAction(this.slotSel);
      return;
    }
    if (click) {
      const S = UI.SLOTS_UI;
      for (let i = 0; i < 3; i++) {
        const cy = S.cardY0 + i * S.cardStep;
        if (click.x >= S.mainBtnX && click.x <= S.mainBtnX + S.mainBtnW && click.y >= cy + S.btnOffY && click.y <= cy + S.btnOffY + S.btnH) {
          this.slotSel = i;
          this.mainSlotAction(i);
          return;
        }
        if (this.slotMode === 'manage' && click.x >= S.delBtnX && click.x <= S.delBtnX + S.delBtnW && click.y >= cy + S.btnOffY && click.y <= cy + S.btnOffY + S.btnH) {
          this.slotSel = i;
          if (this.slotOccupied(i)) {
            this.slotConfirm = { kind: 'delete', slot: i, sel: 0 };
            this.audio.play('menu');
          } else {
            this.slotMsg = `槽位 ${i + 1} 为空，无需删除`;
          }
          return;
        }
        if (click.x >= S.cardX && click.x <= S.cardX + S.cardW && click.y >= cy && click.y <= cy + S.cardH) {
          this.slotSel = i;
          this.audio.play('menu');
          return;
        }
      }
      for (let i = 0; i < 3; i++) {
        const bx = S.footX[i]!;
        if (click.x >= bx && click.x <= bx + S.footW && click.y >= S.footY && click.y <= S.footY + S.footH) {
          if (i === 2) {
            this.mode = 'title';
            this.titleSel = 0;
            this.audio.play('menu');
          } else if (this.slotMode === 'manage') {
            if (i === 0) this.exportSlot(this.slotSel);
            else this.triggerImport(this.slotSel);
          }
          return;
        }
      }
    }
  }

  private updateTitle(): void {
    const menu = this.buildTitleMenu();
    const n = menu.view.items.length;
    this.titleSel = Math.max(0, Math.min(n - 1, this.titleSel));
    if (this.pressed('w') || this.pressed('arrowup')) {
      this.titleSel = (this.titleSel + n - 1) % n;
      this.audio.play('menu');
    }
    if (this.pressed('s') || this.pressed('arrowdown')) {
      this.titleSel = (this.titleSel + 1) % n;
      this.audio.play('menu');
    }
    let activate = this.pressed('enter') || this.pressed('space');
    const click = this.input.takeClick();
    if (click) {
      for (let i = 0; i < n; i++) {
        const y = UI.TITLE_UI.y + i * (UI.TITLE_UI.h + UI.TITLE_UI.gap);
        if (click.x >= UI.TITLE_UI.x && click.x <= UI.TITLE_UI.x + UI.TITLE_UI.w && click.y >= y && click.y <= y + UI.TITLE_UI.h) {
          this.titleSel = i;
          activate = true;
        }
      }
    }
    if (!activate) return;
    this.audio.unlock();
    this.audio.play('menu');
    const label = menu.view.items[this.titleSel]?.label;
    if (label === '继续游戏' && menu.latest !== null) {
      this.loadSlot(menu.latest);
    } else if (label === '新游戏') {
      this.openSlots('new');
    } else if (label === '存档管理') {
      this.openSlots('manage');
    }
  }

  private startNewGame(slot: number): void {
    this.resetRun();
    this.activeSlot = Math.max(0, Math.min(2, slot));
    this.prologue = new PrologueScene();
    this.prologueSeen = false;
    this.prologueMode = 'none';
    this.mode = 'prologue';
    this.audio.unlock();
    this.audio.setMusic(false);
    this.saveNow();
  }

  private finishPrologue(skipped: boolean): void {
    this.prologue = null;
    this.prologueSeen = true;
    this.prologueMode = skipped ? 'skipped' : 'watched';
    this.mode = 'play';
    this.fadeIn = 1;
    this.hintBarT = 10;
    this.hours = 20;
    this.day = 1;
    this.glitchT = 0;
    this.audio.unlock();
    this.audio.setMusic(true);
    this.addToast(`欢迎来到晨星镇，异乡人（${this.clockLabel()}）`, COLOR.gold);
    this.addToast('先往西北走，到蓝顶的冒险者公会找米拉（小地图金色标记 / 金色箭头）', COLOR.text);
    this.addToast('你身上只有一件现代冲锋衣——没有剑、没有魔法、也没有金币', COLOR.textDim);
    this.audio.play('reset');
    this.saveNow();
  }

  private updatePrologue(dt: number): void {
    if (!this.prologue) {
      this.finishPrologue(false);
      return;
    }
    this.prologue.update(dt, this.input, (skipped) => this.finishPrologue(skipped));
  }

  backToTitle(): void {
    // collectSave 已使用地牢出口坐标。写入成功前保留房间、战斗和确认框。
    if (!this.saveNow()) return;
    if (this.inDungeon) this.leaveDungeon();
    this.pauseConfirm = null;
    this.prologue = null;
    this.clampPlayerToSpawn();
    this.mode = 'title';
    this.titleSel = 0;
    this.audio.setMusic(false);
    this.audio.play('menu');
  }

  private clampPlayerToSpawn(): void {
    const tx = Math.floor(this.player.x / TILE);
    const tz = Math.floor(this.player.y / TILE);
    const kind = this.world.tileKindAt(tx, tz);
    if (this.world.circleBlocked(this.player.x, this.player.y, 5) || kind === 'void' || kind === 'water') {
      this.player.x = this.world.playerSpawn.x;
      this.player.y = this.world.playerSpawn.y;
    }
  }

  private enterEpilogue(): void {
    this.flags.epilogue = true;
    this.quest.stage = ST.EPILOGUE;
    this.mode = 'play';
    this.fadeIn = 1;
    this.hintBarT = 10;
    this.audio.play('quest');
    this.addToast('后日谈 · 你把这页继续养着（可自由占点、守夜、刷怪）', COLOR.gold);
    this.addToast('第一页收笔了，可画布还在长——未钉住的边角夜里仍会起毛。', COLOR.cyan);
    this.addToast('镇民们说起明天时，好像多了点盼头。', COLOR.cyan);
    this.saveNow();
  }

  private updateEnding(): void {
    if (this.pressed('a') || this.pressed('arrowleft') || this.pressed('d') || this.pressed('arrowright')) {
      this.endingSel = this.endingSel === 0 ? 1 : 0;
      this.audio.play('menu');
    }
    let act: number | null = null;
    if (this.pressed('enter') || this.pressed('space') || this.pressed('e')) act = this.endingSel;
    if (this.pressed('escape')) act = 1;
    const click = this.input.takeClick();
    if (click) {
      const totalW = UI.ENDING_UI.btnW * 2 + UI.ENDING_UI.btnGap;
      const bx0 = W / 2 - totalW / 2;
      for (let i = 0; i < 2; i++) {
        const bx = bx0 + i * (UI.ENDING_UI.btnW + UI.ENDING_UI.btnGap);
        if (click.x >= bx && click.x <= bx + UI.ENDING_UI.btnW && click.y >= UI.ENDING_UI.btnY && click.y <= UI.ENDING_UI.btnY + UI.ENDING_UI.btnH) {
          act = i;
        }
      }
    }
    if (act === 0) this.enterEpilogue();
    else if (act === 1) this.backToTitle();
  }

  // ---------- 存档读写 ----------
  collectSave(slot: number): SaveData {
    const p = this.player;
    const pos = this.inDungeon ? this.dungeonReturnPos : { x: p.x, y: p.y };
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      slot,
      playTime: this.playTime,
      prologueSeen: this.prologueSeen,
      prologueMode: this.prologueMode,
      day: this.day,
      hours: this.hours,
      player: { x: pos.x, y: pos.y, dir: p.dir, level: p.level, exp: p.exp, hp: p.hp, mp: p.mp },
      skillPoints: this.skillPoints,
      skills: { ...this.skills },
      equipment: { ...this.equipment, crown: this.equipment.crown || this.flags.bossDefeated },
      ownedWeapons: [...this.ownedWeapons],
      levels: { ...this.levels },
      side: this.side,
      skillSlots: [...this.skillSlots],
      items: { ...this.items },
      quest: { ...this.quest },
      strongholds: JSON.parse(JSON.stringify(this.strongholds)) as Record<StrongholdId, StrongholdSave>,
      tide: { ...this.tide },
      nextTideAbs: this.nextTideAbs,
      flags: { ...this.flags },
      discoveries: JSON.parse(JSON.stringify(this.poiFound)) as Record<string, PoiSave>,
      explored: [...this.exploredRows],
      seenRegions: [...this.seenRegions],
    };
  }

  saveNow(): boolean {
    if (this.activeSlot === null || this.mode === 'title' || this.mode === 'slots') return false;
    try {
      this.saveFailed = !writeSlot(this.activeSlot, this.collectSave(this.activeSlot));
    } catch {
      this.saveFailed = true;
    }
    return !this.saveFailed;
  }

  applySave(data: SaveData): void {
    this.resetRun();
    this.activeSlot = data.slot;
    this.equipment = { ...data.equipment };
    this.ownedWeapons = [...data.ownedWeapons];
    this.levels = { ...data.levels };
    this.side = data.side;
    this.skillSlots = [...data.skillSlots];
    this.flags = { ...data.flags };
    const p = this.player;
    p.level = data.player.level;
    p.exp = data.player.exp;
    p.expNext = 30 + p.level * 18;
    p.maxHp = this.maxHpAt(p.level);
    p.maxMp = 30 + (p.level - 1) * 5;
    p.hp = Math.max(1, Math.min(p.maxHp, data.player.hp));
    p.mp = Math.max(0, Math.min(p.maxMp, data.player.mp));
    p.dir = (['down', 'up', 'left', 'right'].includes(data.player.dir) ? data.player.dir : 'down') as Dir;
    const px = Math.max(24, Math.min(WORLD - 24, data.player.x));
    const py = Math.max(24, Math.min(WORLD - 24, data.player.y));
    if (!this.world.circleBlocked(px, py, 5)) {
      p.x = px;
      p.y = py;
    } else if (px >= 128*TILE && px < 192*TILE && py >= 128*TILE && py < 191*TILE) {
      const safe = this.openSpawnPos(Math.floor(px/TILE), Math.floor(py/TILE));
      p.x = safe.x;
      p.y = safe.y;
    }
    this.day = Math.max(1, data.day);
    this.hours = data.hours;
    this.playTime = data.playTime;
    this.prologueSeen = data.prologueSeen;
    this.prologueMode = data.prologueMode;
    this.items = { ...data.items };
    this.quest = { ...data.quest };
    this.skills = { ...data.skills };
    this.skillPoints = data.skillPoints;
    this.strongholds = JSON.parse(JSON.stringify(data.strongholds)) as Record<StrongholdId, StrongholdSave>;
    this.tide = { ...data.tide };
    this.nextTideAbs = data.nextTideAbs;
    this.poiFound = JSON.parse(JSON.stringify(data.discoveries ?? {})) as Record<string, PoiSave>;
    this.exploredRows = Array.isArray(data.explored) && data.explored.length === EXPLORE_GRID
      ? [...data.explored]
      : Array.from({ length: EXPLORE_GRID }, () => 0);
    this.seenRegions = Array.isArray(data.seenRegions) ? [...data.seenRegions] : [];
    this.markExplored(true);
    this.applyStrongholdOccupation();
    if (this.tide.active && this.tide.strongholdId) {
      this.spawnTideWave(this.tide.strongholdId, this.tide.waveLeft, false);
    }
    this.cam.x = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    this.cam.y = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    this.reconcileProgress(true);
  }

  loadSlot(slot: number): boolean {
    let data: SaveData | null = null;
    try {
      data = readSlot(slot);
    } catch {
      data = null;
    }
    if (!data) {
      this.slotMsg = `槽位 ${slot + 1} 为空或存档损坏`;
      this.audio.play('menu');
      return false;
    }
    try {
      this.applySave(data);
    } catch (err) {
      this.slotMsg = `读取失败：${err instanceof Error ? err.message : String(err)}`;
      return false;
    }
    this.audio.unlock();
    this.audio.play('quest');
    this.slotMsg = '';
    if (!data.prologueSeen) {
      this.prologue = new PrologueScene();
      this.mode = 'prologue';
      this.audio.setMusic(false);
    } else if (data.flags.endingSeen && !data.flags.epilogue) {
      this.mode = 'ending';
      this.endingSel = 0;
      this.audio.setMusic(true);
    } else {
      this.mode = 'play';
      this.fadeIn = 1;
      this.hintBarT = 10;
      this.audio.setMusic(true);
      if (!this.tide.active) {
        this.addToast(`继续冒险 · 第 ${this.day} 天 ${this.clockLabel()} · 据点 ${this.capturedStrongholds().length}/${STRONGHOLDS.length}`, COLOR.gold);
      }
    }
    return true;
  }

  exportSlot(slot: number): boolean {
    const data = this.activeSlot === slot && this.mode !== 'title' && this.mode !== 'slots' ? this.collectSave(slot) : readSlot(slot);
    if (!data) {
      this.slotMsg = `槽位 ${slot + 1} 为空，无法导出`;
      this.audio.play('menu');
      return false;
    }
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pixels-end-save-slot${slot + 1}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.slotMsg = `已导出槽位 ${slot + 1}（pixels-end-save-slot${slot + 1}.json）`;
      this.audio.play('trade');
      return true;
    } catch (err) {
      this.slotMsg = `导出失败：${err instanceof Error ? err.message : String(err)}`;
      return false;
    }
  }

  private triggerImport(slot: number): void {
    try {
      if (this.importInput) this.importInput.remove();
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.style.display = 'none';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          input.remove();
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          this.importSaveText(String(reader.result ?? ''), slot);
          input.remove();
        };
        reader.onerror = () => {
          this.slotMsg = '导入失败：无法读取文件';
          input.remove();
        };
        reader.readAsText(file);
      };
      document.body.appendChild(input);
      this.importInput = input;
      input.click();
    } catch {
      this.slotMsg = '导入失败：当前环境不支持文件选择，请使用导出的 JSON 文本';
    }
  }

  importSaveText(text: string, slot: number): boolean {
    const res = parseSaveJson(text, slot);
    if (!res.ok) {
      this.slotMsg = res.error;
      this.audio.play('menu');
      return false;
    }
    if (!writeSlot(slot, res.data)) {
      this.slotMsg = '导入失败：浏览器无法写入本地存档（localStorage 不可用）';
      return false;
    }
    const saved = readSlot(slot) ?? res.data;
    this.slotMsg = `导入成功：槽位 ${slot + 1} · 觉醒 Lv.${saved.player.level} · 据点 ${capturedCount(saved)}/4`;
    this.audio.play('trade');
    return true;
  }

  /** 触屏按键 → 当前界面下对应的逻辑按键（v1.6：3 个技能键跟随当前技能槽 K/L/U） */
  touchKeys(id: TouchButtonId): string[] {
    const skillKey = (i: 0 | 1 | 2): string => SKILL_SLOT_KEYS[i];
    if (this.mode === 'prologue') {
      return id === 'attack' || id === 'skill1' || id === 'skill2' || id === 'skill3' || id === 'interact' ? ['e'] : [];
    }
    if (this.mode === 'slots') {
      if (id === 'attack') return ['enter'];
      if (id === 'interact' || id === 'pause' || id === 'bag') return ['escape'];
      return [];
    }
    if (this.mode === 'ending') {
      if (id === 'attack' || id === 'interact') return ['enter'];
      if (id === 'pause' || id === 'bag') return ['escape'];
      return [];
    }
    if (this.mode === 'play' || this.mode === 'dead') {
      switch (id) {
        case 'attack':
          return ['j'];
        case 'skill1':
          return [skillKey(0)];
        case 'skill2':
          return [skillKey(1)];
        case 'skill3':
          return [skillKey(2)];
        case 'interact':
          return ['e', 'enter'];
        case 'potion':
          return ['h'];
        case 'bag':
          return ['b'];
        case 'pause':
          return ['escape'];
      }
    }
    switch (id) {
      case 'attack':
        if (this.mode === 'shop') return ['1'];
        if (this.mode === 'panel') return this.panelTab === 0 ? ['r'] : ['enter'];
        if (this.mode === 'anchor') return ['1'];
        return ['enter'];
      case 'skill1':
        if (this.mode === 'shop') return ['2'];
        if (this.mode === 'panel') return ['q'];
        if (this.mode === 'anchor') return ['2'];
        return ['enter'];
      case 'skill2':
        if (this.mode === 'shop') return ['3'];
        if (this.mode === 'panel') return ['e'];
        if (this.mode === 'anchor') return ['4'];
        return [];
      case 'skill3':
        if (this.mode === 'shop') return ['4'];
        if (this.mode === 'panel') return ['1'];
        return [];
      case 'interact':
        if (this.mode === 'shop' || this.mode === 'anchor') return ['escape'];
        if (this.mode === 'panel') return ['e'];
        return ['e', 'enter'];
      case 'potion':
        if (this.mode === 'shop') return ['3'];
        if (this.mode === 'anchor') return ['3'];
        return [];
      case 'bag':
        if (this.mode === 'panel') return ['b'];
        return ['escape'];
      case 'pause':
        return ['escape'];
    }
    return [];
  }

  /** 主动技能冷却总时长（随技能等级缩短） */
  skillCooldown(id: ActiveSkillId): number {
    const def = ACTIVE_SKILL_BY_ID[id];
    const rank = this.skillRank(id);
    if (id === 'rewrite') return this.rewriteCdDur();
    if (id === 'jump_slash') return Math.max(2.4, def.cooldown - rank * 0.5);
    if (id === 'starlight') return Math.max(7, def.cooldown - rank * 1);
    if (id === 'gust') return Math.max(1.8, def.cooldown - rank * 0.4);
    if (id === 'crescent') return Math.max(3.2, def.cooldown - rank * 0.5);
    return def.cooldown;
  }

  private skillCdOf(id: ActiveSkillId): number {
    return this.player.skillCd[id] ?? 0;
  }

  /** 供 main.ts 刷新触屏按钮（技能名/图标/冷却/锁定态） */
  touchHudState(): TouchHudState {
    const skills = this.skillSlots.slice(0, 3).map((id) => {
      const def = ACTIVE_SKILL_BY_ID[id];
      const cd = this.skillCdOf(id);
      const cdMax = this.skillCooldown(id);
      const locked = !this.activeSkillUnlocked(id);
      const st: TouchSkillState = {
        label: def.short,
        icon: def.icon,
        cd,
        cdMax,
        locked,
        ready: !locked && cd <= 0.01 && this.player.mp >= def.mp,
      };
      return st;
    });
    while (skills.length < 3) {
      const def = ACTIVE_SKILL_BY_ID[this.skillSlots[skills.length] ?? 'fire'];
      skills.push({ label: def.short, icon: def.icon, cd: 0, cdMax: 1, locked: true, ready: false });
    }
    const p = this.player;
    const combo = p.attackT > 0 ? p.attackStage : p.comboT > 0 ? (p.comboNext + 2) % 3 : -1;
    return { skills: skills as [TouchSkillState, TouchSkillState, TouchSkillState], combo };
  }

  // ---------- 主更新 ----------
  update(dt: number): void {
    this.time += dt;
    this.audio.updateMusic();
    const inRun = this.mode !== 'title' && this.mode !== 'slots' && this.mode !== 'prologue' && this.mode !== 'ending';
    if (inRun) this.playTime += dt;
    // 命中顿帧：冻结战斗推进，但保留输入缓冲（不调用 endFrame，避免吞掉按键）
    if (this.mode === 'play' && this.hitstopT > 0) {
      this.hitstopT = Math.max(0, this.hitstopT - dt);
      this.updateWorldAmbient(dt);
      this.updateEffectsInMenus(dt);
      return;
    }
    switch (this.mode) {
      case 'title':
        this.updateTitle();
        break;
      case 'prologue':
        this.updatePrologue(dt);
        break;
      case 'slots':
        this.updateSlots();
        break;
      case 'play':
        if (this.inDungeon) this.updateDungeonPlay(dt);
        else this.updatePlay(dt);
        break;
      case 'dialogue':
        this.updateDialogue(dt);
        break;
      case 'panel':
        this.updatePanel(dt);
        break;
      case 'pause':
        this.updatePause();
        break;
      case 'help':
        if (this.pressed('escape') || this.pressed('enter') || this.pressed('space') || this.input.takeClick()) {
          this.audio.play('menu');
          this.mode = 'pause';
        }
        break;
      case 'forge':
        this.updateForge();
        break;
      case 'shop':
        this.updateShop();
        break;
      case 'anchor':
        this.updateAnchor();
        break;
      case 'ending':
        this.updateEnding();
        break;
      case 'dead':
        this.updateDead(dt);
        break;
    }
    this.updateEffectsInMenus(dt);
    if (inRun && this.mode !== 'dead') {
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 9;
        this.saveNow();
      }
    }
    this.input.endFrame();
  }

  private pressed(k: string): boolean {
    return this.input.wasPressed(k);
  }
  private down(k: string): boolean {
    return this.input.isDown(k);
  }

  private updatePanel(dt: number): void {
    void dt;
    const click = this.input.takeClick();
    const A = UI.INV_UI;
    const { px, py, pw, ph } = A;
    // 鼠标 / 触屏点击：页签 / 技能行 / 面板外关闭（与 ui.drawInventoryPanel 布局共用 INV_UI）
    if (click) {
      if (click.x < px || click.x > px + pw || click.y < py || click.y > py + ph) {
        this.mode = 'play';
        this.audio.play('menu');
        return;
      }
      // 触屏 / 鼠标：右上角「关闭」按钮
      if (click.x >= A.px + A.pw - 82 && click.x <= A.px + A.pw - 10 && click.y >= A.py && click.y <= A.py + 26) {
        this.mode = 'play';
        this.audio.play('menu');
        return;
      }
      if (click.y >= A.tabY && click.y <= A.tabY + A.tabH) {
        for (let i = 0; i < A.tabCount; i++) {
          const tx = A.tabX + i * A.tabStep;
          if (click.x >= tx && click.x <= tx + A.tabW) {
            this.panelTab = i as 0 | 1 | 2 | 3;
            this.skillSel = 0;
            this.audio.play('menu');
            return;
          }
        }
      }
      if (this.panelTab === 1) {
        for (let i = 0; i < SKILL_KEYS.length; i++) {
          const iy = A.cy + i * A.skillStep;
          if (click.x >= A.cx && click.x <= A.cx + A.skillListW && click.y >= iy && click.y <= iy + A.skillH) {
            this.skillSel = i;
            this.audio.play('menu');
            return;
          }
        }
        for (let i = 0; i < 3; i++) {
          const bx = A.detailX + i * A.slotBtnStep;
          if (click.x >= bx && click.x <= bx + A.slotBtnW && click.y >= A.slotBtnY && click.y <= A.slotBtnY + A.slotBtnH) {
            this.assignSkillSlot(this.skillSel, i);
            return;
          }
        }
        if (click.x >= A.detailX && click.x <= A.detailX + A.upgradeBtnW && click.y >= A.upgradeBtnY && click.y <= A.upgradeBtnY + A.upgradeBtnH) {
          this.tryUpgradeSkill(this.skillSel);
          return;
        }
      }
      if (this.panelTab === 2) {
        for (let i = 0; i < 5; i++) {
          const iy = A.cy + i * 29;
          if (click.x >= A.cx && click.x <= A.cx + A.cw && click.y >= iy && click.y <= iy + 27) {
            this.skillSel = i;
            if (i === 0 && click.x >= A.cx + A.cw - 62) this.alternateWeapon = !this.alternateWeapon;
            else if (i === 0) this.cycleWeapon();
            else if (i === 1 || i === 4) this.cycleOutfit();
            else this.audio.play('menu');
            return;
          }
        }
      }
      // 背包页：点击旧卷轴提示条直接阅读（触屏无 R 键）
      if (this.panelTab === 0 && this.items.scroll > 0 && click.x >= A.cx && click.x <= A.cx + A.cw && click.y >= 218 && click.y <= 242) {
        this.openScrollReader();
        return;
      }
      return;
    }
    if (this.pressed('b') || this.pressed('tab') || this.pressed('escape')) {
      this.mode = 'play';
      this.audio.play('menu');
      return;
    }
    // 技能页：1/2/3 把选中技能装到槽位；其他页签 1–4 切页
    if (this.panelTab === 1) {
      for (let i = 0; i < 3; i++) {
        if (this.pressed(String(i + 1))) this.assignSkillSlot(this.skillSel, i);
      }
    } else {
      if (this.pressed('1')) {
        this.panelTab = 0;
        this.audio.play('menu');
      }
      if (this.pressed('2')) {
        this.panelTab = 1;
        this.skillSel = 0;
        this.audio.play('menu');
      }
      if (this.pressed('3')) {
        this.panelTab = 2;
        this.skillSel = 0;
        this.audio.play('menu');
      }
      if (this.pressed('4')) {
        this.panelTab = 3;
        this.skillSel = 0;
        this.audio.play('menu');
      }
    }
    if (this.pressed('q') || this.pressed('arrowleft')) {
      this.panelTab = ((this.panelTab + 3) % 4) as 0 | 1 | 2 | 3;
      this.skillSel = 0;
      this.audio.play('menu');
    }
    if (this.pressed('e') || this.pressed('arrowright')) {
      this.panelTab = ((this.panelTab + 1) % 4) as 0 | 1 | 2 | 3;
      this.skillSel = 0;
      this.audio.play('menu');
    }
    if (this.panelTab === 1) {
      const n = SKILL_KEYS.length;
      if (this.pressed('w') || this.pressed('arrowup')) {
        this.skillSel = (this.skillSel + n - 1) % n;
        this.audio.play('menu');
      }
      if (this.pressed('s') || this.pressed('arrowdown')) {
        this.skillSel = (this.skillSel + 1) % n;
        this.audio.play('menu');
      }
      if (this.pressed('enter') || this.pressed('space')) this.tryUpgradeSkill(this.skillSel);
    }
    if (this.panelTab === 2) {
      if (this.pressed('d')) this.alternateWeapon = !this.alternateWeapon;
      if (this.pressed('w') || this.pressed('arrowup')) this.skillSel = (this.skillSel + 4) % 5;
      if (this.pressed('s') || this.pressed('arrowdown')) this.skillSel = (this.skillSel + 1) % 5;
      if (this.pressed('enter') || this.pressed('space')) {
        if (this.skillSel === 0) this.cycleWeapon();
        else if (this.skillSel === 1 || this.skillSel === 4) this.cycleOutfit();
      }
    }
    // 阅读旧卷轴（第三幕起：写着落墨与第 0 笔的线索）
    if (this.pressed('r') && this.panelTab === 0 && this.items.scroll > 0) this.openScrollReader();
  }

  /** 展开旧卷轴对话（键盘 R / 触屏点击背包页提示条均可触发） */
  private openScrollReader(): void {
    this.mode = 'play';
    this.audio.play('scroll');
    const ended = this.flags.endingSeen || this.flags.epilogue;
    this.openDialogue(
      ended
        ? [
            { speaker: '旧卷轴', portrait: 12, text: '旧卷轴翻到背面，墨迹在月光下缓缓浮现：' },
            { speaker: '旧卷轴', portrait: 12, text: '「第 0 笔：把它画完。」' },
            { speaker: '旧卷轴', portrait: 12, text: `（第一页已经收笔。下一页的坐标：${NEXT_CANVAS_LINE}）` },
          ]
        : [
            { speaker: '旧卷轴', portrait: 12, text: '卷轴上的字迹在月光下缓缓浮现：' },
            { speaker: '旧卷轴', portrait: 12, text: '「先去墨锚落墨定稿，占下两处据点，守过一夜擦除潮；地牢深处的封印自会松开。」' },
            { speaker: '旧卷轴', portrait: 12, text: '（背面似乎还有一行字，被墨迹盖住了。）' },
          ],
      () => {
        this.audio.play('scroll');
        this.addToast(ended ? '旧卷轴背面：第 0 笔 · 把它画完。' : '旧卷轴已阅毕：先去墨锚落墨定稿', COLOR.cyan);
      }
    );
  }

  private skillUnlocked(key: SkillKey): boolean {
    if (key === 'slash') return this.equipment.sword;
    if (key === 'fire') return this.flags.fireLearned;
    if (key === 'ward') return this.player.level >= 2;
    if (key === 'rewrite') return this.flags.rewriteUnlocked;
    if (key === 'jumpSlash') return this.equipment.sword;
    if (key === 'starlight' || key === 'gust') return this.player.level >= 2;
    if (key === 'crescent') return this.equipment.sword && this.player.level >= 2;
    return true;
  }

  /** 主动技能是否已解锁（按技能 id） */
  private activeSkillUnlocked(id: ActiveSkillId): boolean {
    return this.skillUnlocked(ACTIVE_SKILL_RANK_KEY[id]);
  }

  private skillNames(): Record<SkillKey, string> {
    return {
      slash: '基础斩击',
      fire: '火球术',
      rewrite: '像素改写',
      jumpSlash: '跳斩',
      starlight: '星辉护体',
      gust: '疾风步',
      crescent: '月牙斩',
      ward: '星辉余韵（被动）',
      step: '疾风步·轻身（被动）',
    };
  }

  /** 把技能页当前选中的技能装到第 slotIndex 个槽位（重复则交换） */
  assignSkillSlot(index: number, slotIndex: number): boolean {
    const key = SKILL_KEYS[index];
    if (!key || slotIndex < 0 || slotIndex > 2) return false;
    this.skillSel = index;
    const activeId = (Object.keys(ACTIVE_SKILL_RANK_KEY) as ActiveSkillId[]).find((id) => ACTIVE_SKILL_RANK_KEY[id] === key);
    if (!activeId) {
      this.setPanelMsg('基础斩击与被动技能固定在身上，不占主动技能槽');
      this.audio.play('menu');
      return false;
    }
    if (!this.skillUnlocked(key)) {
      const def = ACTIVE_SKILL_BY_ID[activeId];
      this.setPanelMsg(`「${def.name}」尚未解锁：${def.unlockHint}`);
      this.audio.play('menu');
      return false;
    }
    const prevSlot = this.skillSlots.indexOf(activeId);
    const replaced = this.skillSlots[slotIndex]!;
    this.skillSlots[slotIndex] = activeId;
    if (prevSlot >= 0 && prevSlot !== slotIndex) this.skillSlots[prevSlot] = replaced;
    this.setPanelMsg(`已把「${ACTIVE_SKILL_BY_ID[activeId].name}」装到槽 ${slotIndex + 1}（${SKILL_SLOT_LABELS[slotIndex]}）`);
    this.addToast(`技能槽 ${slotIndex + 1}（${SKILL_SLOT_LABELS[slotIndex]}）→ ${ACTIVE_SKILL_BY_ID[activeId].name}`, ACTIVE_SKILL_BY_ID[activeId].color);
    this.audio.play('menu');
    this.saveNow();
    return true;
  }

  private nextWeapon(): WeaponDef {
    const i = WEAPONS.findIndex(w => w.id === this.equipment.weapon);
    return resolveWeaponStats(WEAPONS[(i + (this.alternateWeapon ? 2 : 1)) % WEAPONS.length]!.id, this.levels);
  }

  cycleWeapon(): void {
    if (!this.equipment.sword) {
      this.addToast('去铁匠铺找格伦买学徒短剑（12 金币）', COLOR.gold);
      return;
    }
    const next = this.nextWeapon();
    if (this.ownedWeapons.includes(next.id)) {
      this.equipment.weapon = next.id;
      this.audio.play('trade');
      this.saveNow();
    } else if (next.id !== 'apprentice_sword') {
      const msg = this.transact({ kind: 'buy', id: next.id });
      if (this.equipment.weapon !== next.id) {
        this.setPanelMsg(msg);
        return;
      }
    }
    this.alternateWeapon = false;
    this.setPanelMsg(`已装备 ${next.name}`);
  }

  /** 装备页：在已拥有的时装间切换（现代冲锋衣 ↔ 旧冒险装；外观/头像/立绘同步） */
  cycleOutfit(): void {
    const owned: OutfitId[] = ['civil'];
    if (this.hasAdventurerOutfit()) owned.push('adventurer');
    const cur = this.currentOutfit();
    const idx = owned.indexOf(cur);
    if (owned.length <= 1) {
      this.addToast('还没有其他时装——去莉莉处买旧冒险装（8 金币）', COLOR.gold);
      this.audio.play('menu');
      return;
    }
    const next = owned[(idx + 1 + owned.length) % owned.length]!;
    this.equipment.outfit = next;
    const def = OUTFIT_BY_ID[next];
    this.addToast(`已换装：${def.name} · 地图小人 / 头像 / 立绘已同步`, def.id === 'civil' ? COLOR.cyan : COLOR.gold);
    this.burst(this.player.x, this.player.y - 14, def.id === 'civil' ? '#ffb066' : '#7fe7ff', 12);
    this.audio.play('trade');
    this.saveNow();
  }

  tryUpgradeSkill(index: number): boolean {
    const key = SKILL_KEYS[index];
    if (!key) return false;
    this.skillSel = index;
    const names = this.skillNames();
    if (!this.skillUnlocked(key)) {
      const def = ACTIVE_SKILLS.find((s) => ACTIVE_SKILL_RANK_KEY[s.id] === key);
      const lockMsg =
        key === 'slash'
          ? '基础斩击：先去铁匠铺找格伦购置学徒短剑（12 金币）'
          : key === 'fire'
            ? '火球术：先去星辉魔法塔找露娜学（免费，先看星辉认不认你）'
            : def
              ? `${def.name}：${def.unlockHint}`
              : key === 'ward'
                ? '星辉余韵：觉醒度 Lv.2 后解锁（受击无敌 +0.25s / 点）'
                : '像素改写：在西北遗迹拜访艾拉后解锁';
      this.setPanelMsg(lockMsg);
      this.audio.play('menu');
      return false;
    }
    if (this.skills[key] >= SKILL_MAX_RANK) {
      this.setPanelMsg(`「${names[key]}」已达到最高等级 ${SKILL_MAX_RANK}`);
      this.audio.play('menu');
      return false;
    }
    if (this.skillPoints <= 0) {
      this.setPanelMsg('没有可用的技能点（升级觉醒度 / 首次落墨 / 艾拉的馈赠获得）');
      this.audio.play('menu');
      return false;
    }
    this.skillPoints--;
    this.skills[key]++;
    this.setPanelMsg(`「${names[key]}」提升至 ${this.skills[key]}/${SKILL_MAX_RANK}（剩余技能点 ${this.skillPoints}）`);
    this.addToast(`「${names[key]}」升级！Lv.${this.skills[key]}/${SKILL_MAX_RANK}`, '#ffe89a');
    this.audio.play('levelup');
    this.saveNow();
    return true;
  }

  private setPanelMsg(msg: string): void {
    this.panelMsg = msg;
    this.panelMsgT = 2.8;
  }

  // ---------- 墨锚面板（落墨 / 加固 / 修补 / 补给） ----------
  absTime(): number {
    return (this.day - 1) * 24 + this.hours;
  }

  private supplyWait(): number {
    const id = this.anchorId;
    if (!id) return 0;
    return Math.max(0, this.strongholds[id]!.supplyReadyAbs - this.absTime());
  }

  private openAnchor(id: StrongholdId): void {
    this.anchorId = id;
    this.anchorMsg = '';
    this.anchorTeleport = false;
    this.mode = 'anchor';
    this.player.moving = false;
    this.audio.play('dialog');
  }

  /** 墨锚传送目的地（v1.4）：晨星镇广场 + 其他已落墨据点 */
  private teleportTargets(id: StrongholdId): { key: string; label: string; x: number; y: number }[] {
    const out: { key: string; label: string; x: number; y: number }[] = [
      { key: '1', label: '晨星镇广场', x: this.world.playerSpawn.x, y: this.world.playerSpawn.y },
    ];
    for (const d of STRONGHOLDS) {
      if (d.id === id || !this.strongholds[d.id]?.captured) continue;
      const pos = this.openSpawnPos(d.tx, d.tz + 1.6);
      out.push({ key: String(out.length + 1), label: `墨锚·${d.name}`, x: pos.x, y: pos.y });
    }
    return out.slice(0, 4);
  }

  anchorView(): AnchorView {
    const id = this.anchorId ?? 'camp';
    const def = STRONGHOLD_BY_ID[id];
    const st = this.strongholds[id]!;
    const guardsLeft = this.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === id).length;
    const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
    const captured = st.captured;
    const wait = this.supplyWait();
    const goldRepair = quoteAction(this.economy(id), { kind: 'repair', material: false });
    const patch = quoteAction(this.economy(id), { kind: 'repair', material: true });
    let rows: AnchorView['rows'];
    if (captured && this.anchorTeleport) {
      rows = this.teleportTargets(id).map((t) => ({ key: t.key, label: t.label, cost: '免费', disabled: false }));
      if (rows.length < 4) rows.push({ key: String(rows.length + 1), label: '返回', cost: 'Esc', disabled: false });
    } else if (captured) {
      rows = [
        {
          key: '1',
          label: st.anchorLevel >= 2 ? '加固墨锚（已满级）' : '加固墨锚',
          cost: st.anchorLevel >= 2 ? '—' : `${FORTIFY_COST.coin} 金币 + ${FORTIFY_COST.ink} 墨`,
          disabled: st.anchorLevel >= 2 || this.items.coin < FORTIFY_COST.coin || this.items.ink < FORTIFY_COST.ink,
        },
        {
          key: '2',
          label: '修补稳定度 +1',
          cost: `${goldRepair.cost.coin} 金币`,
          disabled: !!goldRepair.error,
        },
        {
          key: '3',
          label: '补给休整（回满生命与魔力）',
          cost: st.anchorLevel < 2 ? '需加固' : wait > 0 ? `约 ${Math.ceil(wait * 14)} 秒` : '免费',
          disabled: st.anchorLevel < 2 || wait > 0,
        },
        {
          key: '4',
          label: '墨锚传送（回镇 / 其他据点）',
          cost: '免费',
          disabled: false,
        },
        { key: '5', label: '素材修补 +1', cost: `凝胶 ${patch.cost.gel} + 哥布林耳 ${patch.cost.ear}`, disabled: !!patch.error },
      ];
      if (id === 'pond' && this.waitingForPond() && !this.tide.active) {
        rows.push({ key: '6', label: '守至下一波夜潮', cost: '推进时钟', disabled: false });
      }
    } else {
      rows = [
        { key: '1', label: '落墨定稿', cost: `墨 ×${INK_CAPTURE_COST}`, disabled: guardsLeft > 0 || this.items.ink < INK_CAPTURE_COST },
        { key: '2', label: '离开', cost: 'Esc', disabled: false },
      ];
    }
    return {
      name: def.name,
      blurb: def.blurb,
      captured,
      ink: this.items.ink,
      guardsLeft,
      guardTotal: def.guardCount,
      cost: INK_CAPTURE_COST,
      stability: st.stability,
      maxStability: maxStab,
      anchorLevel: st.anchorLevel,
      canUpgrade: st.anchorLevel < 2,
      canRepair: st.stability < maxStab,
      supplyWaitSec: wait * 14,
      rows,
      msg: this.anchorMsg || (this.anchorTeleport ? '选择传送目的地（免费）· Esc 返回' : ''),
      touch: this.input.touchMode,
    };
  }

  private updateAnchor(): void {
    const id = this.anchorId;
    if (!id) {
      this.mode = 'play';
      return;
    }
    if (this.pressed('escape') || this.pressed('e') || this.pressed('p')) {
      if (this.anchorTeleport) {
        this.anchorTeleport = false;
        this.anchorMsg = '';
        this.audio.play('menu');
        return;
      }
      this.mode = 'play';
      this.anchorMsg = '';
      this.audio.play('menu');
      return;
    }
    const captured = this.strongholds[id]!.captured;
    const targets = captured && this.anchorTeleport ? this.teleportTargets(id) : [];
    if (this.anchorTeleport) {
      for (let i = 0; i < targets.length; i++) {
        if (this.pressed(String(i + 1))) {
          this.doTeleport(targets[i]!);
          return;
        }
      }
      if (targets.length < 4 && this.pressed(String(targets.length + 1))) {
        this.anchorTeleport = false;
        this.anchorMsg = '';
        this.audio.play('menu');
        return;
      }
    } else if (captured && this.pressed('5')) this.repairStronghold(id, true);
    else if (captured && this.pressed('6')) this.anchorRowAction(id, 5);
    else if (this.pressed('1')) this.anchorPrimary(id);
    else if (this.pressed('2')) {
      if (captured) this.repairStronghold(id);
      else {
        this.mode = 'play';
        this.anchorMsg = '';
        this.audio.play('menu');
        return;
      }
    } else if (this.pressed('3')) this.anchorSupply(id);
    else if (captured && this.pressed('4')) {
      this.anchorTeleport = true;
      this.anchorMsg = '';
      this.audio.play('dialog');
      return;
    }
    const click = this.input.takeClick();
    if (!click) return;
    const A = UI.ANCHOR_UI;
    const rows = this.anchorView().rows;
    for (let i = 0; i < rows.length; i++) {
      const ry = A.rowY0 + i * A.rowStep;
      if (click.x >= A.rowX && click.x <= A.rowX + A.rowW && click.y >= ry && click.y <= ry + A.rowH) {
        this.anchorRowAction(id, i);
        return;
      }
    }
    if (click.x < A.px || click.x > A.px + A.pw || click.y < A.py || click.y > A.py + A.ph) {
      this.mode = 'play';
      this.anchorMsg = '';
      this.audio.play('menu');
    }
  }

  private anchorRowAction(id: StrongholdId, i: number): void {
    const captured = this.strongholds[id]!.captured;
    if (this.anchorTeleport) {
      const targets = this.teleportTargets(id);
      if (i < targets.length) {
        this.doTeleport(targets[i]!);
        return;
      }
      this.anchorTeleport = false;
      this.anchorMsg = '';
      this.audio.play('menu');
      return;
    }
    if (i === 4 && captured) this.repairStronghold(id, true);
    else if (i === 5 && captured && id === 'pond' && this.waitingForPond() && !this.tide.active) {
      const next = this.nextTideAbsTime();
      this.day = Math.floor(next / 24) + 1;
      this.hours = next % 24;
      this.mode = 'play';
      // 主动守夜会跳过数小时，收起上一轮的占领或失守提示。
      this.bannerT = 0;
      this.toasts = [];
      this.startTide();
    } else if (i === 0) this.anchorPrimary(id);
    else if (i === 1) {
      if (captured) this.repairStronghold(id);
      else {
        this.mode = 'play';
        this.anchorMsg = '';
        this.audio.play('menu');
      }
    } else if (i === 2) this.anchorSupply(id);
    else if (i === 3 && captured) {
      this.anchorTeleport = true;
      this.anchorMsg = '';
      this.audio.play('dialog');
    }
  }

  private doTeleport(t: { label: string; x: number; y: number }): void {
    const p = this.player;
    p.x = t.x;
    p.y = t.y;
    p.moving = false;
    this.cam.x = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    this.cam.y = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    this.glitchT = 0.6;
    this.burst(p.x, p.y - 10, '#7fe7ff', 22);
    this.burst(p.x, p.y - 10, '#b9b2ff', 14);
    this.addToast(`墨锚传送：抵达 ${t.label}`, COLOR.cyan);
    this.audio.play('scroll');
    this.anchorTeleport = false;
    this.anchorMsg = '';
    this.mode = 'play';
    this.markExplored();
    this.saveNow();
  }

  private anchorPrimary(id: StrongholdId): void {
    if (this.strongholds[id]!.captured) this.fortifyStronghold(id);
    else this.captureStronghold(id);
  }

  private captureStronghold(id: StrongholdId): void {
    if (this.strongholds[id].captured || this.quest.stage < RECAPTURE_STAGE) return;
    const def = STRONGHOLD_BY_ID[id];
    const st = this.strongholds[id]!;
    const guardsLeft = this.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === id).length;
    if (guardsLeft > 0) {
      this.anchorMsg = `附近还有 ${guardsLeft} 名守卫，先清掉它们再落墨。`;
      this.audio.play('menu');
      return;
    }
    if (this.items.ink < INK_CAPTURE_COST) {
      this.anchorMsg = `墨不足（需要 ${INK_CAPTURE_COST}，现有 ${this.items.ink}）——清怪、委托与守夜都能得到墨。`;
      this.audio.play('menu');
      return;
    }
    const firstEver = this.flags.strongholdsLost === 0 && this.capturedStrongholds().length === 0;
    this.items.ink -= INK_CAPTURE_COST;
    st.captured = true;
    st.stability = STABILITY_MAX[st.anchorLevel as 1 | 2];
    st.nextYieldAbs = this.absTime() + YIELD_INTERVAL_HOURS;
    st.supplyReadyAbs = 0;
    if (firstEver) this.skillPoints += 1;
    this.suppressAroundStronghold(id);
    const pos = strongholdAnchorPos(def);
    this.burst(pos.x, pos.y - 8, '#7fe7ff', 26);
    this.burst(pos.x, pos.y - 8, '#b9b2ff', 16);
    this.anchorMsg = `落墨定稿！${def.name} 已成为据点。${firstEver ? '获得 1 技能点。' : ''}`;
    this.bannerT = 3.2;
    this.bannerTitle = `落墨定稿 · ${def.name}`;
    this.bannerSub = `据点 ${this.capturedStrongholds().length}/${STRONGHOLDS.length} · 每 ${YIELD_INTERVAL_HOURS} 小时产出墨与金币`;
    this.audio.play('quest');
    this.glitchT = 0.5;
    this.reconcileProgress();
    this.saveNow();
  }

  private fortifyStronghold(id: StrongholdId): void {
    const st = this.strongholds[id]!;
    const def = STRONGHOLD_BY_ID[id];
    if (st.anchorLevel >= 2) {
      this.anchorMsg = '墨锚已经加固到最高等级。';
      this.audio.play('menu');
      return;
    }
    if (this.items.coin < FORTIFY_COST.coin || this.items.ink < FORTIFY_COST.ink) {
      this.anchorMsg = `材料不足：加固需要 ${FORTIFY_COST.coin} 金币 + ${FORTIFY_COST.ink} 墨`;
      this.audio.play('menu');
      return;
    }
    this.items.coin -= FORTIFY_COST.coin;
    this.items.ink -= FORTIFY_COST.ink;
    st.anchorLevel = 2;
    st.stability = STABILITY_MAX[2];
    const pos = strongholdAnchorPos(def);
    this.burst(pos.x, pos.y - 6, '#ffe89a', 24);
    this.anchorMsg = '墨锚加固完成：稳定度上限 5、夜潮擦除团 3→2，并开启补给点。';
    this.addToast(`${def.name}：墨锚加固完成（补给点已开启）`, COLOR.gold);
    this.bannerT = 2.6;
    this.bannerTitle = `墨锚加固 · ${def.name}`;
    this.bannerSub = '稳定度上限 5 · 夜潮减弱 · 解锁补给休整';
    this.audio.play('levelup');
    this.saveNow();
  }

  private repairStronghold(id: StrongholdId, material = false): void {
    this.anchorMsg = this.transact({ kind: 'repair', material }, id);
  }

  private anchorSupply(id: StrongholdId): void {
    const st = this.strongholds[id]!;
    if (!st.captured) return;
    if (st.anchorLevel < 2) {
      this.anchorMsg = '加固墨锚后才会开启补给点。';
      this.audio.play('menu');
      return;
    }
    if (this.absTime() < st.supplyReadyAbs) {
      this.anchorMsg = `补给点还在整理（约 ${Math.ceil((st.supplyReadyAbs - this.absTime()) * 14)} 秒）`;
      this.audio.play('menu');
      return;
    }
    const p = this.player;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    st.supplyReadyAbs = this.absTime() + SUPPLY_COOLDOWN_HOURS;
    this.anchorMsg = '在补给点休整：生命与魔力已回满。';
    this.audio.play('potion');
    this.burst(p.x, p.y - 12, '#ffe89a', 12);
    this.saveNow();
  }

  private updatePause(): void {
    const click = this.input.takeClick();
    const choice = click && UI.pauseChoiceAt(click.x, click.y, this.pauseConfirm !== null);
    if (choice !== null) {
      if (this.pauseConfirm !== null) this.pauseConfirm = choice === 1 ? 1 : 0;
      else this.pauseSel = choice;
    }
    // 返回标题二次确认（M5）
    if (this.pauseConfirm !== null) {
      if (this.pressed('escape') || this.pressed('p')) {
        this.pauseConfirm = null;
        this.audio.play('menu');
        return;
      }
      if (
        this.pressed('w') || this.pressed('arrowup') || this.pressed('s') || this.pressed('arrowdown') ||
        this.pressed('a') || this.pressed('arrowleft') || this.pressed('d') || this.pressed('arrowright')
      ) {
        this.pauseConfirm = this.pauseConfirm === 0 ? 1 : 0;
        this.audio.play('menu');
        return;
      }
      if (choice !== null || this.pressed('enter') || this.pressed('space')) {
        if (this.pauseConfirm === 1) {
          this.backToTitle();
        } else {
          this.pauseConfirm = null;
          this.audio.play('menu');
        }
      }
      return;
    }
    if (this.pressed('escape') || this.pressed('p')) {
      this.mode = 'play';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('w') || this.pressed('arrowup')) {
      this.pauseSel = (this.pauseSel + 3) % 4;
      this.audio.play('menu');
    }
    if (this.pressed('s') || this.pressed('arrowdown')) {
      this.pauseSel = (this.pauseSel + 1) % 4;
      this.audio.play('menu');
    }
    if (choice !== null || this.pressed('enter') || this.pressed('space')) {
      if (this.pauseSel === 0) {
        this.mode = 'play';
        this.audio.play('menu');
      } else if (this.pauseSel === 1) {
        this.mode = 'help';
        this.audio.play('menu');
      } else if (this.pauseSel === 2) {
        const on = this.audio.toggle();
        this.audio.play('menu');
        if (on) this.addToast('音效已开启', COLOR.cyan);
      } else {
        this.pauseConfirm = 0;
        this.audio.play('menu');
      }
    }
  }

  private economy(anchorId?: StrongholdId): Economy {
    const reserve = this.quest.stage === ST.GEAR
      ? (this.equipment.sword ? 0 : SWORD_PRICE) + (this.hasAdventurerOutfit() ? 0 : OUTFIT_PRICE)
      : 0;
    return {
      items: this.items, ownedWeapons: this.ownedWeapons, levels: this.levels, reserve,
      stage: this.quest.stage, side: this.side, pondUnderAttack: this.tide.active && this.tide.strongholdId === 'pond',
      anchor: anchorId ? this.strongholds[anchorId] : undefined,
    };
  }

  private transact(action: Action, anchorId?: StrongholdId): string {
    const { next, error, result } = quoteAction(this.economy(anchorId), action);
    if (!next) {
      this.audio.play('menu');
      return error;
    }
    this.items = next.items;
    this.levels = next.levels;
    this.ownedWeapons = next.ownedWeapons;
    this.side = next.side;
    if (next.equip) this.equipment.weapon = next.equip;
    if (anchorId && next.stability !== undefined) this.strongholds[anchorId].stability = next.stability;
    this.audio.play('trade');
    this.saveNow();
    return result;
  }

  private updateShop(): void {
    const click = this.input.takeClick();
    const S = UI.SHOP_UI;
    if (this.pressed('escape') || this.pressed('p') || this.pressed('e') ||
      (click && (click.x < S.px || click.x > S.px + S.pw || click.y < S.py || click.y > S.py + S.ph))) {
      this.mode = 'play';
      this.audio.play('menu');
      return;
    }
    const actions: Action[] = [{ kind: 'potion' }, { kind: 'sell', item: 'gel' }, { kind: 'sell', item: 'ear' }, { kind: 'sell', item: 'herb' }];
    for (const [i, action] of actions.entries()) {
      const y = S.rowY0 + i * S.rowStep;
      if (this.pressed(String(i + 1)) || (click && click.x >= S.px + 14 && click.x <= S.px + S.pw - 14 && click.y >= y && click.y < y + S.rowH)) {
        this.shopMsg = this.transact(action);
        return;
      }
    }
  }

  private openForge(): void {
    this.forgeSel = this.side === 'forge' ? 5 : 0;
    this.forgeMsg = '';
    this.mode = 'forge';
    this.audio.play('menu');
  }

  private sideGoal(): string {
    return getQuestView(this.side, this.quest.stage, this.strongholds.pond.captured);
  }

  private forgeView(): UI.ForgeView {
    const { tip, action } = RECIPES[this.forgeSel]!;
    const q = quoteAction(this.economy(), action);
    const rows = (Object.keys(q.cost) as (keyof typeof RESOURCE)[]).map(key => ({
      name: RESOURCE[key], need: q.cost[key]!, have: this.items[key], source: SOURCE[key],
    }));
    const compare = (w: WeaponDef | null) => w ? `${w.name}  攻+${w.atkBonus}  速×${w.speed}  暴${Math.round(w.crit * 100)}%` : '无武器';
    const details = [compare(this.weaponDef())];
    if ('id' in action) {
      const levels = { ...this.levels };
      if (action.kind === 'upgrade' && levels[action.id] < MAX_REFINE) levels[action.id]++;
      details.push('→ ' + compare(resolveWeaponStats(action.id, levels)));
    } else if (action.kind === 'story') {
      details[0] = this.sideGoal() || '接到清剿后，找格伦';
      details.push('名钉仅一枚 · 选择后不能改铸');
    } else details.push(`药水库存 ${this.items.potion} → ${this.items.potion + 1}`);
    return { labels: RECIPES.map(r => r.label), sel: this.forgeSel, rows, tip, details, error: q.error,
      msg: this.forgeMsg, touch: this.input.touchMode };
  }

  private updateForge(): void {
    const click = this.input.takeClick();
    const f = UI.FORGE_UI;
    const hit = (x: number, y: number, w: number, h: number) =>
      click && click.x >= x && click.x < x + w && click.y >= y && click.y < y + h;
    if (this.pressed('escape') || this.pressed('e') || hit(f.closeX, 12, 64, 26)) {
      this.mode = 'play';
      this.audio.play('menu');
      return;
    }
    for (let i = 0; i < RECIPES.length; i++) {
      if (this.pressed(String(i + 1)) || hit(f.x, f.y + i * f.step, f.w, f.step)) {
        this.forgeSel = i;
        this.forgeMsg = '';
        return;
      }
    }
    const dir = this.pressed('w') || this.pressed('arrowup') ? -1 : this.pressed('s') || this.pressed('arrowdown') ? 1 : 0;
    if (dir) {
      this.forgeSel = (this.forgeSel + dir + RECIPES.length) % RECIPES.length;
      this.forgeMsg = '';
    } else if (this.pressed('enter') || hit(f.okX, f.okY, f.okW, 28)) {
      this.forgeMsg = this.transact(RECIPES[this.forgeSel]!.action);
    }
  }

  private updateDead(dt: number): void {
    this.deathT += dt;
    this.updateWorldAmbient(dt);
    if (this.deathT <= 2.0) return;
    const p = this.player;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    p.invulnT = 2;
    p.dir = 'down';
    p.moving = false;
    this.projectiles = [];
    if (this.deathInDungeon && this.inDungeon && this.dungeon) {
      p.x = this.dungeon.data.spawn.x;
      p.y = this.dungeon.data.spawn.y;
      this.resetDungeonMonsters();
      this.camToPlayer(true);
      this.mode = 'play';
      this.fadeIn = 1;
      this.audio.play('reset');
      this.addToast('墨迹重新拼合——你在地牢入口大厅苏醒', COLOR.cyan);
      this.saveNow();
      return;
    }
    // 主世界：第一次/每次死亡都在南街一格一格拼合复活
    this.inDungeon = false;
    this.dungeon = null;
    this.deathInDungeon = false;
    p.x = this.world.playerSpawn.x;
    p.y = this.world.playerSpawn.y;
    this.camToPlayer(true);
    this.mode = 'play';
    this.fadeIn = 1;
    this.reviveFxT = 1.3;
    this.audio.play('reset');
    this.addToast('像素重新拼合——你在晨星镇南街苏醒', COLOR.cyan);
    if (!this.flags.firstDeathSeen) {
      this.flags.firstDeathSeen = true;
      this.setThought('一格一格……我又拼回来了。', 3.4);
      this.addToast('第一次死亡：世界把你「重置」回了南街', COLOR.text);
    }
    this.saveNow();
  }

  private camToPlayer(instant = false): void {
    const p = this.player;
    const tx = Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    const ty = Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    if (instant) {
      this.cam.x = tx;
      this.cam.y = ty;
    }
  }

  setThought(text: string, t = 3): void {
    this.thought = { text, t };
  }

  private updateEffectsInMenus(dt: number): void {
    if (this.panelMsgT > 0) {
      this.panelMsgT -= dt;
      if (this.panelMsgT <= 0) this.panelMsg = null;
    }
    if (this.thought) {
      this.thought.t -= dt;
      if (this.thought.t <= 0) this.thought = null;
    }
    if (this.reviveFxT > 0) this.reviveFxT = Math.max(0, this.reviveFxT - dt);
    if (this.mode === 'pause' || this.mode === 'help' || this.mode === 'panel' || this.mode === 'forge' || this.mode === 'shop' || this.mode === 'anchor') return;
    this.toasts = this.toasts.filter((t) => {
      t.t -= dt;
      return t.t > 0;
    });
    this.floaters = this.floaters.filter((f) => {
      f.life -= dt;
      f.y -= 12 * dt;
      return f.life > 0;
    });
  }

  private updateWorldAmbient(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const a of this.arcFx) a.t -= dt;
    this.arcFx = this.arcFx.filter((a) => a.t > 0);
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      if (this.shakeT <= 0) this.shakeMag = 0;
    }
    if (this.fadeIn > 0) this.fadeIn = Math.max(0, this.fadeIn - dt * 1.8);
    if (this.glitchT > 0) this.glitchT = Math.max(0, this.glitchT - dt * 1.1);
  }

  private updateDialogue(dt: number): void {
    this.updateWorldAmbient(dt);
    const dlg = this.dialogue;
    if (!dlg) {
      this.mode = 'play';
      return;
    }
    dlg.charT += dt;
    const line = dlg.lines[dlg.index]!;
    const total = line.text.length / 36;
    const advance = this.pressed('e') || this.pressed('space') || this.pressed('enter') || !!this.input.takeClick();
    if (!advance) {
      // L9：对话中 Esc 不再跳过整段并触发 onDone，只补全当前句
      if (this.pressed('escape') && dlg.charT < total) {
        dlg.charT = total;
        this.audio.play('dialog');
      }
      return;
    }
    if (dlg.charT < total) {
      dlg.charT = total;
      this.audio.play('dialog');
      return;
    }
    if (dlg.index < dlg.lines.length - 1) {
      dlg.index++;
      dlg.charT = 0;
      this.audio.play('dialog');
    } else {
      this.closeDialogue(true);
    }
  }

  private openDialogue(lines: DialogueLine[], onDone?: () => void): void {
    this.dialogue = { lines, index: 0, charT: 0, onDone };
    this.mode = 'dialogue';
    this.player.moving = false;
    this.audio.play('dialog');
  }

  private closeDialogue(runDone: boolean): void {
    const dlg = this.dialogue;
    this.dialogue = null;
    this.mode = 'play';
    this.cutsceneFlash = false;
    // L7：对话结束给 2 秒免战缓冲，避免刚关闭对话框就被贴脸魔物偷袭
    this.player.invulnT = Math.max(this.player.invulnT, 2);
    this.audio.play('dialog');
    if (runDone && dlg?.onDone) dlg.onDone();
  }

  private openShop(npcId: string): void {
    this.shopNpc = npcId;
    this.shopMsg = '';
    this.mode = 'shop';
    this.player.moving = false;
    this.audio.play('dialog');
  }

  // ---------- 探索 / 战斗 ----------
  private activeMonsters(): Monster[] {
    return this.inDungeon && this.dungeon ? this.dungeon.monsters : this.monsters;
  }

  private activeCollision(): { moveWithCollision: (e: { x: number; y: number }, dx: number, dy: number, r: number) => void; isSolidAt: (x: number, y: number) => boolean } {
    return this.inDungeon && this.dungeon ? this.dungeon.data : this.world;
  }

  private stepBonus(): number {
    return this.skills.step * 0.06;
  }

  private rewriteStunDur(): number {
    return 2.2 + this.skills.rewrite * 0.4;
  }

  private rewriteBarrierDur(): number {
    return 4 + this.skills.rewrite * 0.4;
  }

  private rewriteCdDur(): number {
    return Math.max(3, REWRITE_CD - this.skills.rewrite * 0.6);
  }

  // ---------- v1.6 战斗：自动锁定 / 3 段连击 / 3 技能槽 / 打击反馈 ----------

  private addHitstop(sec: number, stagger = 0): void {
    this.hitstopT = Math.max(this.hitstopT, Math.min(0.05, (sec + stagger) * 0.48));
  }

  private addShake(mag: number, sec: number): void {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeT = Math.max(this.shakeT, sec);
  }

  private shakeOffset(): { x: number; y: number } {
    if (this.shakeT <= 0 || this.shakeMag <= 0) return { x: 0, y: 0 };
    const k = Math.min(1, this.shakeT * 12);
    return {
      x: Math.round(Math.sin(this.time * 91) * this.shakeMag * k),
      y: Math.round(Math.cos(this.time * 73) * this.shakeMag * 0.7 * k),
    };
  }

  private spawnSlashArc(
    x: number,
    y: number,
    angle: number,
    radius: number,
    sweep: number,
    color: string,
    accent: string,
    maxT: number,
    kind: SlashArcFx['kind'] = 'arc', reverse=false
  ): void {
    this.arcFx.push({ x, y, angle, radius, sweep, color, accent, t: maxT, maxT, kind, reverse });
    if (this.arcFx.length > 18) this.arcFx.shift();
  }

  private monsterCenterY(m: Monster): number {
    return m.y - (m.kind === 'goblin_king' ? 20 : 8);
  }

  /** 自动锁定：最近目标优先 + 当前目标滞回 + 1.25s 锁定时长，离远/死亡自动取消 */
  private updateAutoLock(dt: number): void {
    const p = this.player;
    const monsters = this.activeMonsters();
    if (this.lockTarget) {
      const lt = this.lockTarget;
      const d = Math.hypot(lt.x - p.x, this.monsterCenterY(lt) - (p.y - 10));
      if (lt.dead || monsters.indexOf(lt) < 0 || d > LOCK_CANCEL_RANGE) {
        this.lockTarget = null;
        this.lockT = 0;
      }
    }
    this.lockT = Math.max(0, this.lockT - dt);
    if (this.lockTarget && this.lockT > 0) return;
    let best: Monster | null = null;
    let bestScore = Infinity;
    const [fx, fy] = DIR_VEC[p.dir];
    for (const m of monsters) {
      if (m.dead) continue;
      const dx = m.x - p.x;
      const dy = this.monsterCenterY(m) - (p.y - 10);
      const d = Math.hypot(dx, dy);
      if (d > LOCK_RANGE) continue;
      const dot = d > 0 ? (dx * fx + dy * fy) / d : 1;
      let score = d;
      if (m === this.lockTarget) score -= LOCK_SWITCH_WEIGHT;
      if (dot > 0.35) score -= 10;
      if (m.elite) score -= 6;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
    if (best && best !== this.lockTarget) {
      this.lockTarget = best;
      this.lockT = LOCK_HOLD;
      this.audio.play('lock');
    } else if (!best) {
      this.lockTarget = null;
    }
  }

  /** 当前瞄准向量：优先锁定目标（技能/普攻自动对准），无目标时按朝向 */
  private aimVec(): { x: number; y: number; hasTarget: boolean } {
    const p = this.player;
    const t = this.lockTarget;
    if (t && !t.dead) {
      const dx = t.x - p.x;
      const dy = this.monsterCenterY(t) - (p.y - 10);
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < LOCK_CANCEL_RANGE + 40) return { x: dx / d, y: dy / d, hasTarget: true };
    }
    const [fx, fy] = DIR_VEC[p.dir];
    return { x: fx, y: fy, hasTarget: false };
  }

  private faceLock(): void {
    const t = this.lockTarget;
    if (!t || t.dead) return;
    const dx = t.x - this.player.x;
    const dy = this.monsterCenterY(t) - (this.player.y - 10);
    if (Math.hypot(dx, dy) < LOCK_CANCEL_RANGE + 40) this.player.dir = dirFromVec(dx, dy);
  }

  /** J 普攻 / K·L·U 技能槽输入（主世界与地牢共用；技能键跟随当前槽位） */
  private handleCombatInputs(): void {
    if (this.pressed('j')) this.pressAttack();
    for (let i = 0; i < 3; i++) {
      if (this.pressed(SKILL_SLOT_KEYS[i])) this.tryActiveSkill(this.skillSlots[i] ?? DEFAULT_SKILL_SLOTS[i]!, i);
    }
  }

  private pressAttack(): void {
    const p = this.player;
    if (!this.equipment.sword || !this.weaponDef()) {
      this.jBuffered = false;
      this.addFloater(p.x, p.y - 36, '手里没家伙', '#ffd98a');
      this.addToast('手里没家伙——先去铁匠铺找格伦（学徒短剑 12 金币）。', COLOR.gold);
      this.audio.play('menu');
      return;
    }
    if (p.attackT > 0 || this.pendingSkill || this.jump || this.dash || p.recoverT > 0) {
      // 连段/收招窗口内先缓冲，命中后立即接下一段（取消后摇）
      this.jBuffered = true;
      return;
    }
    if (p.attackCd > 0) {
      if (p.attackCd <= 0.18) this.jBuffered = true;
      else this.addFloater(p.x, p.y - 36, '挥剑冷却中', '#c9d2e8');
      return;
    }
    this.startSwing();
  }

  /** 主动技能槽入口：校验解锁 / 冷却 / MP，普攻可取消接技能 */
  private tryActiveSkill(id: ActiveSkillId, slot: number): void {
    const p = this.player;
    const def = ACTIVE_SKILL_BY_ID[id];
    if (!def) return;
    if (!this.activeSkillUnlocked(id)) {
      if (id === 'fire') {
        this.addFloater(p.x, p.y - 38, '不会魔法', '#c9b8ff');
        this.addToast('还没学过魔法——去星辉魔法塔找露娜。', '#c9b8ff');
      } else if (id === 'rewrite') {
        this.addFloater(p.x, p.y - 38, '尚未领悟像素改写（找艾拉）', '#c9b8ff');
        this.addToast('像素改写：在西北遗迹拜访艾拉后解锁', '#c9b8ff');
      } else {
        this.addFloater(p.x, p.y - 38, `${def.name}未解锁`, '#ffd98a');
        this.addToast(`${def.name}：${def.unlockHint}`, COLOR.gold);
      }
      this.audio.play('menu');
      return;
    }
    if (this.pendingSkill || this.jump || this.dash) {
      this.addFloater(p.x, p.y - 36, '动作中', '#c9d2e8');
      return;
    }
    if (p.recoverT > 0) {
      this.addFloater(p.x, p.y - 36, '收招中', '#c9d2e8');
      return;
    }
    const cd = p.skillCd[id] ?? 0;
    if (cd > 0) {
      this.addFloater(p.x, p.y - 36, `${def.name}冷却 ${cd.toFixed(1)}s`, def.color);
      this.audio.play('menu');
      return;
    }
    if (p.mp < def.mp) {
      this.addFloater(p.x, p.y - 36, '魔力不足', '#8fb6ff');
      this.audio.play('menu');
      return;
    }
    // 普攻取消接技能：清掉挥砍/后摇，立即进入技能前摇
    if (p.attackT > 0) {
      p.attackT = 0;
      p.attackElapsed = 0;
      p.attackHitDone = true;
      this.jBuffered = false;
    }
    p.mp -= def.mp;
    const cdDur = this.skillCooldown(id);
    p.skillCd[id] = cdDur;
    if (id === 'fire') p.castCd = cdDur;
    if (id === 'rewrite') p.rewriteCd = cdDur;
    this.faceLock();
    this.pendingSkill = { id, t: def.windup, windup: def.windup, recover: def.recover, target: this.lockTarget };
    if (id === 'fire' || id === 'rewrite') p.castT = 0.34;
    void slot;
  }

  private executeSkill(id: ActiveSkillId, target: Monster | null): void {
    switch (id) {
      case 'fire':
        this.castFireball();
        break;
      case 'rewrite':
        this.executeRewrite();
        break;
      case 'jump_slash':
        this.startJumpSlash(target);
        break;
      case 'starlight':
        this.executeStarlight();
        break;
      case 'gust':
        this.startGust();
        break;
      case 'crescent':
        this.executeCrescent();
        break;
    }
  }

  /** 像素改写（6 MP）：一格像素屏障挡下一次伤害 + 定身附近小怪 + 清除附近敌方弹道 */
  private executeRewrite(): void {
    const p = this.player;
    p.barrierT = this.rewriteBarrierDur();
    const stun = this.rewriteStunDur();
    let stunned = 0;
    for (const m of this.activeMonsters()) {
      if (m.dead) continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (m.kind === 'goblin_king') {
        if (d < 120) {
          m.stunT = Math.max(m.stunT ?? 0, 0.9 + this.skills.rewrite * 0.2);
          m.bossTelegraph = 0;
          m.bossMove = null;
          stunned++;
        }
      } else if (d < 68 + this.skills.rewrite * 6) {
        m.stunT = Math.max(m.stunT ?? 0, stun);
        stunned++;
      }
    }
    let cleared = 0;
    this.projectiles = this.projectiles.filter((pr) => {
      if (pr.owner === 'enemy' && Math.hypot(pr.x - p.x, pr.y - (p.y - 10)) < 90) {
        cleared++;
        return false;
      }
      return true;
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.particles.push({
        x: p.x + Math.cos(a) * 22,
        y: p.y - 10 + Math.sin(a) * 16,
        vx: Math.cos(a) * 30,
        vy: Math.sin(a) * 22 - 8,
        life: 0.5,
        maxLife: 0.5,
        color: i % 2 === 0 ? '#c9b8ff' : '#7fe7ff',
        size: 3,
        gravity: 0,
      });
    }
    this.spawnSlashArc(p.x, p.y - 10, 0, 30, Math.PI * 2, '#c9b8ff', '#7fe7ff', 0.32, 'ring');
    this.addFloater(p.x, p.y - 44, '像素改写！', '#e0d4ff');
    this.addToast(
      `像素改写：屏障就绪${stunned > 0 ? ` · 定身 ${stunned} 个目标` : ''}${cleared > 0 ? ` · 清除 ${cleared} 发弹道` : ''}`,
      '#c9b8ff'
    );
    this.flags.rewriteTried = true;
    this.audio.play('scroll');
    this.audio.play('fireball');
  }

  /** 跳斩：短位移跃起 → 落地范围横斩（击退 + 踉跄 + 重顿帧） */
  private startJumpSlash(target: Monster | null): void {
    const p = this.player;
    const def = this.weaponDef();
    const rank = this.skillRank('jump_slash');
    const aim = this.aimVec();
    const maxDist = 58 + rank * 10;
    let tx = p.x + aim.x * maxDist;
    let ty = p.y + aim.y * maxDist;
    const t = target && !target.dead ? target : this.lockTarget;
    if (t && !t.dead) {
      const d = Math.hypot(t.x - p.x, this.monsterCenterY(t) - (p.y - 10));
      const land = Math.max(0, Math.min(maxDist, d - 20));
      tx = p.x + aim.x * land;
      ty = p.y + aim.y * land;
    }
    this.jump = {
      t: 0.2,
      total: 0.2,
      sx: p.x,
      sy: p.y,
      tx,
      ty,
      dmg: Math.max(1, Math.round(10 + (def?.atkBonus ?? 0) + Math.floor((p.level - 1) / 2) + rank * 3)),
      radius: 36 + rank * 4,
      color: def?.color ?? '#ffd27a',
      accent: def?.accent ?? '#7fe7ff',
    };
    p.invulnT = Math.max(p.invulnT, 0.45);
    p.attackT = 0;
    p.attackElapsed = 0;
    p.attackHitDone = true;
    this.audio.play('jump');
    this.addFloater(p.x, p.y - 42, '跳斩！', this.jump.color);
  }

  private landJumpSlash(): void {
    const p = this.player;
    const j = this.jump;
    if (!j) return;
    this.jump = null;
    const dx = j.tx - p.x;
    const dy = j.ty - p.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
    for (let i = 0; i < steps; i++) this.activeCollision().moveWithCollision(p, dx / steps, dy / steps, 5);
    const cx = p.x;
    const cy = p.y - 10;
    let hits = 0;
    for (const m of this.activeMonsters()) {
      if (m.dead) continue;
      const isBoss = m.kind === 'goblin_king';
      const d = Math.hypot(m.x - cx, this.monsterCenterY(m) - cy);
      if (d < j.radius + (isBoss ? 18 : 6)) {
        this.damageMonster(m, j.dmg, 'skill', { kb: 12 + this.skillRank('jump_slash') * 2, stun: 0.45, heavy: true, color: j.color });
        hits++;
      }
    }
    this.spawnSlashArc(cx, cy, Math.atan2(dy, dx), j.radius + 8, Math.PI * 2, j.color, j.accent, 0.32, 'ring');
    this.burst(cx, cy + 6, j.accent, hits > 0 ? 18 : 10);
    this.addHitstop(hits > 0 ? 0.07 : 0.03, 0.008);
    this.addShake(hits > 0 ? 5 : 2.5, 0.2);
    this.audio.play('land');
    this.player.recoverT = 0.16;
  }

  /** 星辉护体：护盾挡一次伤害 + 星辉震荡击退周围魔物 */
  private executeStarlight(): void {
    const p = this.player;
    const rank = this.skillRank('starlight');
    p.starlightT = 5 + rank * 0.8;
    p.starlightCharges = 1 + (rank >= 2 ? 1 : 0);
    const dmg = 6 + rank * 3 + Math.floor((p.level - 1) / 2);
    const radius = 52 + rank * 5;
    let hits = 0;
    for (const m of this.activeMonsters()) {
      if (m.dead) continue;
      const isBoss = m.kind === 'goblin_king';
      const d = Math.hypot(m.x - p.x, this.monsterCenterY(m) - (p.y - 10));
      if (d < radius + (isBoss ? 16 : 0)) {
        this.damageMonster(m, dmg, 'skill', { kb: 14, stun: 0.35, color: '#9be6ff' });
        hits++;
      }
    }
    this.spawnSlashArc(p.x, p.y - 10, 0, radius, Math.PI * 2, '#9be6ff', '#e8fbff', 0.36, 'ring');
    this.burst(p.x, p.y - 14, '#9be6ff', 16);
    this.addHitstop(0.03, 0);
    this.addShake(3, 0.14);
    this.addFloater(p.x, p.y - 44, '星辉护体！', '#bfeeff');
    this.addToast(`星辉护体：护盾 ${p.starlightCharges} 层 · 震退 ${hits} 个目标`, '#9be6ff');
    this.audio.play('shield');
  }

  /** 疾风步：向目标方向疾冲，穿过的魔物受击 */
  private startGust(): void {
    const p = this.player;
    const rank = this.skillRank('gust');
    const aim = this.aimVec();
    const speed = 520 + rank * 30;
    this.dash = {
      t: 0.15 + rank * 0.01,
      vx: aim.x * speed,
      vy: aim.y * speed,
      dmg: 5 + rank * 2 + Math.floor((p.level - 1) / 2),
      color: '#a6ffd0',
      hit: new Set<Monster>(),
    };
    p.invulnT = Math.max(p.invulnT, 0.36);
    p.attackT = 0;
    p.attackElapsed = 0;
    p.attackHitDone = true;
    this.audio.play('dash');
  }

  /** 月牙斩：大范围扇形斩击（范围剑技） */
  private executeCrescent(): void {
    const p = this.player;
    const def = this.weaponDef();
    const rank = this.skillRank('crescent');
    const aim = this.aimVec();
    const radius = 56 + rank * 6;
    const dmg = Math.max(1, Math.round(11 + (def?.atkBonus ?? 0) + Math.floor((p.level - 1) / 2) + rank * 4));
    const cx = p.x;
    const cy = p.y - 10;
    let hits = 0;
    for (const m of this.activeMonsters()) {
      if (m.dead) continue;
      const dx = m.x - cx;
      const dy = this.monsterCenterY(m) - cy;
      const d = Math.hypot(dx, dy);
      const dot = d > 0 ? (dx * aim.x + dy * aim.y) / d : 1;
      const isBoss = m.kind === 'goblin_king';
      if (d < radius + (isBoss ? 18 : 6) && (dot > -0.35 || d < 22)) {
        this.damageMonster(m, dmg, 'skill', { kb: 16 * (def?.knockback ?? 1), stun: 0.5, heavy: true, color: '#bfe9ff' });
        hits++;
      }
    }
    this.spawnSlashArc(cx, cy, Math.atan2(aim.y, aim.x), radius, 3.6, '#bfe9ff', '#7fe7ff', 0.34, 'arc');
    this.burst(cx + aim.x * 28, cy + aim.y * 24, '#dff6ff', hits > 0 ? 14 : 6);
    this.addHitstop(hits > 0 ? 0.06 : 0.025, 0.006);
    this.addShake(hits > 0 ? 4 : 1.5, 0.18);
    this.audio.play('swing3');
    if (hits > 0) this.audio.play('heavy');
    this.addFloater(p.x, p.y - 44, '月牙斩！', '#dff6ff');
  }

  /** 每帧战斗推进：技能前摇判定/后摇、3 段连击判定与输入缓冲、跳斩/疾冲位移、自动锁定 */
  private updateCombat(dt: number): void {
    const p = this.player;
    this.updateAutoLock(dt);

    if (this.pendingSkill) {
      const ps = this.pendingSkill;
      ps.t -= dt;
      if (ps.t <= 0) {
        this.pendingSkill = null;
        this.executeSkill(ps.id, ps.target);
        p.recoverT = ps.recover;
      }
    }

    if (this.jump) {
      this.jump.t -= dt;
      if (this.jump.t <= 0) this.landJumpSlash();
    }

    if (this.dash) {
      const d = this.dash;
      d.t -= dt;
      this.activeCollision().moveWithCollision(p, d.vx * dt, d.vy * dt, 5);
      for (const m of this.activeMonsters()) {
        if (m.dead || d.hit.has(m)) continue;
        const isBoss = m.kind === 'goblin_king';
        if (Math.hypot(m.x - p.x, this.monsterCenterY(m) - (p.y - 10)) < (isBoss ? 34 : 24)) {
          d.hit.add(m);
          this.damageMonster(m, d.dmg, 'skill', { kb: 5, color: d.color });
          this.burst(p.x, p.y - 12, d.color, 8);
        }
      }
      if (this.rng() < 0.7) {
        this.particles.push({
          x: p.x + (this.rng() - 0.5) * 6,
          y: p.y - 12 + (this.rng() - 0.5) * 8,
          vx: -d.vx * 0.05,
          vy: -d.vy * 0.05,
          life: 0.22,
          maxLife: 0.22,
          color: d.color,
          size: 3,
          gravity: 0,
        });
      }
      if (d.t <= 0) this.dash = null;
    }

    if (p.attackT > 0) {
      p.attackElapsed += dt;
      const def = this.weaponDef();
      const base = COMBO_BASE[p.attackStage] ?? COMBO_BASE[0];
      if (!p.attackHitDone && def) {
        const [fx, fy] = DIR_VEC[p.dir];
        const lunge = base.lunge * 8 * def.speed * dt;
        this.activeCollision().moveWithCollision(p, fx * lunge, fy * lunge, 5);
      }
      if (!p.attackHitDone && p.attackElapsed >= p.attackHitAt) {
        p.attackHitDone = true;
        this.applySwordHit();
      }
      if (this.jBuffered && this.equipment.sword && p.attackHitDone && p.attackElapsed >= p.attackHitAt + COMBO_CANCEL_GRACE) {
        this.jBuffered = false;
        this.startSwing();
      }
    } else if (this.jBuffered && this.equipment.sword && p.attackCd <= 0 && p.recoverT <= 0 && !this.pendingSkill && !this.jump && !this.dash) {
      this.jBuffered = false;
      this.startSwing();
    }
  }

  /** 未登记的新人靠近世界边缘时，卫兵·罗兰会拦住并提醒先去找米拉（不是硬性空气墙） */
  private guardWorldEdge(): void {
    if (this.quest.stage !== ST.WAKE) return;
    const p = this.player;
    const margin = 7.2 * TILE;
    const nearEdge = p.x < margin || p.y < margin || p.x > WORLD - margin || p.y > WORLD - margin || this.regionName() === '世界边缘';
    if (!nearEdge) return;
    p.x = Math.max(margin, Math.min(WORLD - margin, p.x));
    p.y = Math.max(margin, Math.min(WORLD - margin, p.y));
    this.addToast('卫兵·罗兰拦住你：「世界边缘不是新人该去的——先去西北边蓝顶的公会找米拉登记！」', COLOR.gold);
    this.addToast('你退了回来。……这地方连边缘都像没画完。', COLOR.textDim);
  }

  private movePlayer(dt: number): void {
    const p = this.player;
    if (this.pendingSkill || this.jump || this.dash) {
      p.moving = false;
      return;
    }
    let mx = 0;
    let my = 0;
    if (this.down('w') || this.down('arrowup')) my -= 1;
    if (this.down('s') || this.down('arrowdown')) my += 1;
    if (this.down('a') || this.down('arrowleft')) mx -= 1;
    if (this.down('d') || this.down('arrowright')) mx += 1;
    const axis = this.input.axis();
    if (axis.mag > 0) {
      mx = axis.x;
      my = axis.y;
    }
    p.moving = mx !== 0 || my !== 0;
    if (!p.moving) return;
    const len = Math.hypot(mx, my);
    const analog = Math.min(1, len);
    mx /= len;
    my /= len;
    const sprint = this.down('shift') || this.input.isSprinting();
    const boots = this.equipment.boots ? BOOTS_SPEED_BONUS : 0;
    let speed = (sprint ? 116 : 74) * (1 + boots + this.stepBonus()) * analog;
    if (p.attackT > 0) speed *= 0.55;
    const x0 = p.x, y0 = p.y;
    this.activeCollision().moveWithCollision(p, mx * speed * dt, my * speed * dt, 5);
    const distance = Math.hypot(p.x-x0, p.y-y0);
    p.moving = distance > 0.001;
    p.animT += distance / 26;
    p.dir = dirFromVec(mx, my);
  }

  private tickPlayerTimers(dt: number): void {
    const p = this.player;
    p.invulnT = Math.max(0, p.invulnT - dt);
    p.attackCd = Math.max(0, p.attackCd - dt);
    for (const id of Object.keys(p.skillCd) as ActiveSkillId[]) {
      p.skillCd[id] = Math.max(0, (p.skillCd[id] ?? 0) - dt);
    }
    p.rewriteCd = p.skillCd.rewrite;
    p.castCd = p.skillCd.fire;
    p.barrierT = Math.max(0, p.barrierT - dt);
    if (p.attackT > 0) {
      p.attackT = Math.max(0, p.attackT - dt);
      if (p.attackT <= 0) p.attackHitDone = true;
    }
    p.castT = Math.max(0, p.castT - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.flashT = Math.max(0, p.flashT - dt);
    p.recoverT = Math.max(0, p.recoverT - dt);
    if (p.comboT > 0) {
      p.comboT = Math.max(0, p.comboT - dt);
      if (p.comboT <= 0) p.comboNext = 0;
    }
    if (p.starlightT > 0) {
      p.starlightT = Math.max(0, p.starlightT - dt);
      if (p.starlightT <= 0) p.starlightCharges = 0;
    }
    p.mp = Math.min(p.maxMp, p.mp + dt * this.mpRegenRate());
    if (this.bannerT > 0) this.bannerT = Math.max(0, this.bannerT - dt);
    this.hintBarT = Math.max(0, this.hintBarT - dt);
    const anyKey =
      this.pressed('j') || this.pressed('k') || this.pressed('l') || this.pressed('u') || this.pressed('e') || this.pressed('space') || this.pressed('h') ||
      this.pressed('b') || this.pressed('tab') || this.pressed('escape') || this.pressed('p') ||
      this.down('w') || this.down('s') || this.down('a') || this.down('d') ||
      this.down('arrowup') || this.down('arrowdown') || this.down('arrowleft') || this.down('arrowright') || this.down('shift');
    if (anyKey) this.hintBarT = 4;
  }

  private updatePlay(dt: number): void {
    this.updateWorldAmbient(dt);
    // 丢弃探索态里的画布点击，避免之后打开对话/交易时被误当成一次点击
    this.input.takeClick();
    // L6：14 秒 / 游戏小时（约 5.6 分钟一天）；跨过 24:00 进入下一天
    this.hours += dt / 14;
    if (this.hours >= 24) {
      this.hours -= 24;
      this.day++;
      this.onNewDay();
    }
    this.tickPlayerTimers(dt);
    this.updateStrongholdEconomy();
    this.updateTides(dt);
    // 先判定本帧是否开战。结算后逐条展示，合并同一据点相同的实际收益。
    if (!this.tide.active && this.bannerT <= 0 && !this.toasts.length && this.pendingIncome.length) {
      const { name, gained, count } = this.pendingIncome.shift()!;
      const detail = count > 1 ? ` ${count} 次\n每次 ${gained}` : `\n${gained}`;
      this.addToast(`${name} · 据点产出${detail}`, '#b9b2ff');
    }

    // 按键：面板 / 暂停 / 药水
    if (this.pressed('b') || this.pressed('tab')) {
      this.mode = 'panel';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('escape') || this.pressed('p')) {
      this.saveNow();
      this.mode = 'pause';
      this.pauseSel = 0;
      this.pauseConfirm = null;
      this.audio.play('menu');
      return;
    }
    if (this.pressed('h')) this.drinkPotion();

    // 交互
    if (this.pressed('e') || this.pressed('space')) {
      const target = this.findInteractable();
      if (target) {
        this.interact(target);
        if (this.mode !== 'play') return;
      }
    }
    this.updateCombat(dt);
    this.handleCombatInputs();
    this.movePlayer(dt);
    this.guardWorldEdge();
    this.updateExploration(dt);
    // 未置办齐行头就出镇：反复提醒回去补齐（不拦路，但与 J/K 拦截一致）
    if ((this.quest.stage === ST.GEAR || this.quest.stage === ST.REPORT) && this.regionName() !== '晨星镇' && this.regionName() !== '世界边缘') {
      this.addToast('还没置办齐行头——回晨星镇找格伦（短剑）/莉莉（旧冒险装）/露娜（火球）补齐，米拉才给清剿委托。', COLOR.gold);
    }

    this.updateNpcs(dt);
    this.updateMonsters(dt);
    this.updatePickups(dt);
    this.updateProjectiles(dt);

    // 月光草刷新
    for (const it of this.interactables) {
      if (it.kind === 'herb' && !it.herbActive) {
        it.herbTimer = (it.herbTimer ?? 0) - dt;
        if ((it.herbTimer ?? 0) <= 0) {
          it.herbActive = true;
          this.burst(it.x, it.y - 4, '#b8ffd0', 6);
        }
      }
    }

    // 相机
    const p = this.player;
    const targetCamX = this.debugCamPos ? this.debugCamPos.x : Math.max(0, Math.min(WORLD - W, p.x - W / 2));
    const targetCamY = this.debugCamPos ? this.debugCamPos.y : Math.max(0, Math.min(WORLD - H, p.y - H / 2));
    if (this.debugCamPos) {
      this.cam.x = targetCamX;
      this.cam.y = targetCamY;
    } else {
      const k = 1 - Math.exp(-dt * 8);
      this.cam.x += (targetCamX - this.cam.x) * k;
      this.cam.y += (targetCamY - this.cam.y) * k;
    }
  }

  private updateDungeonPlay(dt: number): void {
    if (!this.dungeon) {
      this.inDungeon = false;
      this.mode = 'play';
      return;
    }
    this.updateWorldAmbient(dt);
    this.input.takeClick();
    this.tickPlayerTimers(dt);

    if (this.pressed('b') || this.pressed('tab')) {
      this.mode = 'panel';
      this.audio.play('menu');
      return;
    }
    if (this.pressed('escape') || this.pressed('p')) {
      this.saveNow();
      this.mode = 'pause';
      this.pauseSel = 0;
      this.pauseConfirm = null;
      this.audio.play('menu');
      return;
    }
    if (this.pressed('h')) this.drinkPotion();

    if ((this.pressed('e') || this.pressed('space')) && this.dungeonExitPrompt()) {
      this.exitDungeon(true);
      return;
    }
    this.updateCombat(dt);
    this.handleCombatInputs();
    this.movePlayer(dt);
    this.updateDungeonMonsters(dt);
    this.updatePickups(dt);
    this.updateProjectiles(dt);

    const d = this.dungeon.data;
    const p = this.player;
    const maxX = Math.max(0, d.width - W);
    const maxY = Math.max(0, d.height - H);
    const k = 1 - Math.exp(-dt * 8);
    this.cam.x += (Math.max(0, Math.min(maxX, p.x - W / 2)) - this.cam.x) * k;
    this.cam.y += (Math.max(0, Math.min(maxY, p.y - H / 2)) - this.cam.y) * k;
  }

  private dungeonExitPrompt(): boolean {
    if (!this.dungeon) return false;
    return Math.hypot(this.player.x - this.dungeon.data.exit.x, this.player.y - this.dungeon.data.exit.y) < 26;
  }

  /** 开始 3 段连击的当前段（第 3 段收招更重：长前摇/大范围/击退/踉跄） */
  private startSwing(): void {
    const p = this.player;
    const def = this.weaponDef();
    if (!def) return;
    const stage = Math.max(0, Math.min(2, p.comboNext));
    const base = COMBO_BASE[stage]!;
    p.attackStage = stage;
    p.attackDur = base.dur / def.speed;
    p.attackHitAt = base.hitAt / def.speed;
    p.attackElapsed = 0;
    p.attackT = p.attackDur;
    p.attackHitDone = false;
    p.attackCd = Math.max(0.16, p.attackDur * 0.9);
    p.comboNext = (stage + 1) % 3;
    p.comboT = COMBO_WINDOW + (stage === 2 ? 0.08 : 0);
    p.recoverT = 0;
    this.faceLock();
    this.audio.play(stage === 0 ? 'swing1' : stage === 1 ? 'swing2' : 'swing3');
  }

  private swordDamage(): number {
    const def = this.weaponDef();
    if (!this.equipment.sword || !def) return 0;
    return SWORD_BASE_DMG + def.atkBonus + Math.floor((this.player.level - 1) / 2) + this.skills.slash * 2;
  }

  private fireballDamage(): number {
    return 7 + Math.floor((this.player.level - 1) / 2) + this.skills.fire * 2;
  }

  private drinkPotion(): void {
    const p = this.player;
    if (this.items.potion <= 0) {
      this.addToast('行囊里没有回复药水了', COLOR.textDim);
      return;
    }
    if (p.hp >= p.maxHp) {
      this.addToast('生命已满，不需要喝药', COLOR.textDim);
      return;
    }
    this.items.potion--;
    p.hp = Math.min(p.maxHp, p.hp + 40);
    this.addFloater(p.x, p.y - 34, '+40', COLOR.green);
    this.addToast('饮下回复药水：生命 +40', COLOR.green);
    this.burst(p.x, p.y - 14, '#ff9aa6', 8);
    this.audio.play('potion');
  }

  private gainExp(amount: number): void {
    const p = this.player;
    p.exp += amount;
    while (p.exp >= p.expNext) {
      p.exp -= p.expNext;
      p.level++;
      p.expNext = 30 + p.level * 18;
      p.maxHp += 15;
      p.maxMp += 5;
      this.skillPoints += 1;
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      const extra = p.level === 2 ? ' · 被动「星辉护体」觉醒' : '';
      this.addToast(`觉醒度提升！Lv.${p.level} · 获得 1 技能点（行囊「技能」页加点）${extra}`, COLOR.gold);
      this.burst(p.x, p.y - 14, '#ffec9a', 20);
      this.audio.play('levelup');
    }
  }

  private findInteractable(): Interactable | null {
    const p = this.player;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of this.interactables) {
      if (it.kind === 'herb' && !it.herbActive) continue;
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      if (d <= it.r + 4 && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    return best;
  }

  private updateNpcs(dt: number): void {
    const p = this.player;
    for (const n of this.npcs) {
      n.attackT = 0;
      n.castT = 0;
      n.hurtT = Math.max(0, n.hurtT - dt);
      n.flashT = Math.max(0, n.flashT - dt);
      const near = Math.hypot(p.x - n.x, p.y - n.y) < 48;
      if (!n.wander) {
        n.moving = false;
        n.animT = 0;
        if (near) n.dir = dirFromVec(p.x - n.x, p.y - n.y);
        continue;
      }
      if (near && Math.hypot(p.x - n.x, p.y - n.y) < 26) {
        n.moving = false;
        n.dir = dirFromVec(p.x - n.x, p.y - n.y);
        continue;
      }
      if (n.waitT > 0) {
        n.waitT -= dt;
        n.moving = false;
        continue;
      }
      const tdx = n.targetX - n.x;
      const tdy = n.targetY - n.y;
      const dist = Math.hypot(tdx, tdy);
      if (dist < 3) {
        n.waitT = 1.2 + this.rng() * 2.6;
        this.pickNpcTarget(n);
        continue;
      }
      const vx = (tdx / dist) * n.speed * dt;
      const vy = (tdy / dist) * n.speed * dt;
      const bx = n.x;
      const by = n.y;
      this.world.moveWithCollision(n, vx, vy, 4);
      const moved = Math.hypot(n.x - bx, n.y - by);
      if (moved < 0.01) {
        if (townRoutes[n.id]) {
          n.moving = false;
          n.waitT = .2;
          continue;
        }
        this.pickNpcTarget(n);
        n.waitT = 0.4;
        continue;
      }
      n.moving = true;
      n.animT += moved / 18;
      n.dir = dirFromVec(vx, vy);
    }
  }

  private pickNpcTarget(n: Npc): void {
    const route = townRoutes[n.id];
    if (route) {
      const { leave, returnAt, stops } = route;
      const goOut =
        leave === returnAt
          ? Math.floor(this.hours) % 2 === 0
          : leave < returnAt
            ? this.hours >= leave && this.hours < returnAt
            : this.hours >= leave || this.hours < returnAt;
      const current = n.routeIndex ?? 0;
      const next = Math.max(0, Math.min(stops.length, current + (goOut ? 1 : -1)));
      n.routeIndex = next;
      n.targetX = next ? stops[next - 1][0] * TILE + TILE / 2 : n.homeX;
      n.targetY = next ? stops[next - 1][1] * TILE + TILE / 2 : n.homeY;
      n.waitT = next === current ? 1 : 0.15;
      n.moving = false;
      return;
    }
    for (let i = 0; i < 10; i++) {
      const ang = this.rng() * Math.PI * 2;
      const dist = 10 + this.rng() * n.range;
      const tx = n.homeX + Math.cos(ang) * dist;
      const ty = n.homeY + Math.sin(ang) * dist;
      if (!this.world.circleBlocked(tx, ty, 5)) {
        n.targetX = tx;
        n.targetY = ty;
        return;
      }
    }
    n.targetX = n.homeX;
    n.targetY = n.homeY;
  }

  // ---------- 主世界魔物 ----------
  private monsterSuppressed(m: Monster): boolean {
    if (m.strongholdId) {
      const ss = this.strongholds[m.strongholdId as StrongholdId];
      if (ss?.captured) return true;
    }
    for (const def of STRONGHOLDS) {
      if (!this.strongholds[def.id]!.captured) continue;
      const pos = strongholdAnchorPos(def);
      if (Math.hypot(m.homeX - pos.x, m.homeY - pos.y) < SUPPRESS_RADIUS) return true;
    }
    return false;
  }

  private updateMonsters(dt: number): void {
    const p = this.player;
    for (const m of this.monsters) {
      m.attackT = Math.max(0, m.attackT - dt);
      m.castT = 0;
      m.hurtT = Math.max(0, m.hurtT - dt);
      m.flashT = Math.max(0, m.flashT - dt);
      if (m.role === 'tide') {
        if (!m.dead) this.updateEraser(m, dt);
        continue;
      }
      if (m.dead) {
        if (m.respawnT === Infinity) continue;
        m.respawnT -= dt;
        if (m.respawnT <= 0) {
          if (this.monsterSuppressed(m)) {
            m.respawnT = Infinity;
            continue;
          }
          m.dead = false;
          m.hp = m.maxHp;
          m.x = m.homeX;
          m.y = m.homeY;
          m.moving = false;
          m.flashT = 0.25;
          m.attackCd = 0.6;
          m.stunT = 0;
          this.burst(m.x, m.y - 8, '#b58cff', 8);
          if (this.flags.firstKill && !this.flags.firstRespawnSeen && (m.role === 'normal' || m.role === 'guard')) {
            this.onFirstRespawn(m);
          }
        }
        continue;
      }
      if (m.role !== 'guard' && this.monsterSuppressed(m)) {
        m.dead = true;
        m.hp = 0;
        m.respawnT = Infinity;
        this.burst(m.x, m.y - 8, '#7fe7ff', 6);
        continue;
      }
      if ((m.stunT ?? 0) > 0) {
        m.stunT = Math.max(0, (m.stunT ?? 0) - dt);
        m.moving = false;
        continue;
      }
      m.attackCd = Math.max(0, m.attackCd - dt);
      m.idleT -= dt;
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      const busy = this.mode !== 'play';
      if (!busy && dist < m.aggroR && p.invulnT < 1.5) {
        if (dist > 17) {
          const vx = (dx / dist) * m.speed * dt;
          const vy = (dy / dist) * m.speed * dt;
          const bx = m.x;
          const by = m.y;
          this.world.moveWithCollision(m, vx, vy, 4.5);
          m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
          if (m.moving) {
            m.animT += dt * 1.2;
            m.dir = dirFromVec(vx, vy);
          }
        } else {
          m.moving = false;
          m.dir = dirFromVec(dx, dy);
          if (m.attackCd <= 0) {
            m.attackT = 0.4;
            m.attackCd = 1.15;
            this.damagePlayer(m.dmg, m);
          }
        }
      } else {
        if (m.idleT <= 0) {
          m.idleT = 1.6 + this.rng() * 2.4;
          const ang = this.rng() * Math.PI * 2;
          const r = this.rng() * 26;
          const tx = m.homeX + Math.cos(ang) * r;
          const ty = m.homeY + Math.sin(ang) * r;
          if (!this.world.circleBlocked(tx, ty, 5)) {
            m.targetX = tx;
            m.targetY = ty;
          }
        }
        const tdx = m.targetX - m.x;
        const tdy = m.targetY - m.y;
        const td = Math.hypot(tdx, tdy);
        if (td > 3) {
          const vx = (tdx / td) * m.speed * 0.4 * dt;
          const vy = (tdy / td) * m.speed * 0.4 * dt;
          const bx = m.x;
          const by = m.y;
          this.world.moveWithCollision(m, vx, vy, 4.5);
          m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
          if (m.moving) {
            m.animT += dt;
            m.dir = dirFromVec(vx, vy);
          }
        } else {
          m.moving = false;
        }
      }
    }
  }

  /** 夜潮擦除团：无视玩家，直奔墨锚；贴身时才会擦到玩家 */
  private updateEraser(m: Monster, dt: number): void {
    const p = this.player;
    const id = m.strongholdId as StrongholdId | undefined;
    const st = id ? this.strongholds[id] : null;
    const def = id ? STRONGHOLD_BY_ID[id] : null;
    if (!st || !def || !st.captured) {
      m.dead = true;
      m.respawnT = Infinity;
      return;
    }
    if ((m.stunT ?? 0) > 0) {
      m.stunT = Math.max(0, (m.stunT ?? 0) - dt);
      m.moving = false;
      return;
    }
    m.attackCd = Math.max(0, m.attackCd - dt);
    const anchor = strongholdAnchorPos(def);
    const dx = anchor.x - m.x;
    const dy = anchor.y - m.y;
    const dist = Math.hypot(dx, dy);
    if (Math.hypot(p.x - m.x, p.y - m.y) < 15 && m.attackCd <= 0) {
      m.attackT = 0.35;
      m.attackCd = 1.3;
      this.damagePlayer(m.dmg, m);
    }
    if (dist > 22) {
      const vx = (dx / dist) * m.speed * dt;
      const vy = (dy / dist) * m.speed * dt;
      const bx = m.x;
      const by = m.y;
      this.world.moveWithCollision(m, vx, vy, 4.5);
      m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
      if (m.moving) {
        m.animT += dt * 1.4;
        m.dir = dirFromVec(vx, vy);
      }
    } else {
      m.moving = false;
      m.dir = dirFromVec(dx, dy);
      if (m.attackCd <= 0) {
        m.attackT = 0.4;
        m.attackCd = 1.25;
        this.damageAnchor(m);
      }
    }
  }

  private onFirstRespawn(m: Monster): void {
    this.flags.firstRespawnSeen = true;
    this.setThought('我怎么没被刷回去？', 3.6);
    this.addToast('镇民见怪不怪：「魔物嘛，过一会儿就刷新了。」', COLOR.text);
    this.burst(m.x, m.y - 8, '#b58cff', 12);
    this.saveNow();
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (const pk of this.pickups) {
      pk.life -= dt;
      pk.bob += dt * 4;
      if (Math.hypot(pk.x - p.x, pk.y - p.y) < 18) {
        pk.life = 0;
        this.collectPickup(pk);
      }
    }
    this.pickups = this.pickups.filter((pk) => pk.life > 0);
  }

  // 免费奖励逐项按剩余空间入包，反馈实际数量。付费操作由 quoteAction 整笔校验。
  private grantReward(reward: Partial<Inventory>): string {
    const summary: string[] = [];
    for (const key of Object.keys(reward) as (keyof Inventory)[]) {
      const amount = reward[key]!;
      if (!Number.isSafeInteger(amount) || amount <= 0) continue;
      const received = Math.min(amount, ITEM_LIMITS[key] - this.items[key]);
      this.items[key] += received;
      const overflow = received < amount ? `（已满，${amount - received} 未收下）` : '';
      summary.push(`${ITEM_NAME[key]} +${received}${overflow}`);
    }
    return summary.join(' · ');
  }

  private collectPickup(pk: Pickup): void {
    const herbs = this.items.herb;
    const gained = this.grantReward({ [pk.kind]: pk.amount });
    if (pk.kind === 'coin' || pk.kind === 'ink') {
      this.addFloater(pk.x, pk.y - 4, gained, pk.kind === 'coin' ? COLOR.gold : '#b9b2ff');
    } else {
      if (pk.kind === 'herb') this.quest.herbsPicked += this.items.herb - herbs;
      this.addToast(gained, pk.kind === 'gel' ? '#9af0a0' : pk.kind === 'ear' ? '#a6d474' : COLOR.green);
    }
    this.audio.play(pk.kind === 'coin' ? 'coin' : 'pickup');
  }

  private updateProjectiles(dt: number): void {
    const remain: Projectile[] = [];
    const monsters = this.activeMonsters();
    const solid = this.activeCollision().isSolidAt;
    const p = this.player;
    for (const pr of this.projectiles) {
      pr.life -= dt;
      // 玩家火球轻微追踪自动锁定目标（避免朝向差一点打空）
      if (pr.owner === 'player' && pr.target && !pr.target.dead) {
        const ty = this.monsterCenterY(pr.target);
        const dx = pr.target.x - pr.x;
        const dy = ty - pr.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = Math.hypot(pr.vx, pr.vy) || 1;
        const blend = Math.min(1, dt * 7);
        pr.vx += ((dx / d) * sp - pr.vx) * blend;
        pr.vy += ((dy / d) * sp - pr.vy) * blend;
        const nsp = Math.hypot(pr.vx, pr.vy) || 1;
        pr.vx = (pr.vx / nsp) * sp;
        pr.vy = (pr.vy / nsp) * sp;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.trail -= dt;
      if (pr.trail <= 0) {
        pr.trail = 0.03;
        this.particles.push({
          x: pr.x + (this.rng() - 0.5) * 4,
          y: pr.y + (this.rng() - 0.5) * 4,
          vx: -pr.vx * 0.06,
          vy: -pr.vy * 0.06 - 4,
          life: 0.28,
          maxLife: 0.28,
          color: pr.owner === 'enemy' ? (this.rng() < 0.5 ? '#ff5fd2' : '#b58cff') : this.rng() < 0.5 ? '#ffb066' : '#7fe7ff',
          size: 2,
          gravity: 0,
        });
      }
      let hit = solid(pr.x, pr.y);
      if (!hit && pr.owner === 'enemy') {
        if (Math.hypot(pr.x - p.x, pr.y - (p.y - 10)) < 13) {
          hit = true;
          if (p.barrierT > 0) {
            p.barrierT = 0;
            p.invulnT = Math.max(p.invulnT, 0.7);
            this.addFloater(p.x, p.y - 38, '屏障抵消！', '#c9b8ff');
            this.burst(pr.x, pr.y, '#c9b8ff', 10);
            this.audio.play('explode');
          } else {
            this.damagePlayer(pr.dmg ?? 8, null);
            this.burst(pr.x, pr.y, '#ff8b92', 8);
          }
        }
      } else if (!hit) {
        for (const m of monsters) {
          if (m.dead) continue;
          const isBoss = m.kind === 'goblin_king';
          const my = m.y - (isBoss ? 20 : 8);
          const r = isBoss ? 24 : 14;
          if (Math.hypot(m.x - pr.x, my - pr.y) < r) {
            this.damageMonster(m, this.fireballDamage(), 'fire', { crit: pr.crit === true, kb: 3 });
            hit = true;
            break;
          }
        }
      }
      if (hit || pr.life <= 0) {
        this.burst(pr.x, pr.y, pr.owner === 'enemy' ? '#c9b8ff' : '#ffb066', 10);
        this.audio.play('explode');
        continue;
      }
      remain.push(pr);
    }
    this.projectiles = remain;
  }

  /** 3 段普攻命中判定：围绕自动锁定目标/朝向扇形，第 3 段重击带击退与踉跄 */
  private applySwordHit(): void {
    const p = this.player;
    const def = this.weaponDef();
    if (!def) return;
    const stageIdx = Math.max(0, Math.min(2, p.attackStage));
    const base = COMBO_BASE[stageIdx]!;
    const aim = this.aimVec();
    const fx = aim.x;
    const fy = aim.y;
    this.spawnSlashArc(p.x + fx * 8, p.y - 10 + fy * 6, Math.atan2(fy,fx),
      (stageIdx === 2 ? 36 : 30) * base.reach * def.reach, base.sweep, def.color, def.accent, stageIdx === 2 ? .3 : .2, 'arc', stageIdx===1);
    const baseDmg = this.swordDamage();
    const critChance = def.crit + (stageIdx === 2 ? 0.08 : 0);
    const isCrit = this.rng() < critChance;
    let dmg = Math.max(1, Math.round(baseDmg * base.dmg * def.comboScale[stageIdx]!));
    if (isCrit) dmg = Math.round(dmg * 1.5);
    const range = (stageIdx === 2 ? 44 : 36) * base.reach * def.reach;
    let hits = 0;
    for (const m of this.activeMonsters()) {
      if (m.dead) continue;
      const dx = m.x - p.x;
      const dy = this.monsterCenterY(m) - (p.y - 10);
      const dist = Math.hypot(dx, dy);
      const dot = dist > 0 ? (dx * fx + dy * fy) / dist : 1;
      const isBoss = m.kind === 'goblin_king';
      const reach = range + (isBoss ? 14 : 0);
      if (dist < reach && (dot > base.dot || dist < (isBoss ? 26 : 18))) {
        this.damageMonster(m, dmg, 'sword', {
          crit: isCrit,
          kb: base.kb * def.knockback,
          stun: stageIdx === 2 ? 0.45 : 0,
          heavy: base.heavy,
          color: def.accent,
        });
        hits++;
      }
    }
    const cx = p.x + fx * (range * 0.55);
    const cy = p.y - 10 + fy * (range * 0.5);
    if (hits > 0) {
      this.comboHits++;
      this.addHitstop(base.heavy ? 0.075 : 0.036, def.stagger);
      this.addShake(base.heavy ? 4.5 : 1.6, base.heavy ? 0.18 : 0.09);
      this.burst(cx, cy, isCrit ? '#fff3b0' : def.accent, base.heavy ? 12 : 7);
      if (stageIdx === 2) this.burst(cx, cy, '#ffffff', 6);
    } else {
      for (let i = 0; i < 3; i++) {
        this.particles.push({
          x: cx + (this.rng() - 0.5) * 10,
          y: cy + (this.rng() - 0.5) * 10,
          vx: fx * 26 + (this.rng() - 0.5) * 24,
          vy: fy * 26 + (this.rng() - 0.5) * 24,
          life: 0.18,
          maxLife: 0.18,
          color: def.color,
          size: 2,
          gravity: 0,
        });
      }
    }
  }

  /** 火球：朝自动锁定目标（无目标按朝向）发射，并带轻微追踪 */
  private castFireball(): void {
    const p = this.player;
    const aim = this.aimVec();
    const fx = aim.x;
    const fy = aim.y;
    const speed = 205;
    const crit = this.rng() < 0.12;
    this.projectiles.push({
      x: p.x + fx * 16,
      y: p.y - 12 + fy * 12,
      vx: fx * speed,
      vy: fy * speed,
      life: 1.15,
      trail: 0,
      owner: 'player',
      kind: 'fireball',
      dmg: this.fireballDamage(),
      target: this.lockTarget && !this.lockTarget.dead ? this.lockTarget : undefined,
      crit,
    });
    this.burst(p.x + fx * 14, p.y - 12 + fy * 12, '#7fe7ff', 6);
    this.audio.play('fireball');
  }

  private damageMonster(
    m: Monster,
    dmg: number,
    source: 'sword' | 'fire' | 'skill',
    opts: { crit?: boolean; kb?: number; stun?: number; heavy?: boolean; color?: string } = {}
  ): void {
    if (m.dead) return;
    const crit = opts.crit === true;
    m.hp -= dmg;
    m.hurtT = 0.24;
    m.flashT = crit ? 0.2 : 0.16;
    m.lastCrit = crit;
    this.audio.play(crit ? 'crit' : opts.heavy ? 'heavy' : 'hit');
    const color = crit ? '#ffe45c' : source === 'fire' ? '#ffb066' : source === 'skill' ? opts.color ?? '#dffcff' : '#ffffff';
    this.addFloater(
      m.x + (this.rng() - 0.5) * 8,
      m.y - (m.kind === 'goblin_king' ? 66 : 34),
      crit ? `-${dmg}!` : `-${dmg}`,
      color,
      { crit, scale: crit ? 1.3 : opts.heavy ? 1.15 : 1 }
    );
    this.spawnSlashArc(m.x,m.y-(m.kind==='goblin_king'?30:11),0,crit?25:opts.heavy?21:14,0,
      source==='fire'?'#ff932e':crit?'#ffdb44':'#68dfff',color,.22,'hit');
    const hitColor = m.kind === 'slime' ? '#9af0a0' : m.kind === 'eraser' ? '#d9dcf0' : '#c0e08a';
    this.burst(m.x, m.y - 10, hitColor, crit ? 10 : opts.heavy ? 9 : 5);
    if (crit) this.burst(m.x, m.y - 14, '#fff3b0', 6);
    if (m.kind !== 'goblin_king') {
      const p = this.player;
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const kb = m.role === 'tide' ? Math.min(6, opts.kb ?? 4) : opts.kb ?? 7;
      this.activeCollision().moveWithCollision(m, (dx / d) * kb, (dy / d) * kb, 4.5);
      if (opts.stun && opts.stun > 0) m.stunT = Math.max(m.stunT ?? 0, opts.stun);
    }
    if (m.hp <= 0) {
      if (m.role === 'boss') this.onBossDefeated(m);
      else this.killMonster(m);
    }
  }

  private addInk(amount: number, x: number, y: number): void {
    const gained = this.grantReward({ ink: amount });
    if (gained) this.addFloater(x, y - 28, gained, '#b9b2ff');
  }

  private killMonster(m: Monster): void {
    m.dead = true;
    m.hp = 0;
    this.burst(m.x, m.y - 10, m.kind === 'slime' ? '#7fe7a0' : m.kind === 'eraser' ? '#d9dcf0' : '#b8d47a', 14);
    const inDungeon = this.inDungeon;
    const role = m.role ?? 'normal';

    if (role === 'tide') {
      m.respawnT = Infinity;
      this.tide.waveLeft = this.activeTideErasers();
      this.gainExp(m.exp);
      this.addInk(m.inkDrop ?? 1, m.x, m.y);
      if (this.tide.active && this.activeTideErasers() === 0) this.resolveTide(true);
      return;
    }

    const shore = strongholdAnchorPos(STRONGHOLD_BY_ID.pond);
    const recovered = !inDungeon && this.side === 'hunt' && m.kind === 'slime' && Math.hypot(m.x - shore.x, m.y - shore.y) < 26 * TILE;
    if (recovered) {
      this.side = advanceQuest(this.side, 'slime', this.quest.stage);
      this.addToast('拾回名钉上的最后一横 · 回镇东北熔炉选灯或碑', COLOR.gold);
    }
    this.quest.totalKills++;
    this.addFloater(m.x, m.y - 44, `+${m.exp} EXP`, '#ffe89a');
    this.gainExp(m.exp);
    this.addInk(m.inkDrop ?? (m.kind === 'slime' ? 1 : 2), m.x, m.y);

    // 掉落（v1.5）：以素材为主，少数怪才直接掉金币；素材可在行商处卖出换金币
    const drops = rollMonsterDrops({ kind: m.kind, role, elite: m.elite === true }, this.rng);
    const dropOffsets: [number, number][] = [[7, 0], [-7, 4], [0, -6], [0, 6]];
    drops.forEach((d, i) => {
      const [dx, dy] = dropOffsets[i % dropOffsets.length]!;
      this.pickups.push({ x: m.x + dx, y: m.y + dy, kind: d.kind, amount: d.amount, life: 40, bob: this.rng() * 6 });
    });
    if (inDungeon && this.rng() < 0.34) {
      const gained = this.grantReward({ potion: 1 });
      this.addToast(gained, '#9af0a0');
    }

    // 重生规则：地牢不回、已占据点内不回、守卫 12s、普通 17s（一格一格拼合）
    if (inDungeon) {
      m.respawnT = Infinity;
    } else if (m.strongholdId && this.strongholds[m.strongholdId as StrongholdId]?.captured) {
      m.respawnT = Infinity;
    } else if (role === 'guard') {
      m.respawnT = 12;
    } else {
      m.respawnT = 17;
    }

    if (!inDungeon && !this.flags.firstKill && (role === 'normal' || role === 'guard')) {
      this.flags.firstKill = true;
      this.addToast('魔物倒下后会在 17 秒后，于原地一格一格重新拼合……', COLOR.text);
    }
    if (!inDungeon && role === 'guard' && m.strongholdId) {
      const id = m.strongholdId as StrongholdId;
      const left = this.monsters.filter((mm) => !mm.dead && mm.role === 'guard' && mm.strongholdId === id).length;
      if (left === 0) this.addToast(`「${STRONGHOLD_BY_ID[id].name}」的守卫已清除——去墨锚处落墨定稿`, COLOR.cyan);
    }

    // 主线：清剿 3 只（仅主世界普通/守卫魔物计入）——委托由米拉在阶段 3 正式派发
    if (!inDungeon && this.quest.stage === ST.CLEAR && (role === 'normal' || role === 'guard')) {
      this.quest.kills++;
      if (this.quest.kills >= 3) {
        this.quest.stage = ST.DUNGEON_DOOR;
        const gained = this.grantReward({ coin: 20, ink: 10 });
        this.addToast(`清剿委托尾款结清 · ${gained}`, COLOR.gold);
        this.addToast('任务更新：去东边森林深处调查腐朽地牢入口', COLOR.cyan);
        this.audio.play('quest');
        this.saveNow();
      } else {
        this.addToast(`清剿魔物 ${this.quest.kills}/3`, COLOR.text);
      }
    }
    if (recovered) this.saveNow();
  }

  private damagePlayer(dmg: number, from: Monster | null): void {
    const p = this.player;
    if (p.invulnT > 0 || this.mode !== 'play') return;
    // 像素改写：一格像素屏障挡下这一次伤害
    if (p.barrierT > 0) {
      p.barrierT = 0;
      p.invulnT = Math.max(p.invulnT, 0.7);
      this.addFloater(p.x, p.y - 38, '屏障抵消！', '#c9b8ff');
      this.burst(p.x, p.y - 12, '#c9b8ff', 12);
      this.audio.play('explode');
      return;
    }
    // v1.6 星辉护体（主动技能）：护盾层数挡下一次伤害
    if (p.starlightT > 0 && p.starlightCharges > 0) {
      p.starlightCharges--;
      if (p.starlightCharges <= 0) p.starlightT = 0;
      p.invulnT = Math.max(p.invulnT, 0.8);
      this.addFloater(p.x, p.y - 38, '星辉护盾抵消！', '#9be6ff');
      this.burst(p.x, p.y - 12, '#9be6ff', 14);
      this.audio.play('shield');
      return;
    }
    p.hp = Math.max(0, p.hp - dmg);
    // Lv.2 被动「星辉余韵」+0.3s；每点再 +0.25s
    p.invulnT = (p.level >= 2 ? 1.25 : 0.95) + this.skills.ward * 0.25;
    p.hurtT = 0.26;
    p.flashT = 0.16;
    this.audio.play('hurt');
    this.addFloater(p.x, p.y - 36, `-${dmg}`, COLOR.red);
    this.burst(p.x, p.y - 12, '#ff8b92', 6);
    if (from) {
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      const d = Math.hypot(dx, dy) || 1;
      this.activeCollision().moveWithCollision(p, (dx / d) * 9, (dy / d) * 9, 5);
    }
    if (p.hp <= 0) {
      this.mode = 'dead';
      this.deathT = 0;
      this.deathInDungeon = this.inDungeon;
      this.dialogue = null;
      this.projectiles = [];
      this.audio.play('death');
      this.addToast('你被击倒了……', COLOR.red);
    }
  }

  // ---------- 交互与对话内容 ----------
  private interact(target: Interactable): void {
    if (target.kind === 'npc') {
      const npc = this.npcs[target.npcIndex ?? -1];
      if (npc) this.openNpcDialogue(npc);
      return;
    }
    if (target.kind === 'herb') {
      if (this.items.herb >= ITEM_LIMITS.herb) {
        this.addToast('月光草已满，腾出空间后再采集', COLOR.gold);
        return;
      }
      target.herbActive = false;
      target.herbTimer = 24;
      const gained = this.grantReward({ herb: 1 });
      this.quest.herbsPicked++;
      this.addToast(gained, COLOR.green);
      this.addFloater(target.x, target.y - 14, '+月光草', '#b8ffd0');
      this.burst(target.x, target.y - 6, '#c8ffe0', 8);
      this.audio.play('pickup');
      return;
    }
    if (target.kind === 'anchor') {
      this.handleAnchorInteract(target);
      return;
    }
    this.handleObject(target);
  }

  private handleAnchorInteract(target: Interactable): void {
    const id = target.strongholdId as StrongholdId;
    const def = STRONGHOLD_BY_ID[id];
    if (this.quest.stage < RECAPTURE_STAGE) {
      const text =
        this.quest.stage < ST.AILA
          ? '一枚沉睡的墨锚，石座上的纹路像没干透的墨。……先去西北遗迹找觉醒者·艾拉，问问它怎么用。'
          : '墨锚在你靠近时亮了一下。先把艾拉的话听完——落墨定稿得先知道怎么用。';
      this.say(`墨锚·${def.name}`, 12, [text]);
      return;
    }
    const guardsLeft = this.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === id).length;
    const st = this.strongholds[id]!;
    if (!st.captured && guardsLeft > 0) {
      this.say(`墨锚·${def.name}`, 12, [`墨锚旁还有 ${guardsLeft} 名守卫在游荡。`, '清掉守卫后，再回到墨锚处按 E 落墨定稿。']);
      return;
    }
    this.openAnchor(id);
  }

  private say(speaker: string, portrait: number, texts: string[], onDone?: () => void): void {
    this.openDialogue(
      texts.map((text) => ({ speaker, portrait, text })),
      onDone
    );
  }

  /** 主角当前头像索引：按当前时装（outfits 表）统一映射（现代装 16 / 冒险装 0） */
  private heroPortrait(): number {
    return OUTFIT_BY_ID[this.currentOutfit()].portrait;
  }

  private gearStatusLine(): string {
    const parts = [
      this.equipment.sword ? '短剑 ✓' : '短剑（格伦 12 金币）',
      this.hasAdventurerOutfit() ? '旧冒险装 ✓' : '旧冒险装（莉莉 8 金币）',
      this.flags.fireLearned ? '火球 ✓' : '火球（露娜 · 免费）',
    ];
    return `置办进度：${parts.join(' · ')} · 金币 ${this.items.coin}`;
  }

  /** 格伦：花 12 金币买学徒短剑（真实扣款；买后 J 解锁） */
  private buySwordFromGeln(): void {
    if (this.equipment.sword) return;
    if (this.items.coin < SWORD_PRICE) {
      this.addToast(`金币不足：学徒短剑要 ${SWORD_PRICE} 金币（现有 ${this.items.coin}）。`, COLOR.gold);
      this.audio.play('menu');
      return;
    }
    this.items.coin -= SWORD_PRICE;
    this.equipment.sword = true;
    if (!this.ownedWeapons.includes(DEFAULT_WEAPON_ID)) this.ownedWeapons.push(DEFAULT_WEAPON_ID);
    this.equipment.weapon = DEFAULT_WEAPON_ID;
    this.flags.swordBought = true;
    const p = this.player;
    this.burst(p.x, p.y - 14, '#ffe89a', 14);
    this.addToast(`购入 学徒短剑（-${SWORD_PRICE} 金币）· 按 J 三段连击已解锁`, COLOR.cyan);
    this.addToast('技能槽 3（U）「跳斩」已解锁 · 更多武器可在行囊装备页点武器行购买/切换', '#ffd27a');
    this.addToast(`当前：挥斩伤害 ${this.swordDamage()} · 金币 ${this.items.coin}`, COLOR.text);
    this.audio.play('trade');
    this.reconcileProgress();
    this.saveNow();
  }

  /** 莉莉：花 8 金币买旧冒险装（真实扣款；买后自动换上并切换行走表/头像/立绘） */
  private buyOutfitFromLily(): void {
    if (this.hasAdventurerOutfit()) return;
    if (this.items.coin < OUTFIT_PRICE) {
      this.addToast(`金币不足：旧冒险装要 ${OUTFIT_PRICE} 金币（现有 ${this.items.coin}）。`, COLOR.gold);
      this.audio.play('menu');
      return;
    }
    this.items.coin -= OUTFIT_PRICE;
    this.equipment.cloak = true;
    this.flags.outfitBought = true;
    this.equipment.outfit = 'adventurer';
    const p = this.player;
    p.maxHp = this.maxHpAt(p.level);
    p.hp = Math.min(p.maxHp, p.hp + CLOAK_HP_BONUS);
    this.burst(p.x, p.y - 14, '#7fe7ff', 16);
    this.burst(p.x, p.y - 14, '#b9b2ff', 10);
    this.addToast(`换上了冒险者行头（-${OUTFIT_PRICE} 金币）· 生命上限 +${CLOAK_HP_BONUS}`, COLOR.cyan);
    this.addToast('现代冲锋衣已收进行囊 · 可在行囊装备页切换时装（小人/头像/立绘同步）', COLOR.text);
    this.audio.play('trade');
    this.audio.play('quest');
    this.reconcileProgress();
    this.saveNow();
  }

  private openNpcDialogue(n: Npc): void {
    const ep = this.flags.epilogue;
    const hero = this.heroPortrait();
    switch (n.id) {
      case 'mira': {
        if (this.quest.stage === ST.WAKE) {
          this.say(
            n.name,
            n.portrait,
            [
              '欢迎来到晨星冒险者公会。……嗯？你身上这层微光，像一滴漏进画里的墨。',
              '我是米拉。登记就不收你钱了——可镇上不白给饭吃，想活下去得自己接委托。',
              '这一单是清剿镇外魔物三只。我先给你预支 20 金币委托金；完不成，这笔账会挂在你名下。',
              '还有，没剑没防身衣服别出镇。格伦的铁匠铺有把旧短剑，12 金币；莉莉的杂货摊有套旧冒险装，8 金币。',
              '正好 20 金币，花完剩 0。别嫌少——米拉大姐见惯了两手空空的新人。剑、衣服、再学个火球，齐了再来找我。',
            ],
            () => {
              this.quest.stage = ST.GEAR;
              const gained = this.grantReward({ coin: 20 });
              this.addToast(`预支第一单委托金 · ${gained}（学徒短剑 12 · 旧冒险装 8）`, COLOR.gold);
              this.addToast('任务更新：置办行头（短剑 / 旧冒险装 / 火球术）', COLOR.cyan);
              this.burst(n.x, n.y - 28, '#ffec9a', 12);
              this.audio.play('quest');
              this.saveNow();
            }
          );
        } else if (this.quest.stage === ST.GEAR) {
          const owed = this.economy().reserve;
          if (this.items.coin < owed) {
            // 防死锁：新人把预支金花在别处（如买药水）时，米拉再垫一次缺口，绝不卡死在「无剑无衣无钱」
            const gap = owed - this.items.coin;
            this.say(
              n.name,
              n.portrait,
              [
                '……你脸上写着「钱花到别处了」。行吧，米拉大姐再替你垫一次，别声张。',
                this.gearStatusLine(),
                '格伦在铁匠铺（短剑 12 金币），莉莉在集市（旧冒险装 8 金币），露娜在星辉魔法塔前（火球免费，但要她看看星辉认不认你）。',
              ],
              () => {
                this.items.coin = Math.max(this.items.coin, owed);
                this.addToast(`米拉垫付缺口：+${gap} 金币（够买齐缺的剑和衣服了）`, COLOR.gold);
                this.audio.play('coin');
                this.saveNow();
              }
            );
            return;
          }
          this.say(n.name, n.portrait, [
            '别急着往镇外跑。先把手里家伙和身上行头置办齐：',
            this.gearStatusLine(),
            '格伦在铁匠铺（短剑 12 金币），莉莉在集市（旧冒险装 8 金币），露娜在星辉魔法塔前（火球免费，但要她看看星辉认不认你）。',
          ]);
        } else if (this.quest.stage === ST.REPORT) {
          this.say(
            n.name,
            n.portrait,
            [
              '哟，行头齐了。剑、衣服、火球——看着总算像个能出门冒险的人了。',
              '清剿委托：镇外魔物三只。镇北月影池塘边有史莱姆，西北遗迹外有哥布林。',
              '这瓶回复药是试用品，按 H 喝，回 40 生命。记住，魔物倒下 17 秒会刷新，别贪刀。',
            ],
            () => {
              const sample = this.grantReward({ potion: 1 });
              this.addToast('支线 · 回铁匠铺找格伦，听听渡口的旧事', COLOR.gold);
              this.quest.stage = ST.CLEAR;
              this.quest.kills = 0;
              this.addToast(`接到委托：清剿镇外魔物 0/3 · 试用品 ${sample}`, COLOR.cyan);
              this.addToast('按 H 喝药（+40 HP）· 魔物 17 秒后刷新，别贪刀', COLOR.textDim);
              this.burst(n.x, n.y - 28, '#7fe7ff', 12);
              this.audio.play('quest');
              this.saveNow();
            }
          );
        } else if (this.quest.stage === ST.CLEAR) {
          this.say(n.name, n.portrait, [
            `清剿委托还在：魔物 ${this.quest.kills}/3。J 挥剑，K 火球；别硬扛。`,
            '药水用完了就回西花园喷泉掬一捧水，或者去醉月鹿喝碗浓汤——都能回满。',
          ]);
        } else if (this.quest.stage === ST.DUNGEON_DOOR) {
          this.say(n.name, n.portrait, [
            '干得漂亮！清剿委托尾款已经结清：+20 金币 +10 墨，墨放进了你的行囊。',
            '东边森林尽头有个腐朽地牢入口，去调查一下吧——那里最近总传出奇怪的方块杂音。',
          ]);
        } else if (this.quest.stage === ST.AILA) {
          this.say(n.name, n.portrait, [
            '艾拉在西北遗迹等你。她说世界是一页画，而我们是画里的像素……最近镇上确实多了些「墨」。',
            '去听听她怎么说吧。',
          ]);
        } else if (this.quest.stage === ST.ANCHORS) {
          this.say(n.name, n.portrait, [
            '艾拉说的墨锚，镇子周边一共有四枚：森林营地、月影池塘南岸、西北遗迹、腐朽地牢门前。',
            '清掉墨锚旁的守卫，再在墨锚处按 E 落墨定稿（每次消耗 8 墨）。先占下两处据点！',
            '墨不够就去清怪——魔物身上会凝出墨；已占据点也会定时产出。',
          ]);
        } else if (this.quest.stage === ST.WATCH) {
          this.say(n.name, n.portrait, [
            '入夜后 21、23、01、03 时，擦除潮会扑向已经落墨的据点。',
            '守在墨锚旁把擦除团清干净，稳定度就能恢复；没人守就会掉 1 点，掉光就失守。',
            '至少占下两处据点、守住一夜夜潮，地牢深处的封印才会松开。',
          ]);
        } else if (this.quest.stage === ST.DUNGEON) {
          this.say(n.name, n.portrait, [
            '地牢深处的封印松动了。去东边森林深处的腐朽地牢入口，推开石门。',
            '哥布林王吞了残稿和橡皮团，成了那层地牢的墨王。它倒下，残线松脱，四枚墨锚都会跟着共鸣。多带几瓶药水。',
          ]);
        } else if (this.quest.stage === ST.FINALE) {
          this.say(n.name, n.portrait, [
            '地牢里的震动传遍了全镇。昨晚大家好像都没被「重置」……去西/北世界边缘的裂隙，把最后一笔落下吧。',
          ]);
        } else {
          const lines = [
            '第一页收笔了，画布还在长——镇子不再重置，可你在镇上走动时它仍在慢慢铺开。',
            '未钉住的边角夜里还会起毛，擦除团照样会来。想守就守，想歇就歇。',
          ];
          if (ep) lines.push('……你把这页继续养着了。镇上的钟，今天第一次走到了新的刻度。');
          this.say(n.name, n.portrait, lines);
        }
        return;
      }
      case 'roland': {
        const lines: string[] = [];
        if (this.quest.stage === ST.WAKE) {
          lines.push('站住。……哦，是新来的。想在这座晨星镇落脚，先去西北边蓝顶的冒险者公会找米拉登记。');
          lines.push('世界边缘不是你现在该去的——那地方连路都像没画完，掉进去可没人捞你。');
        } else if (this.quest.stage === ST.GEAR) {
          lines.push('置办行头？铁匠铺找格伦（短剑 12 金币），集市找杂货商莉莉（旧冒险装 8 金币），魔法去星辉塔前找露娜。');
          lines.push('钱是米拉给你预支的吧？省着点花，别全买了酒。');
        } else {
          lines.push('夜里魔法灯会亮起来，萤火从森林飘进来。可别在没准备好时走太远，世界边缘是还没加载的空白。');
        }
        lines.push('按 Shift 可以疾行；受伤后按 H 喝回复药水。镇上的喷泉也能让你恢复精神。');
        if (this.quest.stage >= ST.ANCHORS) lines.push('墨锚的守卫我见过，块头不大但成群。清完再落墨，别硬闯夜潮。');
        if (ep) lines.push('昨晚我巡夜走了一条从没走过的路，居然没被什么拉回原地。……奇怪，但不坏。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'balo':
        this.openShop('balo');
        return;
      case 'geln': {
        if (this.quest.stage < ST.GEAR) {
          this.say(n.name, n.portrait, [
            '生面孔？先去西北边蓝顶的公会找米拉登记——没登记，我的铁不卖。',
            '……还有，你身上那件衣服太扎眼了。晨星镇可没这种料子。',
          ]);
          return;
        }
        if (!this.equipment.sword) {
          if (this.items.coin < SWORD_PRICE) {
            this.say(n.name, n.portrait, [
              `柜角那把学徒短剑，${SWORD_PRICE} 金币，少一个子儿都不行。`,
              `你手里只有 ${this.items.coin} 金币——去公会找米拉问问，登记完她会预支新人第一单的委托金。`,
            ]);
            return;
          }
          this.say(
            n.name,
            n.portrait,
            [
              '哟，新来的。就穿这身冲锋衣想在晨星镇外走动？先别说魔物，荆棘都能给你划开。',
              `柜角那把学徒短剑，剑刃有道裂，但顺手。${SWORD_PRICE} 金币，拿去。`,
              '按 J 挥剑——别对着空气使劲，剑光只打你面朝的方向。手臂别僵，劲儿从腰上送出去。',
            ],
            () => this.buySwordFromGeln()
          );
          return;
        }
        if (this.quest.stage >= ST.CLEAR && this.side === 'idle') {
          this.say(n.name, n.portrait, [
            '你能帮我认一个字吗？我妹妹小芦在月影湖撑船。夜潮擦掉了船，今早她在账簿上的名字也少了一横。',
            '每晚我还会多盛一碗汤。我怕明天起来，连这碗汤留给谁都想不起来。',
            '镇北月影池塘南岸，墨锚北边两步。去水里找找她的名钉，再打倒岸边的史莱姆，把它吞下的笔画带回来。',
            '我把熔炉借给你。那根钉子只够打一盏灯，或刻一块碑。锤子落下去，就改不了了。',
          ], () => {
            this.side = advanceQuest(this.side, 'accept', this.quest.stage);
            this.saveNow();
            this.openForge();
          });
          return;
        }
        const line = this.side === 'lit'
          ? '昨夜有三个人跟着灯火回了镇。桌上多出来的那碗汤……就分给他们吧。我已经想不起她的名字了。'
          : this.side === 'engraved'
          ? '小芦。今天一睁眼，我还记得。夜里渡口黑，得赔上我这盏炉灯，送最后一个人回家。'
          : this.sideGoal() || '先回公会接清剿。带着素材来，炉子随你用。';
        this.say(n.name, n.portrait, [line, '凝胶能黏合剑胚。哥布林耳淬重刃，月光草淬双刃。瞧瞧炉子吧。'], () => this.openForge());
        return;
      }
      case 'lily': {
        if (this.quest.stage < ST.GEAR) {
          this.say(n.name, n.portrait, [
            '新鲜面孔呀。……你这身冲锋衣，料子我都没见过。先去公会找米拉登记，回来再说买卖。',
          ]);
          return;
        }
        if (!this.hasAdventurerOutfit()) {
          if (this.items.coin < OUTFIT_PRICE) {
            this.say(n.name, n.portrait, [
              `旧冒险装一套 ${OUTFIT_PRICE} 金币：蓝斗篷、束腰衣、棕靴。……你只有 ${this.items.coin} 金币，不够哦。`,
              '钱不够就去找米拉。她对新人有办法——就是嘴上不饶人。',
            ]);
            return;
          }
          this.say(
            n.name,
            n.portrait,
            [
              '你这一身太扎眼了。镇上人看见冲锋衣，比看见魔物还稀奇。',
              `这套旧冒险装：蓝斗篷、束腰衣、棕靴，${OUTFIT_PRICE} 金币。虽然旧，至少夜里不把你当成一块没上色的布。`,
              '（你数出 8 金币。莉莉把衣服塞进你怀里，顺手把冲锋衣叠好递回来。）',
            ],
            () => this.buyOutfitFromLily()
          );
          return;
        }
        this.openShop('lily');
        return;
      }
      case 'rosa': {
        const lines = [
          '欢迎来到醉月鹿酒馆！来一碗热腾腾的蘑菇浓汤，不收钱——异乡人第一次都这样。',
          '你看那盏灯，有时候会闪成整整齐齐的方格……大概是酒喝多了吧。',
        ];
        if (this.flags.firstPageFinalized) lines.push('昨晚我梦见酒馆的门第一次朝外开了。醒来时，锅里的汤还是热的。');
        if (ep) lines.push('汤的配方我今天多放了一撮盐——没人写过这个，是我自己想的。');
        this.say(n.name, n.portrait, lines, () => {
          const p = this.player;
          p.hp = p.maxHp;
          p.mp = p.maxMp;
          this.addToast('喝下蘑菇浓汤：生命与魔力已恢复', COLOR.green);
          this.burst(p.x, p.y - 12, '#ffd98a', 12);
        });
        return;
      }
      case 'luna': {
        if (this.quest.stage < ST.GEAR) {
          this.say(n.name, n.portrait, [
            '想学魔法？先去找公会登记。星辉不认没名没姓的人。',
            '……还有，你那件衣服亮得晃眼，是什么布料呀？',
          ]);
          return;
        }
        if (!this.flags.fireLearned) {
          this.say(
            n.name,
            n.portrait,
            [
              '你是米拉说的那个新人？想学火球？不是谁都能放——先看看星辉认不认你。',
              '（露娜用粉笔在石阶上画了个小符文圈，又递来一张星辉试纸）把手放上来，别紧张。',
              '……咦，纸亮了。你身上那一点墨，居然让星辉应了。',
              '听好：魔力是向世界借来的一小段光。按 K 把光扔出去，消耗 4 点魔力，命中是 7 点伤害。',
              '别乱烧森林。还有——魔物死了 17 秒会刷新，别贪刀。魔力会自己慢慢回来。',
            ],
            () => {
              this.flags.fireLearned = true;
              this.player.mp = this.player.maxMp;
              this.addToast('学会「火球术」（K · 4 MP · 7 伤害）', '#c9b8ff');
              this.burst(n.x, n.y - 28, '#7fe7ff', 16);
              this.audio.play('levelup');
              this.reconcileProgress();
              this.saveNow();
            }
          );
          return;
        }
        const lines = [
          '老师说，魔法是向世界借来的一小段光。按 K 把这段光扔出去——消耗 4 点魔力哦。',
          '魔力会自己慢慢回来。至于世界边缘为什么是一格一格的……老师不让我说。',
          '如果你想知道「画布」的真相，去西北遗迹找艾拉，她是觉醒了的人。',
        ];
        if (this.flags.rewriteUnlocked) lines.push('艾拉教你的「像素改写」……按 L 释放，消耗 6 魔力。屏障能挡下一次伤害，还能定住附近的小怪。');
        if (ep) lines.push('老师今天没有拦我谈论画布。他说，也许画布可以多出一页。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'vera': {
        const lines = [
          '欢迎来药草园！月光草只在夜里发光，走进园子按 E 就能采到。',
          '采完要等一会儿才会重新长出来——这里的植物也逃不过「刷新」呢。',
        ];
        if (ep) lines.push('今早有一株月光草没有按老样子长回来，它换了个位置。我觉得是好事。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'aila': {
        if (this.quest.stage === ST.AILA) {
          this.say(
            n.name,
            n.portrait,
            [
              '你来了。你能看见吧——天空的色带，树木的方格，还有世界边缘没加载的空白。',
              '我们活在一页画里。你眼前这格取景框只有 480×270 枚像素；每页画布是 96×96 格，1536×1536 细像素。而这片乡野是画册摊开的 4×4 页——384×384 格，6144×6144 细像素。',
              '每到夜里，画布会把住民与魔物「重置」：魔物刷新，镇民重复同样的话。',
              '而你不一样。画布没有你的名册，把你当成一滴掉进来的墨——所以你不被重置，能记住、能改写，星辉也认你。',
              '把墨落在锚点上，就能把一方土地「定稿」。我感应到四枚墨锚：森林营地、月影池塘南岸、西北遗迹、腐朽地牢门前。',
              '先占下两处据点，再守住一夜擦除潮。落墨会沿地脉渗进地牢封条，守过一夜，画布才认这一页定稿。',
              '这枚旧卷轴和 6 滴墨交给你。卷轴是我落进来那天，从地牢封条和画布褶皱里掉出来的；背面有作者的口吻。',
              '地牢深处的哥布林王吞了残稿和橡皮团，成了墨王。它倒下，残线松脱，四枚墨锚才会一起共鸣。',
              '升级会得到技能点——按 B 打开行囊「技能」页；新招式「像素改写」按 L 释放。',
            ],
            () => {
              this.quest.stage = ST.ANCHORS;
              const gained = this.grantReward({ scroll: 1, ink: 6 });
              this.skillPoints += 1;
              this.flags.rewriteUnlocked = true;
              this.bannerT = 4.5;
              this.bannerTitle = '第一页 · 落墨定稿';
              this.bannerSub = '去 4 处墨锚落墨（需占 2 处）· 获得 1 技能点';
              this.addToast(`${gained} · 技能点 ×1`, COLOR.cyan);
              this.addToast('解锁「像素改写」（L）：6 MP · 屏障 + 定身周围小怪', '#c9b8ff');
              this.burst(n.x, n.y - 26, '#7fe7ff', 18);
              this.audio.play('quest');
              this.saveNow();
            }
          );
        } else if (this.quest.stage < ST.AILA) {
          this.say(n.name, n.portrait, [
            '石碑上刻着：「世界之外还有世界，画布之外还有画布。」',
            '……你还没准备好听下一句。先去帮晨星镇把眼前的麻烦解决吧。',
          ]);
        } else if (this.quest.stage <= ST.DUNGEON) {
          const lines: string[] = [];
          if (this.quest.stage === ST.ANCHORS) lines.push('墨锚已经醒了。清掉守卫，在墨锚处落墨定稿，先占下两处据点。');
          if (this.quest.stage === ST.WATCH) lines.push('擦除潮会在夜里扑向已落墨的据点。守住一次，稳定度就会恢复，地牢的封印也会松动。');
          if (this.quest.stage === ST.DUNGEON) lines.push('封印已经松开。哥布林王在腐朽地牢深处等你——它吞了残稿，它倒下，残线才会松脱。');
          lines.push(`当前：已占据点 ${this.capturedStrongholds().length}/${STRONGHOLDS.length} · 守夜成功 ${this.flags.tidesDefended} 次。`);
          this.say(n.name, n.portrait, lines);
        } else if (this.quest.stage === ST.FINALE) {
          this.say(n.name, n.portrait, [
            '你听见了吗？镇子今晚没有重置……画布在等最后一笔。',
            '去西/北世界边缘的裂隙，把「第 0 笔」落下去。一页收笔的那一笔，就是下一页的第 0 笔。',
          ]);
        } else {
          this.say(n.name, n.portrait, [
            '第一页收笔了。你把这页继续养着——画布还在长，未钉住的边角夜里仍会起毛。',
            ep ? '镇民们开始说一些「没被写过」的话。我想，那是好兆头。' : '也许那幅画只是想活，不是想困住谁。',
          ]);
        }
        return;
      }
      case 'ranger': {
        const lines = [
          '东边森林尽头就是腐朽地牢，里面的哥布林被紫色符文弄得格外狂躁。',
          '地牢上面的字？我看不懂，但每次抬头看，都像被什么东西盯着。',
        ];
        if (this.quest.stage >= ST.ANCHORS) lines.push('森林营地那枚墨锚就在我的巡林路线上。落墨之后，夜里会有擦除团过来——记得回来守。');
        if (ep) lines.push('今天林子里多了一条我没走过的小路。我打算顺着它走到底看看。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'tom': {
        const lines = [
          '今天的魔法灯格外亮。听说灯芯里封着星星碎片。',
          '你从哪儿来的？你说话的口音……像从画布外面来的。',
        ];
        if (ep) lines.push('我昨天说了句从没说过的话——好像没人给我写台词了。嘿，感觉不错。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'pip': {
        const lines = [
          '醉月鹿的麦酒是全镇最好的！不过我总觉得，酒杯第二次端上来时和第一次一模一样。',
          '老板娘说那是「循环动画」，我听不懂，但酒是真的好喝。',
        ];
        if (ep) lines.push('今天的第二杯酒……味道居然和第一杯不一样！伙计，这世界终于有点新鲜事了。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'nico': {
        const lines = ['嘘——月光草在夜里会发光，像一小片一小片的月亮。', '采的时候轻一点，它们刷新一次要等好久呢。'];
        if (ep) lines.push('我把月光草移栽了一株到新的花盆里——它真的活了！');
        this.say(n.name, n.portrait, lines);
        return;
      }
      case 'bain': {
        const lines = ['北边路上有魔物，小心些。再往北就是没加载出来的世界边缘了。', '我每天在这条路上走同样的步子，站同样的岗。习惯就好。'];
        if (ep) lines.push('我今天换了条巡逻路线，没人把我拉回去。……看来画布真的翻页了。');
        this.say(n.name, n.portrait, lines);
        return;
      }
      default:
        this.say(n.name, n.portrait, ['……（对方朝你点了点头）']);
    }
    void hero;
  }

  private handleObject(target: Interactable): void {
    if (target.id.startsWith('poi_')) {
      this.handlePoi(target.id.slice(4));
      return;
    }
    switch (target.id) {
      case 'fountain':
        this.say(
          '晨星喷泉',
          this.heroPortrait(),
          [
            '晨星喷泉的泉水清澈见底，水面上映出的你却带着一圈细细的像素网格。',
            this.flags.firstPageFinalized
              ? '水晶剑上的光不再闪烁，而是稳稳地亮着，像是终于落定的一笔。'
              : '你掬起一捧泉水——生命与魔力都恢复了。',
            '水波晃了一下，像有谁在画布另一头替你按了按笔尖。',
          ],
          () => {
            const p = this.player;
            p.hp = p.maxHp;
            p.mp = p.maxMp;
            this.addToast('泉水的祝福：生命与魔力已恢复', COLOR.cyan);
            this.burst(p.x, p.y - 12, '#9be6ff', 12);
          }
        );
        return;
      case 'board':
        if (this.quest.stage >= ST.DUNGEON_DOOR) {
          this.say('委托告示板', 14, [
            '委托告示板：「清理镇外魔物 3 只，报酬 20 金币 + 10 墨」——已结清，署名处写着你的名字。',
            this.quest.stage >= ST.ANCHORS
              ? '旁边贴着新告示：「墨锚落墨指南：清守卫 → 带 8 墨 → 落墨定稿；每夜 21/23/01/03 时提防擦除潮。」'
              : '下面还贴着一张歪歪扭扭的纸条：「世界边缘在掉色，请勿靠近。」',
          ]);
        } else {
          this.say('委托告示板', 14, [
            '委托告示板：「清理镇外魔物 3 只，报酬 20 金币 + 10 墨」——署名是冒险者公会。新人可在米拉处预支委托金。',
            '下面还贴着一张歪歪扭扭的纸条：「世界边缘在掉色，请勿靠近。」',
          ]);
        }
        return;
      case 'guild_door':
        this.say('冒险者公会', 14, [
          '木门上挂着蓝金相间的公会徽记，门内传来翻动羊皮纸的声音。',
          this.quest.stage === ST.WAKE ? '接待员米拉就在门前的石阶旁——过去和她打个招呼吧。' : '米拉在门外忙着登记，她总能一眼看出谁是刚来这个世界的人。',
        ]);
        return;
      case 'anvil':
        if (this.equipment.sword) return this.openForge();
        this.say('铁匠铺熔炉', 1, [
          '铁匠铺的炉火劈啪作响，铁砧上还留着方方正正的锤印。',
          this.equipment.sword
            ? '格伦擦了把汗：「剑用得还顺手吧？护符、靴子那些好货得等后续委托的奖励。行商巴洛那有药水，莉莉那有旧冒险装。」'
            : '格伦朝柜角努努嘴：「学徒短剑，12 金币。按 J 挥剑前，你总得先有把家伙。」',
          this.quest.stage >= ST.ANCHORS ? '「墨锚加固」在墨锚面板里就能做：20 金币 + 4 墨，稳定度上限 5、夜潮减弱，还带一个补给点。' : '铁砧上的火星落在石板上，烫出一个方方正正的小坑。',
        ]);
        return;
      case 'tavern_door':
        this.say('醉月鹿酒馆', 5, ['门楣上挂着醉月鹿的木牌，暖黄的灯光从窗缝里漏出来。', '老板娘罗莎说，喝一碗蘑菇浓汤就能恢复全部生命与魔力。']);
        return;
      case 'tower_door':
        this.say('星辉魔法塔', 4, ['星辉魔法塔的符文门泛着微光，门内传来书页翻动的声音。', '学徒法师露娜就在塔前的石阶旁，她愿意教你火球——不过得先让她看看星辉认不认你。']);
        return;
      case 'portal':
        if (this.flags.endingSeen || this.flags.epilogue) {
          this.say(
            '星界传送门',
            4,
            [
              '星界传送门的光幕上浮出一行清晰的方块字符：',
              NEXT_CANVAS_LINE,
              '……下一页还没有被画出来，可这一页已经被你养着了。',
            ],
            () => {
              this.glitchT = 1.0;
              this.quest.portalUsed = true;
              this.addToast(`传送门低语：${NEXT_CANVAS_LINE}`, COLOR.cyan);
            }
          );
        } else {
          this.say(
            '星界传送门',
            4,
            [
              '星界传送门尚未激活——石台上的符文缺少「下一页世界」的坐标。',
              '你伸手触碰光幕，眼前闪过一行方块字符：v1.2 / PAGE 01 / 96×96 GRID / UNTITLED……',
              '取景框只有 480×270，可这一页画布远比框大。下一页，还没被画出来。',
            ],
            () => {
              this.glitchT = 1.2;
              this.quest.portalUsed = true;
              this.addToast('传送门低语：第一页尚未收笔 · 96×96 格（1536×1536）', COLOR.cyan);
            }
          );
        }
        return;
      case 'dungeon': {
        const caps = this.capturedStrongholds().length;
        if (this.quest.stage === ST.DUNGEON_DOOR) {
          this.say(
            '腐朽地牢入口',
            11,
            [
              '腐朽地牢的石拱门上爬满紫色符文，门洞里吹出带着霉味的冷风。',
              '你贴近石门，听见低语混在方块杂音里：「……觉醒者……墨锚……两枚……守夜……」',
              '你记下了入口的位置——是时候去西北遗迹找那位「觉醒者」了。',
            ],
            () => {
              this.quest.stage = ST.AILA;
              this.addToast('任务更新：去西北遗迹拜访觉醒者·艾拉', COLOR.cyan);
              this.burst(target.x, target.y - 20, '#b58cff', 14);
              this.audio.play('quest');
              this.saveNow();
            }
          );
        } else if (this.quest.stage < ST.DUNGEON_DOOR) {
          this.say('腐朽地牢入口', 11, [
            '地牢入口阴森森的，石拱上刻着「腐朽地牢」四个大字。',
            '门口的哥布林咯咯笑着——先帮晨星镇把委托做完，再去公会问问吧。',
          ]);
        } else if (this.quest.stage === ST.AILA) {
          this.say('腐朽地牢入口', 11, [
            '石门的符文像被墨浸过一样发暗。',
            '门上的刻字：「两枚墨锚，一夜守夜，深处自开。」——先去西北遗迹找艾拉问清楚。',
          ]);
        } else if (this.quest.stage === ST.ANCHORS || this.quest.stage === ST.WATCH) {
          this.say('腐朽地牢入口', 11, [
            '石门上刻着：「需两枚落墨据点与一夜守夜，深处封印方开。」',
            `当前：已占据点 ${caps}/4（需 2）· 守夜成功 ${this.flags.tidesDefended} 次（需 1）。`,
            this.quest.stage === ST.WATCH
              ? '夜潮会在夜 21 / 23 / 01 / 03 时到来，守在墨锚旁清完擦除团即可。'
              : '先去落墨定稿，占下至少两处据点。',
          ]);
        } else if (caps < 2) {
          this.say('腐朽地牢入口', 11, [
            '石门的封印重新合拢了——至少需要 2 处已落墨的据点。',
            `当前已占据点 ${caps}/4。清掉守卫，重新落墨定稿后再来。`,
          ]);
        } else {
          this.say(
            '腐朽地牢入口',
            11,
            [
              this.quest.stage === ST.DUNGEON
                ? '两枚墨锚的墨色在石门上流转，封印已经松开。'
                : '石阶下又传来了锁链声——哥布林王似乎又一次聚起了身形（可再次挑战刷取墨与金币）。',
              this.quest.stage === ST.DUNGEON ? '推开石门，腐朽地牢的深处就在脚下。' : '要再进去看看吗？',
            ],
            () => {
              this.enterDungeon();
            }
          );
        }
        return;
      }
      case 'stele':
        this.say('古代石碑', 12, [
          '石碑上刻着古老的文字：「当勇者醒来，世界便以像素为砖，一格格铺开。」',
          '石碑背面有一行新刻的小字：「取景框 480×270；每页画布 96×96 格（1536×1536 细像素），摊开是 4×4 页（6144×6144）。画布之外，是未加载的空白。」',
          '碑脚还刻着一行：「每一页收笔的那一笔，就是下一页的第 0 笔。」',
          this.flags.endingSeen || this.flags.epilogue
            ? '石碑脚下多了一行还带着湿墨的小字：「第 0 笔：把它画完。」'
            : '石碑旁的墨色淡淡发亮，像在等谁落下第 0 笔。',
        ]);
        return;
      case 'pond':
        if (this.side === 'shore') {
          this.say('褪色的渡口', 15, [
            '水底躺着一根名钉。钉面上只剩半个「芦」字。南边草丛里，一团黏液正透出细细的墨光。',
            '「客满了，等我再划一趟！」声音在水上打了个旋。去池南击败一只史莱姆，抢回最后一横。',
          ], () => {
            this.side = advanceQuest(this.side, 'search', this.quest.stage);
            this.saveNow();
          });
          return;
        }
        if (this.side === 'lit' || this.side === 'engraved') {
          this.say('渡口', 15, [this.side === 'lit' ? '灯下又添了几双湿脚印。钉子上的字，一个也没留下。' : '「摆渡人小芦」。没有灯的夜里，石上的字仍映着月光。']);
          return;
        }
        this.say('月影池塘', 15, [
          '月影池塘的水面像一面碎掉的镜子，映出天上两轮月亮——其中一轮是方格状的。',
          '南岸的浅滩上有一枚墨锚，水边有史莱姆在蹦跶，似乎在守护着什么。',
        ]);
        return;
      case 'edge_rift_w':
      case 'edge_rift_n': {
        const caps = this.capturedStrongholds().length;
        if (this.quest.stage < ST.AILA) {
          this.say(
            '世界边缘',
            13,
            [
              '你的手指触到了世界的边缘——棋盘格像没加载完的画布一样闪烁。',
              '……但现在还不是细看它的时候。先去帮晨星镇把眼前的麻烦解决吧。',
            ],
            () => {
              this.glitchT = 0.6;
            }
          );
        } else if (this.quest.stage === ST.AILA) {
          this.say(
            '世界边缘',
            13,
            [
              '裂隙在你指尖下轻轻颤动，像一页等待翻动的书。',
              '可你还有一件未了的事——去西北遗迹找觉醒者·艾拉。',
            ],
            () => {
              this.glitchT = 0.8;
            }
          );
        } else if (this.quest.stage >= ST.EPILOGUE || this.flags.epilogue) {
          this.say(
            '世界边缘',
            13,
            [
              '裂隙安静地合着，像一本已经写完、却被你留着继续翻看的书。',
              '棋盘格之外没有新的地图——只有「下一页」还没被画出来。',
              '你转身走回晨星镇。今晚的灯，还等着你去守。',
            ],
            () => {
              this.glitchT = 0.35;
            }
          );
        } else if (this.quest.stage === ST.FINALE) {
          // 终章：故障光里闪回现代房间一角 → 真相 → 画桌前惊醒 → 通关画面
          this.cutsceneFlash = true;
          this.glitchT = 2.2;
          this.say(
            '世界边缘',
            13,
            [
              '你的手指触到裂隙。那一瞬间，闪烁的棋盘格忽然拼成了一间熟悉的小屋——',
              '暖灯、数位板、还没画完的屏幕，还有一只停在画布前的手。',
              '你终于想明白了：这不是什么异世界。这是你从少年时就画、却一直搁在最后一笔之前的稿子。',
              '取景框只有 480×270，可每一页画布是 96×96 格；这 4×4 页摊开成 384×384 格的世界——他们不是被关在方格里的囚徒。是画想活，才把一滴墨从画外拽了进来。',
              '晨星镇一次次回到开头，不过是画停在结局之前，一遍一遍回到第一格。',
              '回去的办法，不是打赢谁——是给这幅画一个结局。每一页收笔的那一笔，就是下一页的第 0 笔。',
              '旧卷轴翻到背面，浮出一行墨迹：「第 0 笔：把它画完。」',
              '你抬起手，把那道缺席的线，落在了画布的尽头。',
              '——天亮前，你猛地睁开眼。出租屋，早上 8:47。',
              '屏幕上，晨星镇画完了：屋顶、星辉塔，还有那个蓝斗篷的小人。他朝你眨了下眼。',
              '手机亮着，编辑发来一句：「稿过了。这次没拖。」',
              '你摸了摸桌沿。这一页可以合上——也可以再翻开，继续把它养着。',
            ],
            () => {
              this.glitchT = 2.4;
              this.cutsceneFlash = false;
              this.flags.endingSeen = true;
              this.flags.firstPageFinalized = true;
              this.quest.edgeTouched++;
              this.endingSel = 0;
              this.mode = 'ending';
              this.bannerT = 0;
              this.audio.play('quest');
              this.audio.play('levelup');
              this.saveNow();
            }
          );
        } else {
          this.say(
            '世界边缘',
            13,
            [
              '裂隙在你指尖下轻轻颤动，像一页等待翻动的书。',
              `第一页还没收笔：已占据点 ${caps}/4（需 2）· 守夜成功 ${this.flags.tidesDefended} 次（需 1）· 哥布林王${this.flags.bossDefeated ? '已击败' : '尚未击败'}。`,
              '给这幅画一个结局——先去把该落的墨落完。',
            ],
            () => {
              this.glitchT = 0.7;
            }
          );
        }
        return;
      }
      case 'herb_garden':
        this.say('药草园', 1, ['整齐的药草畦里种着月光草，夜里会发出柔和的青白色微光。', '走近一株月光草，按 E 采集它。采完后它会在约 24 秒后重新长出来。']);
        return;
      default:
        this.say('调查', this.heroPortrait(), ['这里似乎没有什么特别的东西。']);
    }
  }

  // ---------- 反馈工具 ----------
  addToast(text: string, color: string = COLOR.text): void {
    const last = this.toasts[this.toasts.length - 1];
    if (last && last.text === text && last.t > 1.6) return;
    this.toasts.push({ text, t: 2.8, color });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  addFloater(x: number, y: number, text: string, color: string, opts: { crit?: boolean; scale?: number } = {}): void {
    this.floaters.push({
      x,
      y,
      text,
      color,
      life: opts.crit ? 1.05 : 0.9,
      maxLife: opts.crit ? 1.05 : 0.9,
      crit: opts.crit,
      scale: opts.scale,
    });
    if (this.floaters.length > 24) this.floaters.shift();
  }

  burst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = this.rng() * Math.PI * 2;
      const sp = 16 + this.rng() * 44;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 12,
        life: 0.3 + this.rng() * 0.35,
        maxLife: 0.65,
        color,
        size: this.rng() < 0.3 ? 3 : 2,
        gravity: 40,
      });
    }
    if (this.particles.length > 140) this.particles.splice(0, this.particles.length - 140);
  }

  // ---------- 第三幕：据点 / 墨 / 夜潮系统 ----------
  private capturedStrongholds(): StrongholdId[] {
    return STRONGHOLDS.filter((s) => this.strongholds[s.id]!.captured).map((s) => s.id);
  }

  private activeTideErasers(): number {
    let n = 0;
    for (const m of this.monsters) if (!m.dead && m.role === 'tide') n++;
    return n;
  }

  /** 严格晚于当前时刻的下一个夜潮绝对时刻（每夜 21 / 23 / 01 / 03 时） */
  nextTideAbsTime(): number {
    const now = this.absTime();
    const base = (this.day - 1) * 24;
    let best = Infinity;
    for (let d = 0; d < 3; d++) {
      for (const h of TIDE_HOURS) {
        const t = base + d * 24 + h;
        if (t > now + 0.001 && t < best) best = t;
      }
    }
    return best === Infinity ? now + 2 : best;
  }

  private updateStrongholdEconomy(): void {
    const now = this.absTime();
    for (const def of STRONGHOLDS) {
      const st = this.strongholds[def.id]!;
      if (!st.captured) continue;
      if (st.nextYieldAbs <= 0) {
        st.nextYieldAbs = now + YIELD_INTERVAL_HOURS;
        continue;
      }
      if (now >= st.nextYieldAbs) {
        const gained = this.grantReward(YIELD_AMOUNT[st.anchorLevel as 1 | 2]);
        st.nextYieldAbs = now + YIELD_INTERVAL_HOURS;
        const pending = this.pendingIncome.find(msg => msg.name === def.name && msg.gained === gained);
        if (pending) pending.count++;
        else this.pendingIncome.push({ name: def.name, gained, count: 1 });
        this.audio.play('coin');
      }
    }
  }

  private onNewDay(): void {
    this.addToast(`第 ${this.day} 天 · 画布翻开了新的一页`, COLOR.textDim);
  }

  private updateTides(dt: number): void {
    if (this.tide.active && this.tide.strongholdId) {
      const id = this.tide.strongholdId;
      const st = this.strongholds[id]!;
      if (!st.captured) {
        this.clearTideErasers();
        this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
        this.nextTideAbs = this.nextTideAbsTime();
        return;
      }
      this.tide.timeLeft = Math.max(0, this.tide.timeLeft - dt);
      this.tide.waveLeft = this.activeTideErasers();
      if (this.tide.waveLeft <= 0) {
        this.resolveTide(true);
        return;
      }
      if (this.tide.timeLeft <= 0) {
        this.resolveTide(false);
      }
      return;
    }
    // 未进行夜潮：到点才触发（没有据点则直接跳过该时段；离线不结算）
    if (this.absTime() >= this.nextTideAbs - 0.0001) {
      if (this.capturedStrongholds().length > 0) this.startTide();
      else this.nextTideAbs = this.nextTideAbsTime();
    }
  }

  private waitingForPond(): boolean {
    return this.side === 'light' || this.side === 'stone';
  }

  private startTide(): void {
    const ids = this.capturedStrongholds();
    if (!ids.length) return;
    ids.sort((a, b) => {
      const d = this.strongholds[a]!.lastTideAbs - this.strongholds[b]!.lastTideAbs;
      if (Math.abs(d) > 0.01) return d;
      return this.strongholds[a]!.stability - this.strongholds[b]!.stability;
    });
    const id = this.waitingForPond() && ids.includes('pond') ? 'pond' : ids[0]!;
    const st = this.strongholds[id]!;
    const count = st.anchorLevel >= 2 ? 2 : 3;
    this.tide = { active: true, strongholdId: id, timeLeft: TIDE_DURATION, waveTotal: count, waveLeft: count, damaged: false };
    st.lastTideAbs = this.absTime();
    this.nextTideAbs = this.nextTideAbsTime();
    this.spawnTideWave(id, count, false);
    this.audio.play('quest');
    this.audio.play('hurt');
    this.saveNow();
  }

  private spawnTideWave(id: StrongholdId, count: number, _banner: boolean): void {
    if (count <= 0) return;
    const def = STRONGHOLD_BY_ID[id];
    const anchor = strongholdAnchorPos(def);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + 0.6;
      const pos = this.openNearWorld(anchor.x + Math.cos(ang) * 84, anchor.y + Math.sin(ang) * 78);
      const m = this.createMonster('eraser', pos.x, pos.y, 'tide', {
        strongholdId: id,
        hp: TIDE_WAVE_HP + (this.day - 1) * 2,
        inkDrop: 1,
        attackCd: 3.4,
      });
      m.homeX = anchor.x;
      m.homeY = anchor.y;
      this.monsters.push(m);
    }
  }

  private openNearWorld(x: number, y: number): { x: number; y: number } {
    for (let i = 0; i < 14; i++) {
      const a = i * 0.52;
      const r = i === 0 ? 0 : 12 + i * 5;
      const nx = Math.max(24, Math.min(WORLD - 24, x + Math.cos(a) * r));
      const ny = Math.max(24, Math.min(WORLD - 24, y + Math.sin(a) * r));
      const kind = this.world.tileKindAt(Math.floor(nx / TILE), Math.floor(ny / TILE));
      if (!this.world.circleBlocked(nx, ny, 5) && kind !== 'water' && kind !== 'void') return { x: nx, y: ny };
    }
    return { x: Math.max(24, Math.min(WORLD - 24, x)), y: Math.max(24, Math.min(WORLD - 24, y)) };
  }

  private damageAnchor(m: Monster): void {
    const id = m.strongholdId as StrongholdId | undefined;
    if (!id || !this.tide.active || this.tide.strongholdId !== id) return;
    const def = STRONGHOLD_BY_ID[id];
    const st = this.strongholds[id]!;
    const pos = strongholdAnchorPos(def);
    this.burst(pos.x, pos.y - 12, '#ff7ad9', 10);
    this.addFloater(pos.x, pos.y - 36, '墨锚受损！', '#ff9ab0');
    if (!this.tide.damaged) {
      this.tide.damaged = true;
      st.stability = Math.max(0, st.stability - 1);
      this.addToast(`墨锚受损！${def.name} 稳定度 -1（${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]}）`, COLOR.red);
      this.audio.play('hurt');
      this.glitchT = Math.max(this.glitchT, 0.5);
      // 稳定度归零的失守判定放到夜潮结算时（守住并清完波次可恢复，不提前判负）
      this.saveNow();
    }
  }

  private clearTideErasers(): void {
    this.monsters = this.monsters.filter((m) => m.role !== 'tide');
  }

  private resolveTide(defended: boolean): void {
    const id = this.tide.strongholdId;
    if (!id) {
      this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
      this.nextTideAbs = this.nextTideAbsTime();
      return;
    }
    const def = STRONGHOLD_BY_ID[id];
    const st = this.strongholds[id]!;
    const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
    const wasDamaged = this.tide.damaged;
    this.clearTideErasers();
    this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
    this.nextTideAbs = this.nextTideAbsTime();
    if (!st.captured) {
      this.saveNow();
      return;
    }
    if (defended) {
      this.flags.tidesDefended++;
      if (id === 'pond' && this.waitingForPond()) {
        this.side = advanceQuest(this.side, 'defendPond', this.quest.stage);
        if (this.side === 'lit') {
          this.equipment.boots = true;
          const gained = this.grantReward({ potion: 3 });
          this.addToast(`渡灯照亮归路 · 旅人靴（移速 +10%）· ${gained}`, COLOR.gold);
        } else if (this.side === 'engraved') {
          this.equipment.amulet = true;
          const gained = this.grantReward({ ink: 8 });
          this.addToast(`石碑记住小芦 · 星辉护符（回魔 +0.4）· ${gained}`, COLOR.gold);
        }
      }
      if (wasDamaged) st.stability = Math.min(maxStab, st.stability + 1);
      const gained = this.grantReward(st.anchorLevel >= 2 ? { ink: 4, coin: 8 } : { ink: 2, coin: 5 });
      this.bannerT = 3.0;
      this.bannerTitle = `守夜成功 · ${def.name}`;
      this.bannerSub = `墨锚稳定度 ${st.stability}/${maxStab} · 已守住 ${this.flags.tidesDefended} 次夜潮`;
      this.addToast(`守夜成功！${def.name} · ${gained}`, COLOR.cyan);
      this.audio.play('quest');
    } else {
      this.flags.tidesFailed++;
      if (!wasDamaged) st.stability = Math.max(0, st.stability - 1);
      this.bannerT = 3.2;
      this.bannerTitle = `夜潮未守 · ${def.name}`;
      this.bannerSub = `稳定度 -1（${st.stability}/${maxStab}）· 清完擦除团才能守住并恢复`;
      this.addToast(`夜潮未守：${def.name} 稳定度 -1（${st.stability}/${maxStab}）`, COLOR.red);
      this.audio.play('hurt');
      if (st.stability <= 0) this.loseStronghold(id);
    }
    this.reconcileProgress();
    this.saveNow();
  }

  /** 据点失守：回到未占领、可重新落墨；不丢等级 / 装备 / 主线进度 */
  private loseStronghold(id: StrongholdId): void {
    const st = this.strongholds[id]!;
    if (!st.captured) return;
    const def = STRONGHOLD_BY_ID[id];
    st.captured = false;
    st.stability = 0;
    st.nextYieldAbs = 0;
    this.flags.strongholdsLost++;
    this.clearTideErasers();
    if (this.tide.active && this.tide.strongholdId === id) {
      this.tide = { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false };
    }
    this.nextTideAbs = this.nextTideAbsTime();
    for (let i = 0; i < def.guardCount; i++) {
      const off = def.guardOffsets[i] ?? [0, 1.2];
      const pos = this.openSpawnPos(def.tx + off[0], def.tz + off[1]);
      this.monsters.push(this.createGuard(def, pos.x, pos.y));
    }
    const anchor = strongholdAnchorPos(def);
    for (const m of this.monsters) {
      if (m.dead && m.respawnT === Infinity && m.role === 'normal' && Math.hypot(m.homeX - anchor.x, m.homeY - anchor.y) < SUPPRESS_RADIUS) {
        m.respawnT = 2 + this.rng() * 3;
      }
    }
    this.burst(anchor.x, anchor.y - 8, '#ff7ad9', 22);
    this.glitchT = 1.2;
    this.bannerT = 3.4;
    this.bannerTitle = `${def.name} 失守`;
    this.bannerSub = '墨锚褪色 · 可重新落墨；等级、装备与主线进度不会丢失';
    this.addToast(`${def.name} 失守！稳定度归零——清掉守卫后可重新落墨`, COLOR.red);
    this.audio.play('death');
    this.reconcileProgress();
    this.saveNow();
  }

  private suppressAroundStronghold(id: StrongholdId): void {
    const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[id]);
    for (const m of this.monsters) {
      if (m.role === 'tide') continue;
      const near = m.role === 'normal' && Math.hypot(m.homeX - pos.x, m.homeY - pos.y) < SUPPRESS_RADIUS;
      if (m.strongholdId === id || near) {
        if (!m.dead) this.burst(m.x, m.y - 8, '#7fe7ff', 6);
        m.dead = true;
        m.hp = 0;
        m.respawnT = Infinity;
      }
    }
  }

  private applyStrongholdOccupation(): void {
    for (const def of STRONGHOLDS) {
      if (this.strongholds[def.id]!.captured) this.suppressAroundStronghold(def.id);
    }
  }

  reconcileProgress(silent = false): void {
    const caps = this.capturedStrongholds().length;
    // 阶段 1 置办行头：短剑 + 旧冒险装（已换上）+ 火球术齐备 → 回公会找米拉接委托
    if (this.quest.stage === ST.GEAR && this.equipment.sword && this.hasAdventurerOutfit() && this.flags.fireLearned) {
      this.quest.stage = ST.REPORT;
      if (!silent) {
        this.addToast('行头齐了——回冒险者公会找米拉接「清剿魔物 3 只」委托', COLOR.cyan);
        this.audio.play('quest');
      }
    }
    if (this.quest.stage === ST.ANCHORS && caps >= 2) {
      this.quest.stage = ST.WATCH;
      if (!silent) {
        this.addToast('任务更新：守住一次夜潮（夜 21 / 23 / 01 / 03 时）', COLOR.cyan);
        this.audio.play('quest');
      }
    }
    if (this.quest.stage === ST.WATCH && this.flags.tidesDefended >= 1) {
      this.quest.stage = ST.DUNGEON;
      if (!silent) {
        this.addToast('任务更新：地牢封印已松动——去森林尽头进入腐朽地牢深处', COLOR.cyan);
        this.audio.play('quest');
      }
    }
    if (this.quest.stage === ST.DUNGEON && this.flags.bossDefeated) {
      this.quest.stage = ST.FINALE;
    }
  }

  // ---------- 第四幕：腐朽地牢内部 / 哥布林王 ----------
  enterDungeon(): void {
    if (this.inDungeon) return;
    this.dungeonReturnPos = { x: PLACES.dungeonReturn.tx * TILE + 8, y: PLACES.dungeonReturn.tz * TILE };
    const data = createDungeon();
    this.dungeon = { data, monsters: [], boss: null, bossStarted: false, bossDefeatedHere: false, entered: false };
    this.inDungeon = true;
    this.mode = 'play';
    this.pickups = [];
    this.projectiles = [];
    this.dialogue = null;
    this.cutsceneFlash = false;
    this.resetDungeonMonsters();
    const p = this.player;
    p.x = data.spawn.x;
    p.y = data.spawn.y;
    p.dir = 'down';
    p.moving = false;
    p.invulnT = 2;
    this.bannerT = 0;
    this.fadeIn = 1;
    this.hintBarT = 10;
    this.cam.x = Math.max(0, Math.min(Math.max(0, data.width - W), p.x - W / 2));
    this.cam.y = Math.max(0, Math.min(Math.max(0, data.height - H), p.y - H / 2));
    this.addToast('腐朽地牢 · 入口大厅（走到入口石阶按 E 可离开）', COLOR.gold);
    this.addToast('深处传来锁链与低吼——哥布林王就在石廊尽头', COLOR.text);
    this.audio.play('quest');
    this.saveNow();
  }

  exitDungeon(showToast = true): void {
    this.leaveDungeon();
    if (showToast) this.addToast('你沿着石阶回到了地面', COLOR.cyan);
    this.saveNow();
  }

  private leaveDungeon(): void {
    this.inDungeon = false;
    this.dungeon = null;
    this.deathInDungeon = false;
    this.projectiles = [];
    this.pickups = [];
    this.dialogue = null;
    const p = this.player;
    p.x = this.dungeonReturnPos.x;
    p.y = this.dungeonReturnPos.y;
    p.dir = 'up';
    p.moving = false;
    p.invulnT = 2;
    this.camToPlayer(true);
    this.mode = 'play';
    this.fadeIn = 0.7;
  }

  private resetDungeonMonsters(): void {
    const d = this.dungeon;
    if (!d) return;
    d.monsters = [];
    d.boss = null;
    d.bossStarted = false;
    d.bossDefeatedHere = false;
    d.entered = false;
    for (const sp of d.data.monsterSpawns) {
      const over: Partial<Monster> = { role: 'dungeon' };
      if (sp.name) over.name = sp.name;
      if (sp.hp !== undefined) over.hp = sp.hp;
      if (sp.dmg !== undefined) over.dmg = sp.dmg;
      if (sp.speed !== undefined) over.speed = sp.speed;
      if (sp.exp !== undefined) over.exp = sp.exp;
      if (sp.ink !== undefined) over.inkDrop = sp.ink;
      d.monsters.push(this.createMonster(sp.kind, sp.x, sp.y, 'dungeon', over));
    }
    const boss = this.createMonster('goblin_king', d.data.bossSpawn.x, d.data.bossSpawn.y, 'boss', {
      name: '哥布林王',
      hp: 260,
      dmg: 16,
      speed: 44,
      exp: 120,
      inkDrop: 15,
    });
    d.boss = boss;
    d.monsters.push(boss);
  }

  private updateDungeonMonsters(dt: number): void {
    const d = this.dungeon;
    if (!d) return;
    const p = this.player;
    const busy = this.mode !== 'play';
    for (const m of d.monsters) {
      if (m.dead) continue;
      m.attackT = Math.max(0, m.attackT - dt);
      m.hurtT = Math.max(0, m.hurtT - dt);
      m.flashT = Math.max(0, m.flashT - dt);
      if ((m.stunT ?? 0) > 0) {
        m.stunT = Math.max(0, (m.stunT ?? 0) - dt);
        m.moving = false;
        if (m.role === 'boss') {
          m.bossTelegraph = 0;
          m.bossMove = null;
        }
        continue;
      }
      if (m.role === 'boss') {
        this.updateBoss(m, dt, busy);
        continue;
      }
      m.attackCd = Math.max(0, m.attackCd - dt);
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      if (!busy && dist < m.aggroR && p.invulnT < 1.5) {
        if (dist > 17) {
          const vx = (dx / dist) * m.speed * dt;
          const vy = (dy / dist) * m.speed * dt;
          const bx = m.x;
          const by = m.y;
          d.data.moveWithCollision(m, vx, vy, 4.5);
          m.moving = Math.hypot(m.x - bx, m.y - by) > 0.01;
          if (m.moving) {
            m.animT += dt * 1.2;
            m.dir = dirFromVec(vx, vy);
          }
        } else {
          m.moving = false;
          m.dir = dirFromVec(dx, dy);
          if (m.attackCd <= 0) {
            m.attackT = 0.4;
            m.attackCd = 1.15;
            this.damagePlayer(m.dmg, m);
          }
        }
      } else {
        m.moving = false;
      }
    }
    d.monsters = d.monsters.filter((m) => !m.dead);
    if (d.boss && d.boss.dead) d.boss = null;
  }

  private updateBoss(m: Monster, dt: number, busy: boolean): void {
    const d = this.dungeon;
    if (!d) return;
    const p = this.player;
    const dist = Math.hypot(p.x - m.x, p.y - m.y);
    if (!m.bossActive) {
      if (!busy && p.x > d.data.rooms[2]!.x + 16 && dist < 340) {
        m.bossActive = true;
        d.bossStarted = true;
        d.entered = true;
        this.audio.play('hurt');
      } else {
        m.moving = false;
        return;
      }
    }
    const ratio = m.hp / m.maxHp;
    const phase = m.bossPhase ?? 1;
    if (phase === 1 && ratio <= 0.66) {
      m.bossPhase = 2;
      this.bossPhaseShift(m);
    } else if (phase === 2 && ratio <= 0.33) {
      m.bossPhase = 3;
      this.bossPhaseShift(m);
    }
    const nowPhase = m.bossPhase ?? 1;
    m.attackCd = Math.max(0, m.attackCd - dt);
    m.bossActT = Math.max(0, (m.bossActT ?? 0) - dt);
    // 蓄力中
    if ((m.bossTelegraph ?? 0) > 0) {
      m.bossTelegraph = Math.max(0, (m.bossTelegraph ?? 0) - dt);
      m.moving = false;
      if (m.bossTelegraph <= 0) this.execBossMove(m);
      return;
    }
    // 冲锋中
    if ((m.bossChargeT ?? 0) > 0) {
      m.bossChargeT = (m.bossChargeT ?? 0) - dt;
      m.x = Math.max(34, Math.min(d.data.width - 34, m.x + (m.bossChargeX ?? 0) * dt));
      m.y = Math.max(34, Math.min(d.data.height - 34, m.y + (m.bossChargeY ?? 0) * dt));
      if (!m.bossHitPlayer && Math.hypot(p.x - m.x, p.y - m.y) < 23) {
        m.bossHitPlayer = true;
        this.damagePlayer(14, m);
      }
      this.burst(m.x, m.y - 10, '#c9b8ff', 2);
      if (m.bossChargeT <= 0) {
        m.bossMove = null;
        m.bossActT = nowPhase >= 3 ? 0.7 : 1.0;
      }
      return;
    }
    if (busy) return;
    const dx = p.x - m.x;
    const dy = p.y - m.y;
    const dir = Math.hypot(dx, dy) || 1;
    m.dir = dirFromVec(dx, dy);
    if ((m.bossActT ?? 0) <= 0) {
      const roll = this.rng();
      if (dist < 54) {
        m.bossMove = 'slam';
        m.bossTelegraph = 0.62;
        m.bossActT = 1.2;
        m.moving = false;
        this.addFloater(m.x, m.y - 72, '重砸！', '#ffb0b0');
        return;
      }
      if (nowPhase >= 2 && dist >= 46 && roll < 0.45) {
        m.bossMove = 'volley';
        m.bossTelegraph = 0.5;
        m.bossActT = 1.5;
        m.moving = false;
        this.addFloater(m.x, m.y - 72, '碎石弹幕！', '#ffb0b0');
        return;
      }
      if (nowPhase >= 3 && dist >= 64 && roll < 0.72) {
        m.bossMove = 'charge';
        m.bossTelegraph = 0.45;
        m.bossActT = 1.6;
        m.moving = false;
        m.bossChargeX = (dx / dir) * 190;
        m.bossChargeY = (dy / dir) * 190;
        this.addFloater(m.x, m.y - 72, '冲锋！', '#ffb0b0');
        return;
      }
      if (nowPhase === 1 && dist < 92 && roll < 0.55) {
        m.bossMove = 'slam';
        m.bossTelegraph = 0.62;
        m.bossActT = 1.3;
        m.moving = false;
        this.addFloater(m.x, m.y - 72, '重砸！', '#ffb0b0');
        return;
      }
    }
    if (dist > 30) {
      const sp = m.speed + (nowPhase >= 3 ? 12 : nowPhase === 2 ? 5 : 0);
      const vx = (dx / dir) * sp * dt;
      const vy = (dy / dir) * sp * dt;
      d.data.moveWithCollision(m, vx, vy, 14);
      m.moving = true;
      m.animT += dt * 1.1;
    } else {
      m.moving = false;
      if (m.attackCd <= 0) {
        m.attackCd = 1.25;
        m.attackT = 0.4;
        this.damagePlayer(m.dmg, m);
      }
    }
  }

  private bossPhaseShift(m: Monster): void {
    this.audio.play('hurt');
    this.burst(m.x, m.y - 20, '#ff7a5a', 22);
    this.glitchT = 0.5;
    const d = this.dungeon;
    if (d) {
      const adds = d.monsters.filter((mm) => !mm.dead && mm.role === 'summon').length;
      const want = Math.min(2, Math.max(0, 3 - adds));
      for (let i = 0; i < want; i++) {
        const sx = d.data.bossSpawn.x - 60 + i * 20 + Math.floor(this.rng() * 10);
        const sy = d.data.bossSpawn.y - 76 + i * 140;
        const add = this.createMonster('goblin', sx, sy, 'summon', {
          name: '哥布林亲卫',
          hp: 20,
          dmg: 8,
          exp: 12,
          inkDrop: 1,
        });
        d.monsters.push(add);
        this.burst(sx, sy - 8, '#b58cff', 8);
      }
    }
    m.bossActT = 1.0;
    m.bossTelegraph = 0;
    m.bossMove = null;
  }

  private execBossMove(m: Monster): void {
    const d = this.dungeon;
    if (!d) return;
    const p = this.player;
    const phase = m.bossPhase ?? 1;
    const move: BossMove = m.bossMove ?? null;
    if (move === 'slam') {
      const r = phase >= 3 ? 50 : 44;
      this.burst(m.x, m.y - 8, '#ff9a5a', 18);
      this.glitchT = Math.max(this.glitchT, 0.35);
      this.audio.play('explode');
      if (Math.hypot(p.x - m.x, p.y - m.y) < r + 4) this.damagePlayer(phase >= 3 ? 18 : 15, m);
    } else if (move === 'volley') {
      const n = phase >= 3 ? 12 : 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + this.rng() * 0.2;
        this.projectiles.push({
          x: m.x + Math.cos(a) * 16,
          y: m.y - 16 + Math.sin(a) * 16,
          vx: Math.cos(a) * 98,
          vy: Math.sin(a) * 98,
          life: 2.2,
          trail: 0,
          owner: 'enemy',
          kind: 'orb',
          dmg: 8,
        });
      }
      this.audio.play('fireball');
    } else if (move === 'charge') {
      m.bossChargeT = 0.42;
      m.bossHitPlayer = false;
      this.audio.play('slash');
    }
    m.bossMove = null;
    m.bossTelegraph = 0;
  }

  private onBossDefeated(m: Monster): void {
    if (m.dead) return;
    m.dead = true;
    m.hp = 0;
    const d = this.dungeon;
    const first = !this.flags.bossDefeated;
    this.projectiles = [];
    if (d) {
      d.boss = null;
      d.bossDefeatedHere = true;
      d.monsters = [];
    }
    this.burst(m.x, m.y - 20, '#ffd27a', 36);
    this.burst(m.x, m.y - 20, '#7fe7ff', 24);
    this.audio.play('levelup');
    this.glitchT = 2.0;
    this.quest.totalKills++;
    this.gainExp(m.exp);
    if (first) {
      this.flags.bossDefeated = true;
      const gained = this.grantReward({ coin: 60, ink: 20, potion: 2, crown: 1 });
      this.addToast(`击败哥布林王！${gained}`, COLOR.gold);
      this.bannerT = 0;
      this.say(
        '第一页',
        12,
        [
          '哥布林王轰然倒下。地牢深处的紫色符文，一块接一块地熄灭了。',
          '你听见画布外传来轻轻的一声——像是有人终于落下了一笔。',
          '同一时刻，晨星镇的灯不再闪烁，森林里的魔物也停在了原地，仿佛在等一个结局。',
          '【镇子定稿 · 停掉重置】镇子与森林，不再一遍遍回到开头。',
          '但第一页还没收笔——去世界边缘写下「第 0 笔」，给这一页一个结局，才好翻到下一页。',
        ],
        () => {
          this.flags.firstPageFinalized = true;
          this.exitDungeon(false);
          this.quest.stage = ST.FINALE;
          this.bannerT = 4.2;
          this.bannerTitle = '镇子定稿 · 去写下第 0 笔';
          this.bannerSub = '不再每天回到开头 · 第 0 笔会收笔这一页、翻到下一页';
          this.addToast('镇子定稿！世界边缘的裂隙在等你（西 / 北尽头）', COLOR.gold);
          this.audio.play('quest');
          this.saveNow();
        }
      );
    } else {
      const gained = this.grantReward({ coin: 20, ink: 5 });
      this.addToast(`哥布林王再次倒下（镇子早已定稿）· ${gained}`, COLOR.gold);
      this.saveNow();
    }
  }

  // ---------- 视图数据 ----------
  private clockLabel(): string {
    return clockText(this.hours);
  }

  private get nightFactor(): number {
    return nightFactorAt(this.hours);
  }

  /** 玩家当前所在区域（小地图标题 / 暂停菜单显示） */
  regionName(): string {
    if (this.inDungeon) return '腐朽地牢';
    const tx = this.player.x / TILE;
    const tz = this.player.y / TILE;
    if (tx <= 6.5 || tz <= 6.5 || tx >= 377.5 || tz >= 377.5) return '世界边缘';
    if (tx >= 309 && tx <= 327 && tz >= 144 && tz <= 164) return '腐朽地牢';
    if (((tx - PLACES.ruins.tx) / 17) ** 2 + ((tz - PLACES.ruins.tz) / 13) ** 2 < 1.25) return '西北遗迹';
    if (Math.hypot(tx - PLACES.portal.tx, tz - PLACES.portal.tz) < 5.5) return '星界传送门';
    if (((tx - PLACES.lake.tx) / 22) ** 2 + ((tz - PLACES.lake.tz) / 16) ** 2 < 1.2) return '月影池塘';
    if (tx >= 138 && tx <= 153 && tz >= 182 && tz <= 197) return '药草园';
    if (tx >= 192 && tx <= 252 && tz >= 145 && tz <= 205) return '农田';
    if (tx >= 126 && tx <= 190 && tz >= 130 && tz <= 184) return '晨星镇';
    if (tx >= 250 && tx <= 352 && tz >= 86 && tz <= 280) return '东部森林';
    if (tz >= 308) return '月影河畔';
    return '镇外荒野';
  }

  // ---------- v1.4 探索：沿路发现点 / 探索雾格 / 首次踏足区域 ----------
  /** 把玩家所在及相邻的探索雾格点亮（每格 16 格 / 128m）；返回是否有新点亮 */
  private markExplored(force = false): boolean {
    const p = this.player;
    const cx = Math.floor(p.x / TILE / EXPLORE_CELL_TILES);
    const cz = Math.floor(p.y / TILE / EXPLORE_CELL_TILES);
    let changed = false;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= EXPLORE_GRID || nz >= EXPLORE_GRID) continue;
        const bit = 1 << nx;
        if ((this.exploredRows[nz]! & bit) === 0) {
          this.exploredRows[nz] = (this.exploredRows[nz] ?? 0) | bit;
          changed = true;
        }
      }
    }
    if (force) changed = true;
    return changed;
  }

  private foundPoiCount(): number {
    let n = 0;
    for (const def of POIS) if (this.poiFound[def.id]?.found) n++;
    return n;
  }

  private poiState(id: string): PoiSave {
    let st = this.poiFound[id];
    if (!st) {
      st = { found: false, opened: false, usedAbs: -999 };
      this.poiFound[id] = st;
    }
    return st;
  }

  private discoverPoi(def: PoiDef): void {
    const st = this.poiState(def.id);
    if (st.found) return;
    st.found = true;
    const x = (def.tx + 0.5) * TILE;
    const y = (def.tz + 0.5) * TILE;
    const n = this.foundPoiCount();
    this.addToast(`发现 · ${def.name}（${n}/${POI_TOTAL}）`, COLOR.gold);
    this.addFloater(x, y - 32, '发现！', '#ffe89a');
    this.burst(x, y - 8, '#ffe89a', 10);
    this.audio.play('pickup');
  }

  private updateExploration(dt: number): void {
    this.exploreT -= dt;
    if (this.exploreT > 0) return;
    this.exploreT = 0.22;
    this.markExplored();
    // 首次踏足区域
    const region = this.regionName();
    if (!this.seenRegions.includes(region)) {
      this.seenRegions.push(region);
      this.addToast(`首次踏足 · ${region}`, COLOR.cyan);
      if (region !== '晨星镇') {
        this.bannerT = 2.8;
        this.bannerTitle = `首次踏足 · ${region}`;
        this.bannerSub = `发现点 ${this.foundPoiCount()}/${POI_TOTAL} · 区域 ${this.seenRegions.length}/${REGION_NAMES.length}`;
        this.audio.play('quest');
      }
      this.saveNow();
    }
    // 靠近沿路发现点即记录（不必先交互）
    const p = this.player;
    for (const def of POIS) {
      const st = this.poiFound[def.id];
      if (st?.found) continue;
      const x = (def.tx + 0.5) * TILE;
      const y = (def.tz + 0.5) * TILE;
      if (Math.hypot(x - p.x, y - p.y) <= 76) this.discoverPoi(def);
    }
  }

  private handlePoi(id: string): void {
    const def = POI_BY_ID[id];
    if (!def) return;
    const st = this.poiState(id);
    if (!st.found) this.discoverPoi(def);
    const repeatable = (def.cooldownHours ?? 0) > 0;
    if (!repeatable && st.opened) {
      this.say(def.name, this.heroPortrait(), [def.doneText]);
      return;
    }
    if (repeatable && this.absTime() < st.usedAbs) {
      this.say(def.name, this.heroPortrait(), [def.waitText ?? def.doneText]);
      return;
    }
    this.say(def.name, this.heroPortrait(), def.text, () => this.resolvePoi(def));
  }

  private resolvePoi(def: PoiDef): void {
    const st = this.poiState(def.id);
    const x = (def.tx + 0.5) * TILE;
    const y = (def.tz + 0.5) * TILE;
    const gained: string[] = [];
    if (!st.opened && def.oneTimeReward) gained.push(this.grantReward(def.oneTimeReward));
    if (def.repeatReward) gained.push(this.grantReward(def.repeatReward));
    if (def.heal) {
      const p = this.player;
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      gained.push('生命与魔力回满');
    }
    st.opened = true;
    if ((def.cooldownHours ?? 0) > 0) st.usedAbs = this.absTime() + (def.cooldownHours ?? 0);
    if (gained.length) {
      this.addToast(`${def.name}：${gained.join(' · ')}`, COLOR.gold);
      this.addFloater(x, y - 28, '收获', '#ffe89a');
      this.burst(x, y - 8, '#ffe89a', 14);
      this.audio.play('pickup');
    } else {
      this.audio.play('menu');
    }
    this.saveNow();
  }

  private nearestAnchorPos(onlyUncaptured: boolean): { x: number; y: number; label: string } | null {
    const p = this.player;
    let best: { x: number; y: number; label: string } | null = null;
    let bestD = Infinity;
    for (const def of STRONGHOLDS) {
      const st = this.strongholds[def.id]!;
      if (onlyUncaptured && st.captured) continue;
      if (!onlyUncaptured && !st.captured) continue;
      const pos = strongholdAnchorPos(def);
      const d = Math.hypot(pos.x - p.x, pos.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = { x: pos.x, y: pos.y, label: def.name };
      }
    }
    return best;
  }

  private questTargetPos(): { x: number; y: number; label: string } | null {
    const p = this.player;
    const caps = this.capturedStrongholds();
    const npcAt = (id: string, label: string): { x: number; y: number; label: string } | null => {
      const n = this.npcs.find((nn) => nn.id === id);
      return n ? { x: n.x, y: n.y, label } : null;
    };
    switch (this.quest.stage) {
      case ST.WAKE:
        return npcAt('mira', '米拉');
      case ST.GEAR: {
        // 缺什么指什么：剑 → 格伦；衣服 → 莉莉；火球 → 露娜；齐了 → 米拉
        if (!this.equipment.sword) return npcAt('geln', '铁匠·格伦');
        if (!this.hasAdventurerOutfit()) return npcAt('lily', '杂货商·莉莉');
        if (!this.flags.fireLearned) return npcAt('luna', '学徒·露娜');
        return npcAt('mira', '米拉');
      }
      case ST.REPORT:
        return npcAt('mira', '米拉');
      case ST.CLEAR: {
        let best: Monster | null = null;
        let bestD = Infinity;
        for (const m of this.monsters) {
          if (m.dead || m.role === 'tide') continue;
          const d = Math.hypot(m.x - p.x, m.y - p.y);
          if (d < bestD) {
            bestD = d;
            best = m;
          }
        }
        if (best) return { x: best.x, y: best.y, label: '魔物' };
        return { x: PLACES.pondShore.tx * TILE, y: PLACES.pondShore.tz * TILE, label: '月影池塘' };
      }
      case ST.DUNGEON_DOOR:
        return { x: PLACES.dungeonDoor.tx * TILE + 8, y: PLACES.dungeonDoor.tz * TILE + 8, label: '地牢入口' };
      case ST.AILA:
        return npcAt('aila', '艾拉');
      case ST.ANCHORS:
        return this.nearestAnchorPos(true);
      case ST.WATCH: {
        if (this.tide.active && this.tide.strongholdId) {
          const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[this.tide.strongholdId]);
          return { ...pos, label: '守夜' };
        }
        // 下一次夜潮最可能光顾的已占据点
        let pick: StrongholdId | null = null;
        for (const id of caps) {
          if (!pick || this.strongholds[id]!.lastTideAbs < this.strongholds[pick]!.lastTideAbs) pick = id;
        }
        if (pick) {
          const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[pick]);
          return { ...pos, label: '守夜' };
        }
        return this.nearestAnchorPos(true);
      }
      case ST.DUNGEON: {
        if (caps.length < 2) return this.nearestAnchorPos(true);
        if (this.flags.tidesDefended < 1) {
          let pick: StrongholdId | null = null;
          for (const id of caps) {
            if (!pick || this.strongholds[id]!.lastTideAbs < this.strongholds[pick]!.lastTideAbs) pick = id;
          }
          if (pick) {
            const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[pick]);
            return { ...pos, label: '守夜' };
          }
          return this.nearestAnchorPos(true);
        }
        return { x: PLACES.dungeonDoor.tx * TILE + 8, y: PLACES.dungeonDoor.tz * TILE + 8, label: '地牢深处' };
      }
      case ST.FINALE: {
        const west = { x: PLACES.edgeWest.tx * TILE, y: PLACES.edgeWest.tz * TILE };
        const north = { x: PLACES.edgeNorth.tx * TILE, y: PLACES.edgeNorth.tz * TILE };
        const pick = Math.hypot(west.x - p.x, west.y - p.y) <= Math.hypot(north.x - p.x, north.y - p.y) ? west : north;
        return { x: pick.x, y: pick.y, label: '世界边缘' };
      }
      default:
        return null;
    }
  }

  questView(): { title: string; lines: string[]; progress: string } {
    const s = this.quest.stage;
    const caps = this.capturedStrongholds().length;
    if (s === ST.WAKE) {
      return {
        title: '醒来于像素之中',
        lines: ['去西北边蓝顶的冒险者公会找米拉登记。', '只穿着冲锋衣，没剑、没魔法、没金币。'],
        progress: '主线 0 / 9',
      };
    }
    if (s === ST.GEAR) {
      const missing: string[] = [];
      if (!this.equipment.sword) missing.push('短剑→格伦（12 金）');
      if (!this.hasAdventurerOutfit()) missing.push('旧装→莉莉（8 金）');
      if (!this.flags.fireLearned) missing.push('火球→露娜（免费）');
      return {
        title: '置办行头',
        lines: missing.length ? [missing.slice(0, 2).join('\n'), missing[2] ?? ''] : ['行头齐了，回公会找米拉。'],
        progress: `主线 1 / 9 · 金币 ${this.items.coin}`,
      };
    }
    if (s === ST.REPORT) {
      return {
        title: '接清剿委托',
        lines: ['回冒险者公会找米拉，接「清剿魔物 3 只」。', '米拉会给你 1 瓶回复药试用品（按 H 喝）。'],
        progress: '主线 2 / 9',
      };
    }
    if (s === ST.CLEAR) {
      return {
        title: '清剿魔物',
        lines: ['镇北池塘有史莱姆，西北遗迹有哥布林。', 'J 挥剑 · K 火球 · H 喝药\n魔物 17 秒后刷新。'],
        progress: `魔物 ${this.quest.kills}/3 · 主线 3 / 9`,
      };
    }
    if (s === ST.DUNGEON_DOOR) {
      return {
        title: '调查腐朽地牢',
        lines: ['去东边森林深处，调查腐朽地牢入口。'],
        progress: '主线 4 / 9',
      };
    }
    if (s === ST.AILA) {
      return {
        title: '拜访觉醒者',
        lines: ['去西北遗迹，拜访觉醒者·艾拉。'],
        progress: '主线 5 / 9',
      };
    }
    if (s === ST.ANCHORS) {
      return {
        title: '落墨定稿',
        lines: [`清掉据点守卫，在墨锚处落墨（墨 ${this.items.ink}/${INK_CAPTURE_COST}）。`, `已占 ${caps}/4 · 需占至少 2 处据点。`],
        progress: `据点 ${caps}/4 · 主线 6 / 9`,
      };
    }
    if (s === ST.WATCH) {
      let line1 = '夜潮 21/23/01/03 时\n守在墨锚旁清完擦除团。';
      if (this.tide.active && this.tide.strongholdId) {
        const def = STRONGHOLD_BY_ID[this.tide.strongholdId];
        line1 = `去${def.name}\n清完擦除团，守住墨锚。`;
      }
      return {
        title: '守夜',
        lines: [line1, '无人守夜时稳定度 -1。'],
        progress: `据点 ${caps}/4 · 守夜 ${this.flags.tidesDefended}/1 · 7 / 9`,
      };
    }
    if (s === ST.DUNGEON) {
      if (caps < 2) {
        return {
          title: '地牢深处',
          lines: ['地牢封印需要 2 处已落墨据点——先去重新落墨。', `当前据点 ${caps}/4。`],
          progress: `据点 ${caps}/4 · 主线 8 / 9`,
        };
      }
      if (this.flags.tidesDefended < 1) {
        return {
          title: '地牢深处',
          lines: ['封印还差一次守夜——夜里清完擦除团。', `已占 ${caps}/4 · 守夜成功 ${this.flags.tidesDefended}/1。`],
          progress: `据点 ${caps}/4 · 主线 8 / 9`,
        };
      }
      return {
        title: '地牢深处',
        lines: ['去森林尽头的腐朽地牢，击败哥布林王。', `封印已解 · 守夜 ${this.flags.tidesDefended} 次。`],
        progress: `据点 ${caps}/4 · 主线 8 / 9`,
      };
    }
    if (s === ST.FINALE) {
      return {
        title: '第 0 笔',
        lines: ['去西或北边的世界裂隙，写下第 0 笔。', '旧卷轴背面写着「第 0 笔：把它画完。」'],
        progress: '第一页已收笔 · 9 / 9',
      };
    }
    return {
      title: '后日谈 · 把这页继续养着',
      lines: ['自由占点、守夜、刷怪。夜里仍有擦除潮。', '「下一页」还在画布之外等着。'],
      progress: `已占 ${caps}/4 · 守夜成功 ${this.flags.tidesDefended} · 失守 ${this.flags.strongholdsLost}`,
    };
  }

  private buildGuide(): QuestGuide | null {
    const target = this.questTargetPos();
    if (!target) return null;
    const p = this.player;
    const dx = target.x - p.x;
    const dy = target.y - p.y;
    if (Math.hypot(dx, dy) < 26) return null;
    const sx = target.x - this.viewX;
    const sy = target.y - this.viewY;
    const onScreen = sx >= 20 && sx <= this.viewW - (this.portrait ? 20 : 120)
      && sy >= (this.portrait ? this.viewH*.225 : 72) && sy <= this.viewH - (this.portrait ? 130 : 80);
    // 米拉头顶已经有惊叹号，竖屏不再叠画第二枚箭头。
    if (this.portrait && onScreen && (this.quest.stage===ST.WAKE || this.quest.stage===ST.REPORT)) return null;
    return {
      sx,
      sy,
      angle: Math.atan2(dy, dx),
      distTiles: Math.max(1, Math.round(Math.hypot(dx, dy) / TILE)),
      onScreen,
      color: '#ffd45a',
    };
  }

  private buildHud(): HudData {
    const p = this.player;
    const q = this.questView();
    const target = this.questTargetPos();
    const markers: UI.UiMarker[] = [
      { x: this.world.portal.x, y: this.world.portal.y, color: '#7fe7ff', size: 2, blink: true },
      { x: PLACES.dungeonDoor.tx * TILE + 8, y: PLACES.dungeonDoor.tz * TILE + 8, color: '#a06bff', size: 3 },
    ];
    for (const def of STRONGHOLDS) {
      const pos = strongholdAnchorPos(def);
      const st = this.strongholds[def.id]!;
      markers.push({ x: pos.x, y: pos.y, color: st.captured ? '#7fe7ff' : '#8a7fd0', size: st.captured ? 3 : 2 });
    }
    let defending = false;
    if (this.tide.active && this.tide.strongholdId) {
      const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[this.tide.strongholdId]);
      defending = pos.x >= this.cam.x && pos.x < this.cam.x + W && pos.y >= this.cam.y && pos.y < this.cam.y + H;
      markers.push({ x: pos.x, y: pos.y, color: '#ff5a6e', size: 4, blink: true });
    }
    // 已发现的沿路发现点（v1.4）：未领奖励金色、已领取灰紫
    for (const def of POIS) {
      const st = this.poiFound[def.id];
      if (!st?.found) continue;
      const done = st.opened && !((def.cooldownHours ?? 0) > 0);
      markers.push({ x: (def.tx + 0.5) * TILE, y: (def.tz + 0.5) * TILE, color: done ? '#8a86a0' : '#ffd45a', size: 2 });
    }
    if (this.side === 'shore' || this.side === 'hunt' || this.side === 'forge' || this.waitingForPond()) {
      const goal = this.side === 'forge' ? 'anvil' : 'pond';
      const point = this.interactables.find(it => it.id === goal);
      if (point) markers.push({ x: point.x, y: point.y + (this.side === 'hunt' ? 8 * TILE : 0), color: '#ff9acb', size: 3, blink: true });
    }
    if (target) markers.push({ x: target.x, y: target.y, color: '#ffd45a', size: 4, blink: true });
    const prompt = this.mode === 'play' && !defending ? this.currentPrompt() : null;
    const caps = this.capturedStrongholds();
    const nextIn = Math.max(0, (this.nextTideAbs - this.absTime()) * 14);
    const nh = Math.floor((((this.nextTideAbs % 24) + 24) % 24) + 0.0001);
    const nextLabel = `${String(nh).padStart(2, '0')}:00`;
    let tideLine = `下一夜潮 ${nextLabel} · ${Math.ceil(nextIn)}秒`;
    let tideAlert = false;
    let strongholdLine = '暂无据点 · 落墨定稿可定住一方';
    if (this.tide.active && this.tide.strongholdId) {
      const def = STRONGHOLD_BY_ID[this.tide.strongholdId];
      const st = this.strongholds[this.tide.strongholdId]!;
      const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
      tideAlert = true;
      tideLine = `夜潮！${def.name} · ${Math.ceil(this.tide.timeLeft)}秒`;
      strongholdLine = `擦除团剩 ${this.tide.waveLeft} 只 · 稳定 ${st.stability}/${maxStab}`;
    } else if (caps.length > 0) {
      let pick = caps[0]!;
      for (const id of caps) {
        const a = this.strongholds[id]!;
        const b = this.strongholds[pick]!;
        const ra = a.stability / STABILITY_MAX[a.anchorLevel as 1 | 2];
        const rb = b.stability / STABILITY_MAX[b.anchorLevel as 1 | 2];
        if (ra < rb || (ra === rb && a.lastTideAbs < b.lastTideAbs)) pick = id;
      }
      const st = this.strongholds[pick]!;
      strongholdLine = `${STRONGHOLD_BY_ID[pick].name} 稳定 ${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]}`;
    }
    return {
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      mp: Math.floor(p.mp),
      maxMp: p.maxMp,
      exp: p.exp,
      expNext: p.expNext,
      level: p.level,
      clockLabel: this.clockLabel(),
      regionName: this.regionName(),
      sideGoal: tideAlert || this.side === 'lit' || this.side === 'engraved' ? '' : this.sideGoal(),
      questTitle: q.title,
      questLines: q.lines,
      questProgress: q.progress,
      herbs: this.items.herb,
      prompt,
      minimap: this.world.miniCanvas,
      playerX: p.x,
      playerY: p.y,
      worldSize: WORLD,
      markers,
      showKeybar: this.mode === 'play' && !this.input.touchMode,
      keybarAlpha: Math.min(1, this.hintBarT / 0.5),
      guide: this.mode === 'play' && !defending && this.bannerT <= 0.1 ? this.buildGuide() : null,
      ink: this.items.ink,
      captured: caps.length,
      strongholdTotal: STRONGHOLDS.length,
      territoryLine: `据点 ${caps.length}/${STRONGHOLDS.length} · 墨 ${this.items.ink} · 守夜 ${this.flags.tidesDefended}`,
      tideLine,
      tideAlert,
      defending,
      strongholdLine,
      exploredRows: this.exploredRows,
      exploreGrid: EXPLORE_GRID,
      discoveryLine: `发现 ${this.foundPoiCount()}/${POI_TOTAL} · 区域 ${this.seenRegions.length}/${REGION_NAMES.length}`,
      touch: this.input.touchMode,
      skillSlots: this.skillSlots.slice(0, 3).map((id, i) => {
        const def = ACTIVE_SKILL_BY_ID[id];
        return {
          id,
          key: SKILL_SLOT_LABELS[i] ?? String(i + 1),
          name: def.name,
          short: def.short,
          icon: def.icon,
          mp: def.mp,
          cd: p.skillCd[id] ?? 0,
          cdMax: this.skillCooldown(id),
          locked: !this.activeSkillUnlocked(id),
          color: def.color,
        };
      }),
      weaponName: this.weaponDef()?.name ?? '未持武器',
      comboStage: p.attackT > 0 ? p.attackStage : p.comboT > 0 ? (p.comboNext + 2) % 3 : -1,
      comboActive: p.attackT > 0 || p.comboT > 0,
      lockName: this.lockTarget && !this.lockTarget.dead ? this.lockTarget.name : null,
    };
  }

  private currentPrompt(): string | null {
    const it = this.findInteractable();
    if (!it) return null;
    const tag = this.input.touchMode ? '' : '[E] ';
    if (it.kind === 'npc') return `${tag}与 ${it.label} 交谈`;
    if (it.kind === 'herb') return `${tag}采集 ${it.label}`;
    if (it.kind === 'anchor') {
      const id = it.strongholdId as StrongholdId;
      const def = STRONGHOLD_BY_ID[id];
      const st = this.strongholds[id]!;
      if (this.quest.stage < RECAPTURE_STAGE) return `${tag}调查 墨锚·${def.name}`;
      if (st.captured) return `${tag}查看墨锚 · ${def.name}`;
      const guards = this.monsters.filter((m) => !m.dead && m.role === 'guard' && m.strongholdId === id).length;
      if (guards > 0) return `${tag}墨锚·${def.name}（守卫 ${guards}）`;
      return `${tag}落墨定稿·${def.name}（墨 ${this.items.ink}/${INK_CAPTURE_COST}）`;
    }
    if (it.id === 'pond' && this.side === 'shore') return tag + '寻找小芦的名钉';
    if (it.id.startsWith('poi_')) {
      const def = POI_BY_ID[it.id.slice(4)];
      return `${tag}${def?.verb ?? '调查'} ${it.label}`;
    }
    return `${tag}调查 ${it.label}`;
  }

  private skillRow(
    key: SkillKey,
    name: string,
    icon: number,
    cost: string,
    desc: string,
    extra: { id?: string; kind?: 'basic' | 'active' | 'passive'; equippedSlot?: number } = {}
  ): InventoryView['skills'][number] {
    const rank = this.skills[key];
    const locked = !this.skillUnlocked(key);
    return {
      name,
      icon,
      cost,
      desc,
      locked,
      rank,
      maxRank: SKILL_MAX_RANK,
      canUpgrade: !locked && this.skillPoints > 0 && rank < SKILL_MAX_RANK,
      ...extra,
    };
  }

  private buildInventory(): InventoryView {
    const p = this.player;
    const outfitId = this.currentOutfit();
    const outfitDef = OUTFIT_BY_ID[outfitId];
    const weapon = this.weaponDef();
    const allItems = [
      { name: '回复药水', icon: 6, count: this.items.potion, desc: 'H 饮用 · 恢复 40 生命' },
      { name: '金币', icon: 3, count: this.items.coin, desc: '通用货币 · 置办行头 / 行商买药水' },
      { name: '墨', icon: 100, count: this.items.ink, desc: '落墨 / 加固 / 委托与守夜所得' },
      ...(this.hasAdventurerOutfit()
        ? [outfitId === 'civil'
            ? { name: '旧冒险装（已收纳）', icon: 12, count: 1, desc: '可在装备页切换的时装' }
            : { name: '现代冲锋衣（已换下）', icon: 12, count: 1, desc: '青黑拼色 · 可在装备页切换' }]
        : []),
      { name: '月光草', icon: 7, count: this.items.herb, desc: `药园 · 炼药、双刃或卖${SELL_PRICES.herb}金` },
      { name: '史莱姆凝胶', icon: 8, count: this.items.gel, desc: `史莱姆 · 锻造、修锚或卖${SELL_PRICES.gel}金` },
      { name: '哥布林耳', icon: 9, count: this.items.ear, desc: `哥布林 · 铁剑、修锚或卖${SELL_PRICES.ear}金` },
      { name: '旧卷轴', icon: 10, count: this.items.scroll, desc: '按 R 阅读 · 第 0 笔的线索' },
      { name: '哥布林王冠', icon: 14, count: this.items.crown, desc: '击败哥布林王的证明' },
    ];
    const wardUnlocked = p.level >= 2;
    const wardBonus = (0.3 + this.skills.ward * 0.25).toFixed(2);
    const slotOf = (id: ActiveSkillId): number => this.skillSlots.indexOf(id);
    const activeRow = (id: ActiveSkillId, desc: string): InventoryView['skills'][number] => {
      const def = ACTIVE_SKILL_BY_ID[id];
      const slot = slotOf(id);
      const cost = slot >= 0 ? `槽${slot + 1} ${SKILL_SLOT_LABELS[slot]} · ${def.mp} MP` : `未装备 · ${def.mp} MP`;
      return this.skillRow(ACTIVE_SKILL_RANK_KEY[id], def.name, def.icon, cost, desc, {
        id,
        kind: 'active',
        equippedSlot: slot,
      });
    };
    const rankOf = (id: ActiveSkillId): number => this.skillRank(id);
    const skills: InventoryView['skills'] = [
      this.skillRow(
        'slash',
        '基础斩击',
        4,
        'J · 3 段连击',
        this.equipment.sword && weapon
          ? `${weapon.name} · 每段 ${this.swordDamage()} 基础伤害 · 第 3 段重击击退`
          : '未持剑 · 先在格伦处购置学徒短剑（12 金币）',
        { kind: 'basic', equippedSlot: -1 }
      ),
      activeRow(
        'fire',
        this.flags.fireLearned
          ? `命中 ${this.fireballDamage()} 伤害（每级 +2）· 自动追踪锁定目标 · 冷却 ${this.skillCooldown('fire').toFixed(1)}s`
          : '未学 · 去星辉魔法塔找露娜（免费）'
      ),
      activeRow(
        'rewrite',
        this.flags.rewriteUnlocked
          ? `屏障 ${this.rewriteBarrierDur().toFixed(1)}s 挡一次伤害 · 定身 ${this.rewriteStunDur().toFixed(1)}s · 冷却 ${this.skillCooldown('rewrite').toFixed(1)}s`
          : '在西北遗迹拜访觉醒者·艾拉后解锁'
      ),
      activeRow(
        'jump_slash',
        `短位移跃斩 · 落地 ${10 + (weapon?.atkBonus ?? 0) + Math.floor((p.level - 1) / 2) + rankOf('jump_slash') * 3} 伤害 · 击退/踉跄 · 冷却 ${this.skillCooldown('jump_slash').toFixed(1)}s`
      ),
      activeRow(
        'starlight',
        `护盾 ${1 + (rankOf('starlight') >= 2 ? 1 : 0)} 层挡伤害 · 震退 ${6 + rankOf('starlight') * 3} 伤害 · 冷却 ${this.skillCooldown('starlight').toFixed(1)}s`
      ),
      activeRow(
        'gust',
        `向目标方向疾冲（无敌）· 路径 ${5 + rankOf('gust') * 2} 伤害 · 冷却 ${this.skillCooldown('gust').toFixed(1)}s`
      ),
      activeRow(
        'crescent',
        `扇形范围 ${56 + rankOf('crescent') * 6}px 重斩 · ${11 + (weapon?.atkBonus ?? 0) + Math.floor((p.level - 1) / 2) + rankOf('crescent') * 4} 伤害 · 冷却 ${this.skillCooldown('crescent').toFixed(1)}s`
      ),
      this.skillRow(
        'ward',
        '星辉余韵',
        5,
        wardUnlocked ? '被动 · 已觉醒' : '觉醒 Lv.2 解锁',
        wardUnlocked ? `受击无敌 +${wardBonus}s（每点 +0.25s）` : '觉醒度 Lv.2 解锁（受击无敌 +0.3s）',
        { kind: 'passive', equippedSlot: -1 }
      ),
      this.skillRow(
        'step',
        '疾风步·轻身',
        11,
        'Shift · 无消耗',
        `移动/疾行 +${Math.round((55 + this.skills.step * 6))}%（每点 +6%）`,
        { kind: 'passive', equippedSlot: -1 }
      ),
    ];
    const next = this.nextWeapon();
    const readHint =
      this.panelTab === 0 && this.items.scroll > 0
        ? this.input.touchMode
          ? '旧卷轴：点击此提示条展开阅读（无消耗）'
          : '旧卷轴：按 R 展开阅读（第 0 笔的线索 · 无消耗）'
        : this.panelTab === 0
          ? '行商可买卖药水与素材 · 墨用于落墨定稿与加固墨锚'
          : null;
    return {
      tab: this.panelTab,
      items: allItems.filter((it) => it.count > 0),
      skills,
      equips: [
        {
          slot: '武器',
          name: weapon ? `${weapon.name}  →  ${next.name} · ${this.ownedWeapons.includes(next.id) ? '切换' : next.price + ' 金购入'}` : '未持武器',
          icon: weapon?.icon ?? 4,
          desc: weapon
            ? `攻 ${weapon.atkBonus}→${next.atkBonus}   速 ${weapon.speed}→${next.speed}   暴 ${Math.round(weapon.crit * 100)}→${Math.round(next.crit * 100)}%`
            : '未购置 · 铁匠铺格伦 12 金币（买后才能按 J）',
          equipped: !!weapon,
        },
        {
          slot: '时装',
          name: outfitDef.name,
          icon: 12,
          desc: outfitDef.desc,
          equipped: true,
        },
        {
          slot: '饰品',
          name: '星辉护符',
          icon: 13,
          desc: this.equipment.amulet ? `魔力自然恢复 +0.4/秒（合计 ${this.mpRegenRate().toFixed(1)}/秒）` : this.side === 'lit' ? '渡灯已点亮 · 此路未获护符' : '池岸支线 · 守住刻名碑',
          equipped: this.equipment.amulet,
        },
        {
          slot: '靴子',
          name: '旅人靴',
          icon: 11,
          desc: this.equipment.boots ? '移动与疾行速度 +10%' : this.side === 'engraved' ? '石碑已刻名 · 此路未获旅人靴' : '池岸支线 · 守住引路灯',
          equipped: this.equipment.boots,
        },
        {
          slot: outfitId === 'adventurer' ? '已换下' : this.hasAdventurerOutfit() ? '已收纳' : '未获得',
          name: outfitId === 'adventurer' ? '现代冲锋衣（已换下）' : this.hasAdventurerOutfit() ? '旧冒险装（已收纳）' : '旧冒险装（未获得）',
          icon: 12,
          desc: this.hasAdventurerOutfit()
            ? '可在装备页切换时装（地图小人 / 头像 / 立绘同步）'
            : '杂货商莉莉 8 金币（换上后可自由切换）',
          equipped: false,
        },
      ],
      stats: [
        { label: '觉醒度', value: `Lv.${p.level}` },
        { label: '挥斩伤害', value: weapon ? String(this.swordDamage()) : '未持剑' },
        { label: '魔力恢复', value: `${this.mpRegenRate().toFixed(1)} / 秒` },
        { label: '累计击杀', value: String(this.quest.totalKills) },
      ],
      readHint,
      skillPoints: this.skillPoints,
      skillSel: this.skillSel,
      skillMsg: this.panelMsg,
      touch: this.input.touchMode,
      skillSlots: [...this.skillSlots],
      hero: {
        level: p.level,
        hp: Math.ceil(p.hp),
        maxHp: p.maxHp,
        mp: Math.floor(p.mp),
        maxMp: p.maxMp,
        swordDmg: this.swordDamage(),
        fireDmg: this.fireballDamage(),
        kills: this.quest.totalKills,
        ink: this.items.ink,
        captured: this.capturedStrongholds().length,
        skillPoints: this.skillPoints,
        outfit: outfitId !== 'civil',
        outfitName: outfitDef.name,
        actor: this.heroCell(),
      },
    };
  }

  // 地图按设备比例扩展视野，菜单保留原设计宽高与点击坐标。
  private portrait = false;
  private viewW: number = W;
  private viewH: number = H;
  private hudTop = 0;
  private screenH: number = H;
  private viewX = 0;
  private viewY = 0;

  setRenderScale(scale: number, portrait = false, top = 0): void {
    this.renderScale = scale;
    this.portrait = portrait;
    this.hudTop = top;
    this.screenH = portrait ? this.ctx.canvas.height / scale : H;
    this.input.panelOffset = (this.screenH - H) / 2;
  }

  private panelTransform(): void {
    const k = this.renderScale;
    this.ctx.setTransform(k, 0, 0, k, 0, this.input.panelOffset * k);
  }

  private worldTransform(width = WORLD, height = WORLD): void {
    const shake = this.shakeOffset();
    const k = this.renderScale;
    this.viewW = this.portrait ? Math.max(240, Math.min(360, 570 * W / this.screenH)) : W;
    this.viewH = this.viewW * this.screenH / W;
    const zoom = k * W / this.viewW;
    const axis = (base: number, player: number, span: number, original: number, bound: number, offset: number) => {
      if (!this.portrait) return Math.round((base + offset) * k) / k;
      // 保留跟随镜头的缓动，靠近边界时根据实际视野重新限位。
      const follow = player - original / 2;
      const focus = follow <= 0 || follow >= bound-original ? player : base + original/2;
      const edge = bound - span;
      const origin = edge < 0 ? edge/2 : Math.min(edge, Math.max(0, focus - span/2 + offset));
      return Math.round(origin * zoom) / zoom;
    };
    this.viewX = axis(this.cam.x, this.player.x, this.viewW, W, width, shake.x);
    this.viewY = axis(this.cam.y, this.player.y, this.viewH, H, height, shake.y);
    this.ctx.setTransform(zoom,0,0,zoom,0,0);
  }

  private hudTransform(): void {
    const k = this.renderScale;
    this.ctx.setTransform(k,0,0,k,0,this.hudTop*k);
  }

  // ---------- 渲染 ----------
  render(): void {
    this.drawFrame();
    if (this.saveFailed) {
      this.ctx.fillStyle = '#521c36';
      this.ctx.fillRect(116, 0, 248, 20);
      UI.drawText(this.ctx, '保存失败 · 请检查存储空间，再离开游戏', W / 2, 4, 11, '#fff2ce', 'center', 700);
    }
  }

  private drawFrame(): void {
    const ctx = this.ctx;
    if (this.portrait && ['slots','ending','title','prologue'].includes(this.mode)) {
      ctx.resetTransform();
      ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
    }
    this.panelTransform();
    ctx.imageSmoothingEnabled = false;
    if (this.mode === 'title') {
      UI.drawTitleScreen(ctx, this.assets, this.time, this.input.touchMode, this.titleView());
      return;
    }
    if (this.mode === 'slots') {
      if (!this.portrait) UI.drawTitleScreen(ctx, this.assets, this.time, this.input.touchMode, this.titleView());
      drawSlotsPanel(ctx, this.assets, this.slotsView(), this.time);
      return;
    }
    if (this.mode === 'prologue') {
      if (this.prologue) this.prologue.render(ctx, this.assets, this.input.touchMode, this.screenH);
      if (this.fadeIn > 0) UI.drawFade(ctx, Math.min(1, this.fadeIn));
      return;
    }
    if (this.mode === 'ending') {
      const view: EndingView = {
        level: this.player.level,
        captured: this.capturedStrongholds().length,
        totalKills: this.quest.totalKills,
        tidesDefended: this.flags.tidesDefended,
        tidesFailed: this.flags.tidesFailed,
        playTime: formatPlayTime(this.playTime),
        sel: this.endingSel,
        touch: this.input.touchMode,
      };
      drawEndingScreen(ctx, this.assets, view, this.time);
      return;
    }
    if (this.inDungeon) {
      this.renderDungeon(ctx);
      return;
    }
    this.worldTransform();
    const camX = this.viewX, camY = this.viewY;

    // 静态世界（3× HD 分块预渲染，按需绘制可见块）
    this.world.drawStatic(ctx, camX, camY, this.viewW, this.viewH);
    this.world.drawMotion(ctx, camX, camY, this.time, this.lowDetail, this.viewW, this.viewH);
    this.renderHerbMarkers(ctx, camX, camY);
    this.renderDepthEntities(ctx, camX, camY);
    this.renderSlash(ctx, camX, camY);
    this.renderLockOn(ctx, camX, camY);
    this.renderRespawnFx(ctx, camX, camY);
    this.renderPickups(ctx, camX, camY);
    this.renderProjectiles(ctx, camX, camY);
    this.renderParticles(ctx, camX, camY);
    this.renderNight(ctx, camX, camY);
    this.renderFinaleOmen(ctx, camX, camY);
    this.renderFloaters(ctx, camX, camY);
    const hud = this.buildHud();
    if (!hud.defending) {
      this.renderThought(ctx, camX, camY);
      this.renderLandmarks(ctx, camX, camY);
    }
    if (this.reviveFxT > 0) this.renderReviveFx(ctx, camX, camY);
    if (hud.guide && this.portrait) UI.drawQuestGuide(ctx, hud.guide, this.time, this.viewW, this.viewH);
    this.panelTransform();
    if (!hud.defending && this.bannerT > 0 && this.mode === 'play') {
      if(this.portrait){
        this.hudTransform();
        ctx.translate(0,Math.max(42,this.screenH*.23-this.hudTop-74));
      }
      UI.drawBanner(ctx, this.assets, {
        title: this.bannerTitle,
        sub: this.bannerSub,
        alpha: Math.min(1, this.bannerT * 2),
      });
    }
    this.panelTransform();
    if (this.glitchT > 0) UI.drawGlitch(ctx, Math.min(1, this.glitchT) * 0.9, this.time);

    // UI
    if (hud.guide && !this.portrait) UI.drawQuestGuide(ctx, hud.guide, this.time);
    this.hudTransform();
    UI.drawHud(ctx, this.assets, hud, this.time, this.portrait ? this.screenH*.60-this.hudTop : undefined);
    if(this.portrait)ctx.translate(0,this.screenH*.73-this.hudTop-218);
    UI.drawToasts(ctx, this.toasts, this.portrait || hud.defending);
    this.panelTransform();
    if (this.mode === 'dialogue' && this.dialogue) {
      if (this.cutsceneFlash) {
        drawModernInset(ctx, 100, 54, 280, 128, this.time);
        UI.drawGlitch(ctx, 0.45, this.time * 2);
      }
      UI.drawDialogue(ctx, this.assets, this.dialogue, this.time, this.input.touchMode);
    }
    if (this.mode === 'panel') UI.drawInventoryPanel(ctx, this.assets, this.buildInventory(), this.time);
    if (this.mode === 'forge') UI.drawForge(ctx, this.assets, this.forgeView());
    if (this.mode === 'shop') UI.drawShopPanel(ctx, this.assets, this.buildShopView(), this.time);
    if (this.mode === 'anchor') drawAnchorPanel(ctx, this.assets, this.anchorView(), this.time);
    if (this.mode === 'pause') this.renderPause(ctx);
    if (this.mode === 'help') UI.drawHelpOverlay(ctx, this.assets, this.input.touchMode);
    if (this.mode === 'dead') UI.drawDeadOverlay(ctx, this.assets, this.deathT);
    if (this.fadeIn > 0) UI.drawFade(ctx, Math.min(1, this.fadeIn));
  }

  private renderPause(ctx: CanvasRenderingContext2D): void {
    const pause: PauseView = {
      sel: this.pauseSel,
      clockLabel: this.clockLabel(),
      regionName: this.inDungeon ? '腐朽地牢' : this.regionName(),
      audioOn: this.audio.isEnabled,
      confirm: this.pauseConfirm,
      saveFailed: this.saveFailed,
      touch: this.input.touchMode,
    };
    UI.drawPauseMenu(ctx, this.assets, pause, this.time);
  }

  private buildShopView(): ShopView {
    const lines: Record<string, string> = {
      balo: '「用金币来换，童叟无欺！」',
      lily: '「药水管够，素材按个儿收！」',
    };
    const names: Record<string, string> = { balo: '行商·巴洛', lily: '杂货商·莉莉' };
    return {
      npcName: names[this.shopNpc] ?? '行商',
      line: lines[this.shopNpc] ?? '「来看看有什么需要的吧。」',
      coin: this.items.coin,
      potion: this.items.potion,
      gel: this.items.gel,
      ear: this.items.ear,
      herb: this.items.herb,
      msg: this.shopMsg,
      touch: this.input.touchMode,
    };
  }

  // ---------- 地牢渲染 ----------
  private renderDungeon(ctx: CanvasRenderingContext2D): void {
    const d = this.dungeon;
    if (!d) {
      ctx.fillStyle = '#05060d';
      ctx.fillRect(0, 0, W, H);
      return;
    }
    this.worldTransform(d.data.width, d.data.height);
    const camX = this.viewX, camY = this.viewY;
    if (this.portrait) {
      // 地牢仅有 320 格像素高，边界外延续暗色砖墙，保持战斗视距。
      ctx.fillStyle = '#101025';
      ctx.fillRect(0,0,this.viewW,this.viewH);
      ctx.fillStyle = '#191932';
      for (let row = Math.floor(camY/12); row*12 < camY+this.viewH; row++) {
        if (row >= 0 && row*12+12 <= d.data.height) continue;
        for (let x=-(camX%24)-24; x<this.viewW; x+=24)
          ctx.fillRect(x+(row&1)*12, row*12-camY, 23,11);
      }
    }
    ctx.drawImage(d.data.staticCanvas, -camX, -camY);
    ctx.fillStyle = 'rgba(4,6,18,0.34)';
    ctx.fillRect(0, 0, this.viewW, this.viewH);
    ctx.globalCompositeOperation = 'lighter';
    for (const l of d.data.lamps) {
      const lx = l.x - camX;
      const ly = l.y - camY;
      if (lx < -l.r || ly < -l.r || lx > this.viewW + l.r || ly > this.viewH + l.r) continue;
      const flick = 0.86 + 0.14 * Math.sin(this.time * 9 + l.x * 0.13);
      const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, l.r);
      const [cr, cg, cb] = l.color;
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${(0.34 * l.intensity * flick).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${cr},${cg},${cb},${(0.13 * l.intensity * flick).toFixed(3)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(lx - l.r, ly - l.r, l.r * 2, l.r * 2);
    }
    {
      const px = Math.round(this.player.x - camX);
      const py = Math.round(this.player.y - camY - 12);
      const g = ctx.createRadialGradient(px, py, 1, px, py, 36);
      g.addColorStop(0, 'rgba(120,225,255,0.2)');
      g.addColorStop(1, 'rgba(100,180,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 36, py - 36, 72, 72);
    }
    ctx.globalCompositeOperation = 'source-over';

    // Boss 蓄力预警
    if (d.boss && !d.boss.dead && (d.boss.bossTelegraph ?? 0) > 0) {
      const b = d.boss;
      const bx = b.x - camX;
      const by = b.y - camY;
      const ph = b.bossPhase ?? 1;
      const pulse = 0.3 + 0.22 * Math.sin(this.time * 20);
      if (b.bossMove === 'slam') {
        const r = ph >= 3 ? 50 : 44;
        ctx.fillStyle = `rgba(255,80,80,${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(bx, by, r, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,170,120,0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (b.bossMove === 'volley') {
        ctx.strokeStyle = `rgba(255,122,217,${(0.45 + pulse).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(bx, by, 32 + pulse * 24, 24 + pulse * 16, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.bossMove === 'charge') {
        const cxm = b.x + (b.bossChargeX ?? 0) * 0.42 - camX;
        const cym = b.y + (b.bossChargeY ?? 0) * 0.42 - camY;
        ctx.strokeStyle = `rgba(255,150,90,${(0.4 + pulse).toFixed(2)})`;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(cxm, cym);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,190,120,0.85)';
        ctx.fillRect(Math.round(cxm) - 4, Math.round(cym) - 4, 8, 8);
      }
    }
    // 像素改写屏障（玩家周围方格）
    if (this.player.barrierT > 0) {
      const sx = Math.round(this.player.x - camX);
      const sy = Math.round(this.player.y - camY);
      const blink = 0.5 + 0.35 * Math.sin(this.time * 12);
      ctx.strokeStyle = `rgba(201,184,255,${blink.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(sx - 15.5, sy - 43.5, 31, 45);
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(127,231,255,${(blink * 0.12).toFixed(2)})`;
      ctx.fillRect(sx - 14, sy - 42, 28, 42);
    }

    // 深度排序实体
    type Drawable = { y: number; draw: () => void };
    const list: Drawable[] = [];
    for (const m of d.monsters) {
      if (m.dead) continue;
      list.push({
        y: m.y,
        draw: () => {
          drawMonsterSprite(ctx, this.assets.sprites, m, { width:this.viewW, height:this.viewH, time: this.time, camX, camY, night: 0.25 });
          if (m.kind !== 'goblin_king' && m.hp < m.maxHp) {
            const sx = Math.round(m.x - camX) - 11;
            const sy = Math.round(m.y - camY) - 38;
            ctx.fillStyle = 'rgba(8,9,20,0.85)';
            ctx.fillRect(sx - 1, sy - 1, 24, 5);
            ctx.fillStyle = '#4a1f26';
            ctx.fillRect(sx, sy, 22, 3);
            ctx.fillStyle = m.role === 'summon' ? '#ff9a6a' : '#ff6b6b';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 3);
          }
        },
      });
    }
    list.push({
      y: this.player.y,
      draw: () => this.drawHeroSprite(ctx, camX, camY),
    });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.draw();
    this.renderSlash(ctx, camX, camY);
    this.renderLockOn(ctx, camX, camY);
    this.renderPickups(ctx, camX, camY);
    this.renderProjectiles(ctx, camX, camY);
    this.renderParticles(ctx, camX, camY);
    this.renderFloaters(ctx, camX, camY);
    this.panelTransform();
    if (this.glitchT > 0) UI.drawGlitch(ctx, Math.min(1, this.glitchT) * 0.9, this.time);

    const boss = d.boss && !d.boss.dead && d.boss.bossActive ? d.boss : null;
    const hud: DungeonHudView = {
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      mp: Math.floor(this.player.mp),
      maxMp: this.player.maxMp,
      exp: this.player.exp,
      expNext: this.player.expNext,
      level: this.player.level,
      regionName: '腐朽地牢',
      roomName: d.data.roomAt(this.player.x, this.player.y),
      prompt: this.mode === 'play' && this.dungeonExitPrompt() ? (this.input.touchMode ? '点击「交互」离开地牢' : '[E] 离开地牢') : null,
      showKeybar: this.mode === 'play' && !this.input.touchMode,
      keybarAlpha: Math.min(1, this.hintBarT / 0.5),
      boss: boss ? { name: '哥布林王', hp: boss.hp, maxHp: boss.maxHp, phase: boss.bossPhase ?? 1 } : null,
      touch: this.input.touchMode,
      skillSlots: this.skillSlots.slice(0, 3).map((id, i) => {
        const def = ACTIVE_SKILL_BY_ID[id];
        return {
          id,
          key: SKILL_SLOT_LABELS[i] ?? String(i + 1),
          name: def.name,
          short: def.short,
          icon: def.icon,
          mp: def.mp,
          cd: this.player.skillCd[id] ?? 0,
          cdMax: this.skillCooldown(id),
          locked: !this.activeSkillUnlocked(id),
          color: def.color,
        };
      }),
      weaponName: this.weaponDef()?.name ?? '未持武器',
      comboStage: this.player.attackT > 0 ? this.player.attackStage : this.player.comboT > 0 ? (this.player.comboNext + 2) % 3 : -1,
      comboActive: this.player.attackT > 0 || this.player.comboT > 0,
    };
    this.hudTransform();
    drawDungeonHud(ctx, this.assets, hud, this.time, this.portrait ? this.screenH*.60-this.hudTop : undefined);
    UI.drawToasts(ctx, this.toasts, !!boss);
    this.panelTransform();
    if (this.mode === 'dialogue' && this.dialogue) UI.drawDialogue(ctx, this.assets, this.dialogue, this.time, this.input.touchMode);
    if (this.mode === 'panel') UI.drawInventoryPanel(ctx, this.assets, this.buildInventory(), this.time);
    if (this.mode === 'pause') this.renderPause(ctx);
    if (this.mode === 'help') UI.drawHelpOverlay(ctx, this.assets, this.input.touchMode);
    if (this.mode === 'dead') drawDungeonDeadOverlay(ctx, this.assets, this.deathT);
    if (this.fadeIn > 0) UI.drawFade(ctx, Math.min(1, this.fadeIn));
  }

  // ---------- 主世界渲染辅助 ----------
  /** 据点墨锚（未落墨：灰紫；已落墨：墨蓝发光；加固：金环；夜潮：红圈警示） */
  private renderStrongholdAnchors(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const p = this.player;
    for (const def of STRONGHOLDS) {
      const pos = strongholdAnchorPos(def);
      const sx = Math.round(pos.x - camX);
      const sy = Math.round(pos.y - camY);
      if (sx < -44 || sy < -70 || sx > this.viewW + 44 || sy > this.viewH + 70) continue;
      const st = this.strongholds[def.id]!;
      const cap = st.captured;
      const lv2 = st.anchorLevel >= 2;
      const activeTide = this.tide.active && this.tide.strongholdId === def.id;
      if (def.id === 'pond') this.drawFerry(ctx, sx, sy);
      ctx.fillStyle = 'rgba(4,6,16,0.4)';
      ctx.fillRect(sx - 14, sy + 1, 28, 6);
      ctx.fillStyle = '#3a3550';
      ctx.fillRect(sx - 13, sy - 4, 26, 8);
      ctx.fillStyle = '#5c567e';
      ctx.fillRect(sx - 11, sy - 8, 22, 6);
      ctx.fillStyle = '#8a84b0';
      ctx.fillRect(sx - 11, sy - 8, 22, 2);
      ctx.fillStyle = cap ? 'rgba(127,231,255,0.85)' : 'rgba(150,130,190,0.45)';
      ctx.fillRect(sx - 9, sy - 2, 4, 2);
      ctx.fillRect(sx + 5, sy - 2, 4, 2);
      ctx.fillRect(sx - 2, sy - 6, 4, 2);
      ctx.fillStyle = cap ? '#3b4a8c' : '#4a4568';
      ctx.fillRect(sx - 5, sy - 26, 10, 18);
      ctx.fillStyle = cap ? '#7fa0e8' : '#6a6490';
      ctx.fillRect(sx - 5, sy - 26, 3, 18);
      const bob = Math.round(Math.sin(this.time * 2.4 + def.tx) * 1.6);
      const oy = sy - 36 + bob;
      if (cap) {
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 3 + def.tx);
        ctx.fillStyle = `rgba(127,231,255,${(0.2 * pulse).toFixed(2)})`;
        ctx.fillRect(sx - 14, oy - 10, 28, 26);
        ctx.fillStyle = '#1b1f4a';
        ctx.fillRect(sx - 4, oy - 6, 8, 4);
        ctx.fillRect(sx - 6, oy - 2, 12, 8);
        ctx.fillRect(sx - 4, oy + 6, 8, 4);
        ctx.fillRect(sx - 2, oy + 10, 4, 2);
        ctx.fillStyle = '#4a58c8';
        ctx.fillRect(sx - 4, oy - 2, 5, 4);
        ctx.fillStyle = '#9be6ff';
        ctx.fillRect(sx - 3, oy - 2, 3, 2);
        ctx.fillRect(sx - 1, oy - 4, 2, 2);
        ctx.fillStyle = '#e8fdff';
        ctx.fillRect(sx - 3, oy - 2, 1, 1);
        for (let i = 0; i < 3; i++) {
          const ph = (this.time * 0.5 + i * 0.33 + def.tz * 0.1) % 1;
          ctx.fillStyle = `rgba(255,236,160,${(0.8 * (1 - ph)).toFixed(2)})`;
          ctx.fillRect(sx - 10 + i * 9 + Math.round(Math.sin(this.time * 2 + i) * 3), oy - 10 - Math.round(ph * 16), 2, 2);
        }
      } else {
        ctx.fillStyle = 'rgba(10,11,26,0.8)';
        ctx.fillRect(sx - 5, oy - 5, 10, 4);
        ctx.fillRect(sx - 6, oy - 1, 12, 7);
        ctx.fillRect(sx - 3, oy + 6, 6, 3);
        ctx.fillStyle = '#6a6490';
        ctx.fillRect(sx - 3, oy, 4, 3);
        ctx.fillStyle = 'rgba(255,122,217,0.55)';
        ctx.fillRect(sx + 2, oy + 2, 2, 2);
      }
      if (cap && lv2) {
        ctx.fillStyle = '#f0c75a';
        ctx.fillRect(sx - 12, sy - 26, 3, 18);
        ctx.fillRect(sx + 9, sy - 26, 3, 18);
        ctx.fillRect(sx - 12, sy - 28, 24, 3);
        ctx.fillStyle = '#fff2b0';
        ctx.fillRect(sx - 12, sy - 28, 8, 1);
      }
      if (activeTide) {
        const rp = 0.5 + 0.5 * Math.sin(this.time * 7);
        ctx.strokeStyle = `rgba(255,90,110,${(0.55 + 0.4 * rp).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx, sy - 2, 26 + rp * 6, 14 + rp * 4, 0, 0, Math.PI * 2);
        ctx.stroke();
        UI.drawText(ctx, '!', sx, sy - 58, 14, '#ff8a8a', 'center', 800);
      }
      if (!activeTide && Math.hypot(p.x - pos.x, p.y - pos.y) < 78 &&
        !this.npcs.some(n => Math.abs(n.x - pos.x) < 70 && Math.abs(n.y - pos.y + 40) < 24) &&
        !this.monsters.some(m => !m.dead && Math.abs(m.x - pos.x) < 70 && Math.abs(m.y - pos.y + 40) < 22)) {
        const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
        const label = cap ? `稳定 ${st.stability}/${maxStab}${lv2 ? ' · 加固' : ''}` : `${def.name} · 未落墨`;
        UI.drawText(ctx, label, sx, sy - 60, 10, cap ? '#dff6ff' : '#ffe0b0', 'center', 700);
      }
    }
  }

  /** 魔物 17 秒重生的「一格一格拼合」动画 */
  private renderRespawnFx(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const m of this.monsters) {
      if (!m.dead || m.respawnT === Infinity || m.respawnT > 1.15 || m.respawnT <= 0) continue;
      if (m.kind !== 'slime' && m.kind !== 'goblin') continue;
      const sx = Math.round(m.homeX - camX);
      const sy = Math.round(m.homeY - camY);
      if (sx < -30 || sy < -50 || sx > this.viewW + 30 || sy > this.viewH + 50) continue;
      const p = Math.max(0, Math.min(1, 1 - m.respawnT / 1.15));
      if (!this.fxCanvas) {
        this.fxCanvas = document.createElement('canvas');
        this.fxCanvas.width = 24;
        this.fxCanvas.height = 32;
      }
      const fctx = this.fxCanvas.getContext('2d')!;
      fctx.clearRect(0, 0, 24, 32);
      fctx.imageSmoothingEnabled = false;
      fctx.drawImage(this.assets.sprites[m.kind], 4 * 24, 0, 24, 32, 0, 0, 24, 32);
      const dx = sx - 12;
      const dy = sy - 28;
      const seed = Math.abs(Math.floor(m.homeX + m.homeY)) % 23;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 6; c++) {
          const order = ((c * 7 + r * 13 + seed) % 23) / 23;
          if (order <= p) ctx.drawImage(this.fxCanvas, c * 4, r * 4, 4, 4, dx + c * 4, dy + r * 4, 4, 4);
        }
      }
      ctx.fillStyle = `rgba(181,140,255,${(0.45 + 0.4 * Math.sin(this.time * 14)).toFixed(2)})`;
      ctx.fillRect(sx + ((Math.floor(this.time * 16) % 20) - 10), sy - 16, 2, 2);
      ctx.fillRect(sx - ((Math.floor(this.time * 11) % 16) - 8), sy - 24, 2, 2);
    }
  }

  private fxCanvas: HTMLCanvasElement | null = null;

  private renderReviveFx(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const sx = Math.round(this.player.x - camX);
    const sy = Math.round(this.player.y - camY);
    const prog = Math.min(1, 1 - this.reviveFxT / 1.3);
    for (let i = 0; i < 46; i++) {
      const order = ((i * 37) % 46) / 46;
      if (order > prog) continue;
      const col = i % 7;
      const row = Math.floor(i / 7);
      const px = sx - 14 + col * 4 + Math.round(((i * 13) % 5) - 2) * (1 - prog);
      const py = sy - 44 + row * 6 + Math.round(((i * 7) % 5) - 2) * (1 - prog);
      ctx.fillStyle = i % 3 === 0 ? '#7fe7ff' : i % 3 === 1 ? '#dff6ff' : '#b9d4ff';
      ctx.fillRect(px, py, 3, 3);
    }
  }

  private renderThought(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const th = this.thought;
    if (!th) return;
    const sx = Math.round(this.player.x - camX);
    const sy = Math.round(this.player.y - camY - 64);
    const tw = Math.min(320, this.viewW-16, UI.textWidth(ctx, th.text, 10, 700) + 24);
    const x = Math.max(8, Math.min(this.viewW - tw - 8, Math.round(sx - tw / 2)));
    const y = Math.max(114, sy);
    const a = Math.min(1, th.t / 0.4);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(10,11,26,0.9)';
    ctx.fillRect(x, y, tw, 22);
    ctx.fillStyle = 'rgba(192,214,255,0.8)';
    ctx.fillRect(x, y, tw, 1);
    ctx.fillRect(x, y + 21, tw, 1);
    ctx.fillStyle = 'rgba(10,11,26,0.9)';
    ctx.fillRect(sx - 2, y + 22, 5, 4);
    UI.drawText(ctx, th.text, x + tw / 2, y + 6, 10, '#e6f5ff', 'center', 700, false);
    ctx.globalAlpha = 1;
  }

  /** 第一页定稿后：喷泉旁浮起金色光点（世界不再重置的兆头） */
  private renderFinaleOmen(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    if (!this.flags.firstPageFinalized) return;
    const fx = PLACES.fountain.tx * TILE + 8 - camX;
    const fy = PLACES.fountain.tz * TILE + 8 - camY;
    if (fx < -50 || fy < -50 || fx > this.viewW + 50 || fy > this.viewH + 50) return;
    const pulse = 0.6 + 0.4 * Math.sin(this.time * 2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(fx, fy - 12, 2, fx, fy - 12, 64);
    g.addColorStop(0, `rgba(255,220,130,${(0.2 * pulse).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,220,130,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fx - 64, fy - 76, 128, 128);
    ctx.restore();
    for (let i = 0; i < 8; i++) {
      const ph = (this.time * 0.4 + i * 0.125) % 1;
      ctx.fillStyle = `rgba(255,232,154,${(0.85 * (1 - ph)).toFixed(2)})`;
      ctx.fillRect(fx - 26 + i * 7 + Math.round(Math.sin(this.time * 2 + i) * 4), fy - 24 - Math.round(ph * 30), 2, 2);
    }
  }

  /** H1：靠近关键地点时在场景中显示名称浮层（最靠近玩家的一个） */
  private renderLandmarks(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const p = this.player;
    let best: Landmark | null = null;
    let bestD = Infinity;
    for (const lm of this.landmarks) {
      const d = Math.hypot(lm.x - p.x, lm.y - p.y);
      if (d < lm.r && d < bestD) {
        best = lm;
        bestD = d;
      }
    }
    if (!best) return;
    if (STRONGHOLDS.some(def => {
      const pos = strongholdAnchorPos(def);
      return Math.hypot(pos.x - p.x, pos.y - p.y) < 78;
    })) return;
    if (best.name.startsWith('世界边缘') && this.quest.stage === ST.AILA) return;
    const sx = Math.round(best.x - camX);
    const sy = Math.round(best.y - camY - (best.name==='冒险者公会'?108:54) + Math.sin(this.time * 2.5) * 1.5);
    if (sx < -80 || sx > this.viewW + 80 || sy < 60 || sy > this.viewH - 50) return;
    const tw = UI.textWidth(ctx, best.name, 10, 700) + 16;
    const lx = Math.round(sx - tw / 2);
    ctx.fillStyle = 'rgba(10,11,26,0.86)';
    ctx.fillRect(lx, sy, tw, 17);
    ctx.fillStyle = 'rgba(240,199,90,0.75)';
    ctx.fillRect(lx, sy, tw, 1);
    ctx.fillRect(lx, sy + 16, tw, 1);
    UI.drawText(ctx, best.name, sx, sy + 3, 10, '#fff2c0', 'center', 700, false);
  }

  private drawFerry(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    if (this.side !== 'lit' && this.side !== 'engraved') return;
    const light = this.side === 'lit';
    const post = (dx: number, dy: number) => {
      const u = x + dx, v = y + dy;
      ctx.fillStyle = '#322536';
      ctx.fillRect(u - 5, v - 2, 10, 4);
      ctx.fillRect(u - 2, v - 26, 4, 26);
      ctx.fillStyle = '#a96a43';
      ctx.fillRect(u - 1, v - 24, 2, 23);
      ctx.fillStyle = '#51283c';
      ctx.fillRect(u - 5, v - 26, 10, 11);
      ctx.fillRect(u - 7, v - 27, 14, 2);
      ctx.fillRect(u - 4, v - 29, 8, 2);
      ctx.fillStyle = '#f0783a';
      ctx.fillRect(u - 4, v - 24, 8, 7);
      ctx.fillStyle = '#ffef92';
      ctx.fillRect(u - 2, v - 23, 4, 5);
      ctx.fillRect(u - 5, v - 27, 9, 1);
      ctx.fillStyle = '#dc5141';
      ctx.fillRect(u + 2, v - 15, 1, 6);
      ctx.fillRect(u + 3, v - 12, 1, 5);
    };
    if (light) {
      post(-34, -12);
      post(34, -12);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#ffd064' : '#dd8639';
        ctx.fillRect(x + (i - 2) * 12 - 2, y - 20 + Math.abs(2 - i) * 2, 4, 2);
      }
    } else {
      const u = x + 34, v = y - 12;
      ctx.fillStyle = '#22283a';
      ctx.fillRect(u - 13, v - 4, 26, 6);
      ctx.fillRect(u - 10, v - 32, 20, 30);
      ctx.fillRect(u - 7, v - 35, 14, 3);
      ctx.fillStyle = '#79859c';
      ctx.fillRect(u - 8, v - 30, 16, 26);
      ctx.fillStyle = '#3d4967';
      ctx.fillRect(u - 6, v - 29, 12, 24);
      ctx.fillStyle = '#c0ebf9';
      ctx.fillRect(u - 8, v - 32, 15, 2);
      UI.drawText(ctx, '小', u, v - 28, 10, '#fff1b5', 'center');
      UI.drawText(ctx, '芦', u, v - 17, 10, '#fff1b5', 'center');
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#c89eea' : '#fffadd';
        ctx.fillRect(u - 15 + 5 * i, v - 3 - i % 3, 3, 2);
      }
    }
  }

  private anchorLights(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const night = this.nightFactor;
    const pulse = this.lowDetail ? 1 : 1 + .1 * Math.sin(this.time * 3);
    const glow = (x: number, y: number, r: number, rgb: string, strength: number) => {
      if (x < -r || y < -r || x > this.viewW + r || y > this.viewH + r) return;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${strength * pulse})`);
      g.addColorStop(.5, `rgba(${rgb},${strength * .34})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const def of STRONGHOLDS) {
      const st = this.strongholds[def.id];
      const pos = strongholdAnchorPos(def);
      const x = Math.round(pos.x - camX), y = Math.round(pos.y - camY);
      const underAttack = this.tide.active && def.id === this.tide.strongholdId;
      const hue = underAttack ? '255,46,76' : st.captured ? '64,182,255' : '142,83,188';
      glow(x, y - 28, st.captured ? 58 : 34, hue, (.12 + night * .23) * (st.captured ? 1 : .62));
      if (def.id !== 'pond') continue;
      if (this.side === 'lit') {
        for (const dx of [-34, 34]) glow(x + dx, y - 33, 50, '255,150,43', .2 + night * .6);
      }
      if (this.side === 'engraved') glow(x + 34, y - 29, 32, '134,133,248', .11 + night * .32);
      if (this.side === 'shore') {
        const u = x, v = y - 36 + Math.round(Math.sin(this.time * 3) * 2);
        glow(u, v, 18, '255,202,88', .56);
        ctx.fillStyle = '#ffd362';
        ctx.fillRect(u - 4, v, 9, 1);
        ctx.fillRect(u, v - 4, 1, 9);
      }
    }
  }

  private renderHerbMarkers(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const it of this.interactables) {
      if (it.kind !== 'herb' || !it.herbActive) continue;
      const sx = Math.round(it.x - camX);
      const sy = Math.round(it.y - camY);
      if (sx < -20 || sy < -20 || sx > this.viewW + 20 || sy > this.viewH + 20) continue;
      const pulse = 0.6 + 0.4 * Math.sin(this.time * 3 + it.x);
      ctx.fillStyle = `rgba(180,255,220,${pulse.toFixed(2)})`;
      ctx.fillRect(sx - 1, sy - 10, 2, 2);
      ctx.fillRect(sx - 4, sy - 6, 2, 2);
      ctx.fillStyle = `rgba(127,231,255,${(pulse * 0.8).toFixed(2)})`;
      ctx.fillRect(sx + 3, sy - 7, 2, 2);
    }
  }

  private renderDepthEntities(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const onScreen = (a: { x: number; y: number }) =>
      a.x > camX - 54 && a.x < camX + this.viewW + 54 && a.y > camY - 40 && a.y < camY + this.viewH + 70;
    const npcs = this.npcs.filter(onScreen);
    const monsters = this.monsters.filter(m => !m.dead && onScreen(m));
    const actors = [this.player, ...npcs, ...monsters];
    const sun = Math.cos(this.hours * Math.PI / 12 + Math.PI / 2);
    const list = this.world.scenery(ctx, camX, camY, sun, actors, this.viewW, this.viewH);
    this.renderStrongholdAnchors(ctx, camX, camY);
    for (const actor of actors) drawShadow(ctx, actor.x - camX, actor.y - camY, 6, sun);
    for (const n of npcs) {
      list.push({
        y: n.y,
        draw: () => {
          drawActor(ctx, CAST_CELL[n.portrait] ?? 12, n.x - camX, n.y - camY, {
            sheets:this.assets.actors, dir:n.dir, time:this.time, phase:n.phase, stride:n.animT, moving:n.moving, flash:n.flashT>0,
          }, WORLD_ACTOR_SCALE);
          this.renderNpcDecor(ctx, n, camX, camY);
        },
      });
    }
    const night = this.nightFactor;
    for (const m of monsters) {
      list.push({
        y: m.y,
        draw: () => {
          drawMonsterSprite(ctx, this.assets.sprites, m, { width:this.viewW, height:this.viewH, time: this.time, camX, camY, night });
          if (m.kind !== 'goblin_king' && m.hp < m.maxHp) {
            const sx = Math.round(m.x - camX) - 11;
            const sy = Math.round(m.y - camY) - (m.kind === 'eraser' ? 40 : 38);
            ctx.fillStyle = 'rgba(8,9,20,0.85)';
            ctx.fillRect(sx - 1, sy - 1, 24, 5);
            ctx.fillStyle = '#4a1f26';
            ctx.fillRect(sx, sy, 22, 3);
            ctx.fillStyle = m.role === 'guard' ? '#ffb066' : m.elite ? '#ffd45a' : '#ff6b6b';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 3);
            ctx.fillStyle = '#ffb3b3';
            ctx.fillRect(sx, sy, Math.round((22 * Math.max(0, m.hp)) / m.maxHp), 1);
          }
          if (m.elite) {
            const esx = Math.round(m.x - camX);
            const esy = Math.round(m.y - camY) - (m.kind === 'eraser' ? 52 : 50) + Math.round(Math.sin(this.time * 3 + m.phase) * 1.5);
            UI.drawText(ctx, m.name, esx, esy, 10, '#ffd45a', 'center', 700, false);
          }
        },
      });
    }
    // 沿路发现点（v1.4）：动态绘制，宝箱/旅人随状态换外观
    for (const def of POIS) {
      const x = (def.tx + 0.5) * TILE;
      const y = (def.tz + 0.5) * TILE;
      if (x < camX - 90 || x > camX + this.viewW + 90 || y < camY - 90 || y > camY + this.viewH + 90) continue;
      const opened = !!this.poiFound[def.id]?.opened;
      list.push({
        y,
        draw: () => {
          drawPoiSprite(ctx, def.kind, x, y + 8, opened, this.time);
          const near = Math.hypot(x - this.player.x, y - this.player.y) < 56;
          if (near) UI.drawText(ctx, def.name, Math.round(x - camX), Math.round(y - camY - 38), 10, '#fff2c0', 'center', 700, false);
        },
      });
    }
    list.push({
      y: this.player.y,
      draw: () => {
        this.drawHeroSprite(ctx, camX, camY);
        // 像素屏障（主世界同样可见）
        if (this.player.barrierT > 0) {
          const sx = Math.round(this.player.x - camX);
          const sy = Math.round(this.player.y - camY);
          const blink = 0.5 + 0.35 * Math.sin(this.time * 12);
          ctx.strokeStyle = `rgba(201,184,255,${blink.toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 3]);
          ctx.strokeRect(sx - 15.5, sy - 43.5, 31, 45);
          ctx.setLineDash([]);
        }
        // 星辉护体：青色护盾环
        if (this.player.starlightT > 0 && this.player.starlightCharges > 0) {
          const sx = Math.round(this.player.x - camX);
          const sy = Math.round(this.player.y - camY - 14);
          const pulse = 0.55 + 0.35 * Math.sin(this.time * 8);
          ctx.strokeStyle = `rgba(155,230,255,${pulse.toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(sx, sy, 19, 23, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      },
    });
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.draw();
  }

  private renderNpcDecor(ctx: CanvasRenderingContext2D, n: Npc, camX: number, camY: number): void {
    const sx = Math.round(n.x - camX);
    const sy = Math.round(n.y - camY);
    if (sx < -30 || sy < -50 || sx > this.viewW + 30 || sy > this.viewH + 50) return;
    const near = Math.hypot(n.x - this.player.x, n.y - this.player.y) < 38;
    let mark: string | null = null;
    if (n.id === 'mira' && (this.quest.stage === ST.WAKE || this.quest.stage === ST.REPORT)) mark = '!';
    if (n.id === 'aila' && this.quest.stage === ST.AILA) mark = '!';
    if (n.id === 'geln' && this.quest.stage === ST.GEAR && !this.equipment.sword) mark = '!';
    if (n.id === 'geln' && this.quest.stage >= ST.CLEAR && this.side === 'idle') mark = '!';
    if (n.id === 'lily' && this.quest.stage === ST.GEAR && !this.hasAdventurerOutfit()) mark = '!';
    if (n.id === 'luna' && this.quest.stage === ST.GEAR && !this.flags.fireLearned) mark = '!';
    if (n.id === 'rosa' && this.player.hp < this.player.maxHp && !mark) mark = '…';
    if (mark) {
      const bob = Math.round(Math.sin(this.time * 3 + n.x) * 1.5);
      const my = sy - 43 + bob;
      ctx.fillStyle = '#0b0c1a';
      ctx.fillRect(sx - 6, my - 1, 12, 14);
      ctx.fillStyle = '#f0c75a';
      ctx.fillRect(sx - 5, my, 10, 12);
      ctx.fillStyle = '#3a2a10';
      ctx.fillRect(sx - 4, my + 1, 8, 10);
      UI.drawText(ctx, mark === '!' ? '!' : mark, sx, my + 1, 10, mark === '!' ? '#ffe89a' : '#ffc4cc', 'center', 800, false);
    }
    if (near && !n.wander && !mark && this.player.y > n.y - 10) {
      UI.drawText(ctx, n.name, sx, sy - 46, 10, '#f7f5ec', 'center', 700);
    }
  }

  /** 普攻/技能斩击弧光、落地环与星辉环（像素块采样，不依赖图片） */
  private renderSlash(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const a of this.arcFx) {
      const prog = Math.max(0, Math.min(1, 1 - a.t / a.maxT));
      const alpha = 1 - prog * prog;
      const cx = a.x - camX;
      const cy = a.y - camY;
      ctx.globalAlpha = alpha;
      if (a.kind === 'hit') {
        impact(ctx,cx,cy,a.radius,prog,a.color);
      } else if (a.kind === 'ring' || a.kind === 'burst') {
        const rr = a.radius * (0.45 + 0.55 * Math.min(1, prog * 2.4));
        sigil(ctx,cx,cy,rr,prog,a.color);
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rr, rr * 0.78, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = a.accent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(2, rr - 4), Math.max(2, (rr - 4) * 0.78), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const arc = a.reverse ? -a.sweep : a.sweep;
        const tip = 1 - (1-prog)**3;
        const end = a.angle + arc * (tip-.5);
        const length = arc * Math.min(.85, .32 + tip) * (1-prog*.65);
        const tx = cx + Math.cos(end) * a.radius,
          ty = cy + Math.sin(end) * a.radius * 0.8;
        bloom(ctx, tx, ty, 18, a.color, 0.57);
        if (!this.lowDetail) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.scale(1, 0.8);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = a.color;
          ctx.globalAlpha = alpha * 0.24;
          ctx.beginPath();
          ctx.arc(0, 0, a.radius, end - length, end, a.reverse);
          ctx.arc(0, 0, a.radius * 0.48, end, end - length, !a.reverse);
          ctx.fill();
          ctx.globalAlpha = alpha * 0.85;
          for (let i = 0; i < 9; i++) {
            const angle = end - (length * i) / 9,
              dist = a.radius + Math.sin(i * 4 + prog * 6) * 6;
            ctx.fillRect(Math.cos(angle) * dist, Math.sin(angle) * dist, 1.6, 1.6);
          }
          ctx.restore();
        }
        // 锥形拖尾，内侧剑锋和外侧亮边随挥动方向共同扫过目标。
        for (let i=0; i<28; i++) {
          const u=i/28;
          const theta=end-length*(1-u), next=theta+length/28;
          ctx.globalAlpha=alpha*u;
          ctx.lineWidth=1+5*u;
          ctx.strokeStyle=a.color;
          ctx.beginPath();
          ctx.ellipse(cx,cy,a.radius,a.radius*.8,0,theta,next,a.reverse);
          ctx.stroke();
          ctx.strokeStyle=a.accent;
          ctx.lineWidth=1.6;
          ctx.beginPath();
          ctx.ellipse(cx,cy,a.radius+1,a.radius*.8+1,0,theta,next,a.reverse);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  private drawHeroSprite(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const p = this.player;
    const jump = this.jump ? 1 - this.jump.t / this.jump.total : undefined;
    const windup = this.pendingSkill;
    const cast = windup
      ? 0.7 * (1 - windup.t / Math.max(0.001, windup.windup))
      : p.castT > 0
        ? 1 - 0.3 * Math.min(1, p.castT / 0.26)
        : 0;
    let attack = 0;
    if (p.attackT > 0) {
      // 蓄力段反向引剑，命中时穿过中线，随后减速收势。不同武器按真实判定时间采样。
      const elapsed = p.attackElapsed;
      const contact = p.attackHitAt;
      if (elapsed < contact) attack = -Math.sin(Math.PI * elapsed / contact);
      else attack = Math.sin(Math.PI * Math.sqrt(Math.min(1,(elapsed-contact)/(p.attackDur-contact))));
    }
    drawActor(ctx, this.heroCell(), p.x - camX, p.y - camY, {
      sheets: this.assets.actors,
      strike:
        p.attackT > 0
          ? (p.attackElapsed - p.attackHitAt) /
            Math.max(0.001, p.attackElapsed < p.attackHitAt ? p.attackHitAt : p.attackDur - p.attackHitAt)
          : undefined,
      dir: this.dash ? dirFromVec(this.dash.vx, this.dash.vy) : p.dir,
      time: this.time,
      phase: p.phase,
      stride: p.animT,
      moving: p.moving,
      jump,
      dash: !!this.dash,
      attack,
      stage: p.attackStage,
      cast,
      hurt: Math.min(1, p.hurtT * 5),
      flash: p.flashT > 0,
      sword: p.attackT > 0 || this.jump || this.dash ? this.weaponDef()?.color : undefined,
    }, WORLD_ACTOR_SCALE);
  }

  /** 自动锁定目标：金色准星 + 高亮血条 + 名称 */
  private renderLockOn(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const t = this.lockTarget;
    if (!t || t.dead) return;
    const sx = Math.round(t.x - camX);
    const sy = Math.round(this.monsterCenterY(t) - camY);
    if (sx < -48 || sx > this.viewW + 48 || sy < -48 || sy > this.viewH + 48) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 7);
    const rr = t.kind === 'goblin_king' ? 26 : 15;
    ctx.strokeStyle = `rgba(255,212,90,${(0.7 + 0.3 * pulse).toFixed(2)})`;
    ctx.lineWidth = 2;
    const L = 6;
    for (const [ox, oy, dx, dy] of [
      [-rr, -rr, 1, 1],
      [rr, -rr, -1, 1],
      [-rr, rr, 1, -1],
      [rr, rr, -1, -1],
    ] as [number, number, number, number][]) {
      ctx.beginPath();
      ctx.moveTo(sx + ox + dx * L, sy + oy);
      ctx.lineTo(sx + ox, sy + oy);
      ctx.lineTo(sx + ox, sy + oy + dy * L);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(255,232,154,${(0.75 + 0.25 * pulse).toFixed(2)})`;
    const ay = sy - rr - 14 - Math.round(pulse * 2);
    ctx.fillRect(sx - 1, ay - 4, 3, 3);
    ctx.fillRect(sx - 3, ay - 1, 7, 3);
    ctx.fillRect(sx - 1, ay + 2, 3, 3);
    const bw = t.kind === 'goblin_king' ? 44 : 28;
    const bx = sx - Math.floor(bw / 2);
    const by = sy - rr - 8;
    ctx.fillStyle = 'rgba(8,9,20,0.88)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = '#4a1f26';
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = '#ffd45a';
    ctx.fillRect(bx, by, Math.round(bw * Math.max(0, Math.min(1, t.hp / t.maxHp))), 4);
    ctx.fillStyle = '#fff6c0';
    ctx.fillRect(bx, by, Math.round(bw * Math.max(0, Math.min(1, t.hp / t.maxHp))), 1);
    UI.drawText(ctx, t.name, sx, by - 12, 9, '#ffe89a', 'center', 700, false);
  }

  private renderPickups(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const pk of this.pickups) {
      const sx = Math.round(pk.x - camX);
      const sy = Math.round(pk.y - camY) + Math.round(Math.sin(pk.bob) * 2);
      if (sx < -10 || sy < -10 || sx > this.viewW + 10 || sy > this.viewH + 10) continue;
      const fade = pk.life < 5 && Math.floor(pk.life * 6) % 2 === 0;
      if (fade) continue;
      ctx.fillStyle = 'rgba(4,6,16,0.35)';
      ctx.fillRect(sx - 4, Math.round(pk.y - camY) + 1, 8, 2);
      if (pk.kind === 'coin') {
        ctx.fillStyle = '#8a6420';
        ctx.fillRect(sx - 3, sy - 5, 6, 6);
        ctx.fillStyle = '#f0c75a';
        ctx.fillRect(sx - 2, sy - 5, 4, 5);
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(sx - 1, sy - 4, 1, 2);
      } else if (pk.kind === 'herb') {
        ctx.fillStyle = '#2f6b45';
        ctx.fillRect(sx - 1, sy - 5, 2, 5);
        ctx.fillStyle = '#6fd38a';
        ctx.fillRect(sx - 4, sy - 7, 4, 3);
        ctx.fillRect(sx + 1, sy - 6, 4, 3);
        ctx.fillStyle = '#d8ffe0';
        ctx.fillRect(sx - 1, sy - 8, 2, 3);
      } else if (pk.kind === 'gel') {
        ctx.fillStyle = '#2f8a4c';
        ctx.fillRect(sx - 4, sy - 4, 8, 4);
        ctx.fillStyle = '#7fe7a0';
        ctx.fillRect(sx - 3, sy - 4, 6, 2);
        ctx.fillStyle = '#e0ffe8';
        ctx.fillRect(sx - 2, sy - 4, 2, 1);
      } else if (pk.kind === 'ink') {
        ctx.fillStyle = '#1b1f4a';
        ctx.fillRect(sx - 3, sy - 6, 6, 7);
        ctx.fillStyle = '#4a58c8';
        ctx.fillRect(sx - 2, sy - 6, 4, 4);
        ctx.fillStyle = '#9be6ff';
        ctx.fillRect(sx - 1, sy - 5, 2, 2);
      } else {
        ctx.fillStyle = '#4f7a30';
        ctx.fillRect(sx - 4, sy - 4, 8, 3);
        ctx.fillStyle = '#a6d474';
        ctx.fillRect(sx - 3, sy - 5, 5, 2);
        ctx.fillStyle = '#c9a25a';
        ctx.fillRect(sx + 2, sy - 3, 3, 3);
      }
    }
  }

  private renderProjectiles(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const pr of this.projectiles) {
      const sx = pr.x - camX;
      const sy = pr.y - camY;
      bloom(ctx,sx,sy,21,pr.owner==='enemy'?'#ad69ff':'#ff8d28',.62);
      const angle = Math.atan2(pr.vy,pr.vx);
      ctx.save();
      ctx.translate(sx,sy);
      ctx.rotate(angle);
      for (let i=1;i<=7;i++) {
        ctx.globalAlpha=.8*(1-i/8);
        ctx.fillStyle=pr.owner==='enemy'?'#b287ff':i>3?'#ff6e35':'#ffdb64';
        const w=7-i*.7;
        ctx.fillRect(-i*3, Math.sin(this.time*25-i)*i*.34-w/2, 4,w);
      }
      ctx.restore();
      if (pr.owner === 'enemy') {
        ctx.fillStyle = 'rgba(181,140,255,0.25)';
        ctx.fillRect(sx - 6, sy - 6, 12, 12);
        ctx.fillStyle = '#6a3fc0';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#c9b8ff';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#ff7ad9';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      } else {
        ctx.fillStyle = 'rgba(127,231,255,0.25)';
        ctx.fillRect(sx - 7, sy - 7, 14, 14);
        ctx.fillStyle = '#ff9a4a';
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
        ctx.fillStyle = '#ffd27a';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#fff6d8';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const pt of this.particles) {
      const a = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - camX - pt.size / 2), Math.round(pt.y - camY - pt.size / 2), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  private renderFloaters(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    for (const f of this.floaters) {
      const a = Math.max(0, Math.min(1, f.life / 0.4));
      ctx.globalAlpha = a;
      const size = Math.round(10 * (f.scale ?? (f.crit ? 1.3 : 1)));
      UI.drawText(ctx, f.text, f.x - camX, f.y - camY, size, f.color, 'center', f.crit ? 800 : 700);
      if (f.crit) {
        ctx.fillStyle = '#fff3b0';
        ctx.fillRect(Math.round(f.x - camX) - 14, Math.round(f.y - camY) + 2, 3, 2);
        ctx.fillRect(Math.round(f.x - camX) + 12, Math.round(f.y - camY) + 1, 2, 3);
      }
      ctx.globalAlpha = 1;
    }
  }

  private renderNight(ctx: CanvasRenderingContext2D, camX: number, camY: number): void {
    const night = this.nightFactor;
    const dusk = Math.max(0, 1 - Math.abs(this.hours - 18.5) / 3);
    const dawn = Math.max(0, 1 - Math.abs(this.hours - 6.5) / 2.5);
    if (dusk || dawn) {
      const warmth = ctx.createLinearGradient(0, 0, this.viewW, this.viewH);
      warmth.addColorStop(0, `rgba(255,198,112,${.19 * dawn + .06 * dusk})`);
      warmth.addColorStop(1, `rgba(255,112,73,${.06 * dawn + .22 * dusk})`);
      ctx.fillStyle = warmth;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    if (night > 0) {
      ctx.fillStyle = `rgba(12,19,65,${night * .42})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    const fx = PLACES.fountain.tx * TILE + TILE / 2 - camX;
    const fy = PLACES.fountain.tz * TILE + TILE / 2 - camY;
    if (this.assets.decor && fx > -320 && fx < this.viewW + 220 && fy > -290 && fy < this.viewH + 230)
      plazaLight(ctx, fx, fy, this.time, night, this.lowDetail);
    // 加色光晕
    ctx.globalCompositeOperation = 'lighter';
    this.anchorLights(ctx, camX, camY);
    const omen = this.flags.firstPageFinalized ? 0.12 : 0;
    for (const l of this.world.lamps) {
      const lx = l.x - camX;
      const ly = l.y - camY - (l.lightHeight ?? (l.kind === 'lamp' ? 22 : 0));
      if (lx < -l.r || ly < -l.r || lx > this.viewW + l.r || ly > this.viewH + l.r) continue;
      const base = l.kind === 'magic' || l.kind === 'torch' ? 0.42 : night;
      const strength = Math.max(night, base + omen) * l.intensity * (0.92 + 0.08 * Math.sin(this.time * 3 + l.x * 0.05));
      if (strength <= 0.03) continue;
      const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, l.r);
      const [cr, cg, cb] = l.color;
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${(0.45 * strength).toFixed(3)})`);
      g.addColorStop(0.5, `rgba(${cr},${cg},${cb},${(0.16 * strength).toFixed(3)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(lx - l.r, ly - l.r, l.r * 2, l.r * 2);
    }
    // 玩家魔法微光
    if (night > 0.08) {
      const px = Math.round(this.player.x - camX);
      const py = Math.round(this.player.y - camY - 12);
      const g = ctx.createRadialGradient(px, py, 1, px, py, 28);
      g.addColorStop(0, `rgba(110,225,255,${(0.26 * night).toFixed(3)})`);
      g.addColorStop(1, 'rgba(80,180,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - 28, py - 28, 56, 56);
    }
    // 传送门旋涡
    {
      const px = this.world.portal.x - camX;
      const py = this.world.portal.y - camY - 10;
      if (px > -60 && py > -60 && px < this.viewW + 60 && py < this.viewH + 60) {
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 2.6);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + this.time * 1.6;
          const x = Math.round(px + Math.cos(a) * 17);
          const y = Math.round(py + Math.sin(a) * 11);
          ctx.fillStyle = i % 2 === 0 ? `rgba(127,231,255,${(0.85 * pulse).toFixed(2)})` : `rgba(255,122,217,${(0.85 * pulse).toFixed(2)})`;
          ctx.fillRect(x - 1, y - 1, 3, 3);
        }
        for (let i = 0; i < 8; i++) {
          const a = -(i / 8) * Math.PI * 2 - this.time * 2.2;
          const x = Math.round(px + Math.cos(a) * 9);
          const y = Math.round(py + Math.sin(a) * 6);
          ctx.fillStyle = `rgba(232,253,255,${(0.75 * pulse).toFixed(2)})`;
          ctx.fillRect(x, y, 2, 2);
        }
        const g = ctx.createRadialGradient(px, py, 2, px, py, 40);
        g.addColorStop(0, `rgba(127,231,255,${(0.3 * pulse).toFixed(3)})`);
        g.addColorStop(1, 'rgba(127,231,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - 40, py - 40, 80, 80);
      }
    }
    // 星界传送门上的 NEXT CANVAS 预告（终章后）
    if (this.flags.endingSeen || this.flags.epilogue) {
      const px = this.world.portal.x - camX;
      const py = this.world.portal.y - camY - 52;
      if (px > -120 && py > -20 && px < this.viewW + 120 && py < this.viewH + 20) {
        UI.drawText(ctx, NEXT_CANVAS_LINE, px, py, 10, '#9be6ff', 'center', 700);
      }
    }
    // 萤火虫（夜里从森林/草地飘出）
    if (night > 0.12) {
      const count = this.flags.firstPageFinalized ? 44 : 34;
      for (let i = 0; i < count; i++) {
        const sp = 0.3 + (i % 5) * 0.09;
        const fx = (Math.sin(i * 17.3 + this.time * sp) * 0.5 + 0.5) * this.viewW;
        const fy = (Math.cos(i * 9.7 + this.time * sp * 0.8) * 0.5 + 0.5) * this.viewH;
        const a = night * (0.3 + 0.45 * Math.abs(Math.sin(this.time * 2 + i * 1.7)));
        ctx.fillStyle = i % 3 === 0 ? `rgba(255,240,160,${a.toFixed(2)})` : `rgba(150,245,215,${a.toFixed(2)})`;
        ctx.fillRect(Math.round(fx), Math.round(fy), i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- 自动化测试辅助（仅用于 headless 试玩，不影响正常玩法） ----------
  debugStart(): void {
    if (this.mode === 'title') this.startRun();
  }
  /** 试玩脚本用：用固定种子统计掉落率（不改变当前游戏 rng） */
  debugDropRates(kind: MonsterKind, role: MonsterRole = 'normal', elite = false, n = 400): { avgMaterials: number; coinRate: number; avgCoins: number } {
    const rng = mulberry32(4242);
    let materials = 0;
    let coinDrops = 0;
    let coins = 0;
    for (let i = 0; i < n; i++) {
      for (const d of rollMonsterDrops({ kind, role, elite }, rng)) {
        if (d.kind === 'coin') {
          coinDrops++;
          coins += d.amount;
        } else if (d.kind === 'gel' || d.kind === 'ear') {
          materials += d.amount;
        }
      }
    }
    return { avgMaterials: materials / n, coinRate: coinDrops / n, avgCoins: coins / n };
  }

  debugWarp(tx: number, tz: number): void {
    this.player.x = tx * TILE + 8;
    this.player.y = tz * TILE + 8;
    this.cam.x = Math.max(0, Math.min(WORLD - W, this.player.x - W / 2));
    this.cam.y = Math.max(0, Math.min(WORLD - H, this.player.y - H / 2));
  }
  /** 仅验收截图用：锁定镜头位置（不改变玩家/碰撞/玩法）；debugCameraClear 解除 */
  debugCamera(x: number, y: number): void {
    this.debugCamPos = { x: Math.max(0, Math.min(WORLD - W, x)), y: Math.max(0, Math.min(WORLD - H, y)) };
    this.cam.x = this.debugCamPos.x;
    this.cam.y = this.debugCamPos.y;
  }
  debugCameraClear(): void {
    this.debugCamPos = null;
  }
  debugTalk(id: string): void {
    const npc = this.npcs.find((n) => n.id === id);
    if (npc) {
      this.mode = 'play';
      this.openNpcDialogue(npc);
    }
  }
  debugObject(id: string): void {
    const it = this.interactables.find((o) => o.id === id);
    if (it) {
      this.mode = 'play';
      this.interact(it);
    }
  }
  debugPanel(tab: 0 | 1 | 2 | 3): void {
    this.panelTab = tab;
    this.mode = 'panel';
  }
  debugPause(sel = 0): void {
    this.pauseSel = sel;
    this.mode = 'pause';
  }
  debugClock(h: number): void {
    this.hours = ((h % 24) + 24) % 24;
  }
  debugSetStage(stage: number): void {
    this.quest.stage = Math.max(0, Math.min(MAX_STAGE, stage));
  }
  debugPlay(): void {
    this.mode = 'play';
    this.dialogue = null;
  }
  debugNewGame(slot = 0, skipPrologue = false): void {
    this.startNewGame(slot);
    if (skipPrologue) this.finishPrologue(true);
  }
  debugFinishPrologue(skip = true): void {
    if (this.mode === 'prologue') this.finishPrologue(skip);
  }
  debugSkipPrologueRect(): { x: number; y: number; w: number; h: number } {
    return SKIP_RECT;
  }
  debugLoadSlot(slot: number): boolean {
    return this.loadSlot(slot);
  }
  debugOpenSlots(mode: 'new' | 'manage'): void {
    this.openSlots(mode);
  }
  debugSetDayHour(day: number, hour: number): void {
    this.day = Math.max(1, Math.floor(day));
    this.hours = ((hour % 24) + 24) % 24;
    this.nextTideAbs = this.nextTideAbsTime();
  }
  debugGrantInk(n: number): void {
    this.grantReward({ ink: n });
  }
  debugGrantPoints(n: number): void {
    this.skillPoints += n;
  }
  debugTideNow(): boolean {
    if (this.capturedStrongholds().length === 0) return false;
    if (this.tide.active) this.resolveTide(false);
    this.startTide();
    return this.tide.active;
  }
  debugResolveTide(defended = true): void {
    if (this.tide.active) this.resolveTide(defended);
  }
  debugCapture(id: StrongholdId): boolean {
    const st = this.strongholds[id];
    if (!st || this.quest.stage < RECAPTURE_STAGE) return false;
    this.items.ink = Math.max(this.items.ink, INK_CAPTURE_COST);
    for (const m of this.monsters) {
      if (m.role === 'guard' && m.strongholdId === id && !m.dead) {
        m.dead = true;
        m.respawnT = Infinity;
      }
    }
    this.anchorId = id;
    this.captureStronghold(id);
    this.anchorId = null;
    return st.captured;
  }
  debugEnterDungeon(): void {
    this.enterDungeon();
  }
  debugExitDungeon(): void {
    this.exitDungeon(false);
  }
  debugBossHp(hp: number): void {
    if (this.dungeon?.boss) this.dungeon.boss.hp = hp;
  }
  debugKillBoss(): void {
    const b = this.dungeon?.boss;
    if (b) {
      b.bossActive = true;
      this.onBossDefeated(b);
    }
  }
  debugImportSave(text: string, slot = 0): boolean {
    return this.importSaveText(text, slot);
  }
  debugExportText(slot: number): string | null {
    const d = readSlot(slot);
    return d ? JSON.stringify(d) : null;
  }
  debugCollectSave(): SaveData {
    return this.collectSave(this.activeSlot ?? 0);
  }
  debugDefaultSave(slot = 0): SaveData {
    return defaultSave(slot);
  }
  debugNormalizeSave(raw: unknown): SaveData {
    return normalizeSave(raw);
  }
  debugSetPlayerHp(hp: number, mp?: number): void {
    this.player.hp = Math.max(1, Math.min(this.player.maxHp, hp));
    if (mp !== undefined) this.player.mp = Math.max(0, Math.min(this.player.maxMp, mp));
  }
  /** v1.6 验收：直接授予/装备武器（不经过金币流程） */
  debugGiveWeapon(id: WeaponId, equip = true): void {
    if (!this.ownedWeapons.includes(id)) this.ownedWeapons.push(id);
    this.equipment.sword = true;
    this.flags.swordBought = true;
    if (equip) this.equipment.weapon = id;
  }
  /** v1.6 验收：直接设置技能槽（0/1/2） */
  debugSetSlot(slot: number, id: ActiveSkillId): void {
    if (slot < 0 || slot > 2) return;
    this.skillSlots[slot] = id;
  }
  /** v1.6 验收：在玩家面前生成一只测试魔物 */
  debugSpawnMonster(kind: MonsterKind = 'goblin', dx = 30, dy = 0, hp = 40): Monster {
    const m = this.createMonster(kind, this.player.x + dx, this.player.y + dy, 'normal', { hp });
    if (this.inDungeon && this.dungeon) this.dungeon.monsters.push(m);
    else this.monsters.push(m);
    return m;
  }
  /** v1.6 验收：当前锁定目标名（无锁定返回 null） */
  debugLockName(): string | null {
    return this.lockTarget && !this.lockTarget.dead ? this.lockTarget.name : null;
  }
  debugSaveNow(): void {
    this.saveNow();
  }
}
