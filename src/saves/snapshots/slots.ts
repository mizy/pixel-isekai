import { templateMap, type TemplateId } from '../../data';
// 存档结构、默认值与摘要。
import { type ActiveSkillId, type OutfitId, type StrongholdSave } from '../../data';
import {
  DEFAULT_OUTFIT_ID,
  DEFAULT_SKILL_SLOTS,
  EXPLORE_GRID,
  PLACES,
  STRONGHOLDS,
  TILE,
  VALLEY,
  INTERIORS,isInteriorId,type InteriorId,
  type PoiSave,
  type ValleyChoice,
  type StrongholdId,
  type WeaponId, type WeaponFinds, type WeaponCopies, type Kit,
  defaultWeaponLevels,
  type WeaponLevels,
} from '../../data';
import { type Inventory } from '../../inventory';
import { type QuestState } from '../../quests';

/**
 * v6：武器强化与池塘支线。
 * v5（2026-12-23）：武器/时装/技能槽（equipment.weapon/outfit、ownedWeapons、skillSlots、新技能等级）。
 * v4（2026-12-22）：沿路发现点 / 探索雾格 / 首次踏足区域；v3 旧档缺省为空，不影响进度。
 * v3（2026-12-22）：真实比例 4×4 页世界（384×384 格）；v1/v2 旧档自动迁移，旧坐标落到新晨星广场。
 */
// v9 persists NPC lessons independently of ranks and bindings.
// v10 retires the extra spells and refunds their ranks on import.
export const SAVE_VERSION = 10;
export const SLOT_COUNT = 3;
export function validSlot(index: number) {
  return Number.isSafeInteger(index) && index >= 0 && index < SLOT_COUNT;
}

export interface SkillRanks extends Record<TemplateId,number> {
  power?: number;
  guard?: number;
  slash: number;
  fire: number;
  ward: number;
  step: number;
  rewrite: number;
  /** v1.6 新增主动技能等级（旧档缺省 0） */
  jumpSlash: number;
  starlight: number;
  gust: number;
  crescent: number;
  parry: number;
  dodge: number;
}

export interface SaveFlags {
  firstKill: boolean;
  firstRespawnSeen: boolean;
  firstDeathSeen: boolean;
  rewriteUnlocked: boolean;
  rewriteTried: boolean;
  bossDefeated: boolean;
  firstPageFinalized: boolean;
  endingSeen: boolean;
  epilogue: boolean;
  anchorPatrolRewarded: boolean;
  strongholdsLost: number;
  /** v1.2 前置：是否在格伦处买了学徒短剑（12 金币） */
  swordBought: boolean;
  /** v1.2 前置：是否在莉莉处买了旧冒险装（8 金币）并换上（equipment.cloak） */
  outfitBought: boolean;
  /** v1.2 前置：是否在露娜处学会火球术 */
  fireLearned: boolean;
}

export type RegionSave = Readonly<{ id: typeof VALLEY.id | InteriorId; district?:string; studio?:import('../../data').StudioKey; x: number; y: number }>;

export interface SaveData {
  street?: import("./street").StreetSave;
  version: number;
  savedAt: number;
  slot: number;
  playTime: number;
  worldProps?: readonly Readonly<{id:string} & ({gone:true}|{gone:false;x:number;y:number})>[];
  life?: import('../../data').LifeSave;
  garden?: import('../../data').GardenSave;
  creditFrame?: number;
  arrival?: 'fall'|'bridge'|'after'|'escort'|'guild';
  prologueSeen: boolean;
  prologueMode: 'none' | 'watched' | 'skipped';
  day: number;
  hours: number;
  player: { x: number; y: number; dir: string; level: number; exp: number; hp: number; mp: number };
  /** For a visit, player.x/y continue to be the safe first-page return point. */
  region?: RegionSave;
  skillPoints: number;
  lessons?: readonly ActiveSkillId[];
  skills: SkillRanks;
  practice?: import('../../data').PracticeHistory;
  gearRolls?: Readonly<{forge: number; hunt: number}>;
  equipment: {
    sword: boolean;
    offhand?: import('../../data').Offhand;
    sheathed?: boolean;
    finds?: WeaponFinds;
    copies?: WeaponCopies;
    kit?: Kit;
    tone?: import('../../data').BrushTone;
    loadouts?: import('../../data').Loadouts;
    cloak: boolean;
    amulet: boolean;
    boots: boolean;
    crown: boolean;
    /** v1.6：当前装备的武器 id（'' = 未持武器） */
    weapon: WeaponId | '';
    /** v1.6：当前穿着的时装 id（外观与地图小人/头像/立绘一致） */
    outfit: OutfitId;
  };
  /** v1.6：已拥有的武器 id 列表 */
  ownedWeapons: readonly WeaponId[];
  levels: WeaponLevels;
  side: QuestState;
  /** v1.6：3 个主动技能槽（默认火球 / 星辉护体 / 跳斩，画笔独立） */
  skillCooldowns?: Partial<Record<ActiveSkillId, number>>;
  skillSlots: readonly ActiveSkillId[];
  items: Inventory;
  quest: {
    stage: number;
    kills: number;
    errands?:import('../../quests').Errands;
    herbsPicked: number;
    totalKills: number;
    edgeTouched: number;
    portalUsed: boolean;
    valleyChoice?: ValleyChoice;
  };
  strongholds: Record<StrongholdId, StrongholdSave>;
  flags: SaveFlags;
  /** v1.4：沿路发现点状态（id → found / opened / usedAbs） */
  pageCooldowns?: Readonly<{ring:number;undo:number}>;
  pages?: readonly string[];
  discoveries: Record<string, PoiSave>;
  /** v1.4：探索雾格（24 行 × 24 位，每格 16 格 / 128m） */
  explored: readonly number[];
  /** v1.4：已经踏足过的区域名 */
  seenRegions: readonly string[];
}

/** 主线阶段（v1.2 · 11 阶段）：0 醒来探索 → 1 登记+置办行头 → 2 回米拉接委托 → 3 清剿 → 4 地牢入口 → 5 艾拉 → 6 落墨 → 7 旧阶段 → 8 地牢 → 9 第 0 笔 → 10 后日谈 */
export const STAGE_LABELS = Object.freeze([
  '醒来 · 找米拉登记',
  '置办行头（剑 / 衣服 / 魔法）',
  '回公会接清剿委托',
  '清剿镇外魔物',
  '调查腐朽地牢入口',
  '拜访觉醒者·艾拉',
  '落墨定稿',
  '地牢深处',
  '地牢深处',
  '终章 · 第 0 笔',
  '后日谈',
]);
function defaultStrongholds(): Record<StrongholdId, StrongholdSave> {
  const out = {} as Record<StrongholdId, StrongholdSave>;
  for (const s of STRONGHOLDS) {
    out[s.id] = {
      captured: false,
      stability: 0,
      anchorLevel: 1,
      nextYieldAbs: 0,
      supplyReadyAbs: 0,
    };
  }
  return out;
}

export function defaultSave(slot = 0): SaveData {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    slot,
    playTime: 0,
    prologueSeen: false,
    prologueMode: 'none',
    day: 1,
    hours: 20,
    player: {
      x: PLACES.spawn.tx * TILE + 8,
      y: PLACES.spawn.tz * TILE + 8,
      dir: 'down',
      level: 1,
      exp: 0,
      hp: 60,
      mp: 30,
    },
    skillPoints: 0,
    lessons: [],
    skills: {
      ...templateMap(()=>0),
      slash: 0,
      fire: 0,
      ward: 0,
      step: 0,
      rewrite: 0,
      jumpSlash: 0,
      starlight: 0,
      gust: 0,
      crescent: 0, parry: 0, dodge: 0,
    },
    // 新档：只有现代冲锋衣；无剑、无防具加成、无金币、无药水
    equipment: {
      sword: false,
      cloak: false,
      amulet: false,
      boots: false,
      crown: false,
      weapon: '',
      outfit: DEFAULT_OUTFIT_ID,
    },
    ownedWeapons: [],
    levels: defaultWeaponLevels(),
    side: 'idle',
    skillSlots: [...DEFAULT_SKILL_SLOTS],
    items: { herb: 0, potion: 0, gel: 0, ear: 0, coin: 0, ink: 0, scroll: 0, crown: 0 },
    quest: { stage: 0, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false },
    strongholds: defaultStrongholds(),
    flags: {
      firstKill: false,
      firstRespawnSeen: false,
      firstDeathSeen: false,
      rewriteUnlocked: false,
      rewriteTried: false,
      bossDefeated: false,
      firstPageFinalized: false,
      endingSeen: false,
      epilogue: false,
      anchorPatrolRewarded: false,
      strongholdsLost: 0,
      swordBought: false,
      outfitBought: false,
      fireLearned: false,
    },
    discoveries: {},
    explored: Array.from({ length: EXPLORE_GRID }, () => 0),
    seenRegions: [],
  };
}

export function formatPlayTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}小时${m}分`;
  if (m > 0) return `${m}分${String(r).padStart(2, '0')}秒`;
  return `${r}秒`;
}

export function formatSavedAt(ts: number): string {
  try {
    const d = new Date(ts);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}-${dd} ${hh}:${mi}`;
  } catch {
    return '--';
  }
}

export function capturedCount(data: SaveData): number {
  return STRONGHOLDS.filter((s) => data.strongholds[s.id]?.captured).length;
}

export function summarizeSave(data: SaveData): string {
  const caps = capturedCount(data);
  const stage = STAGE_LABELS[Math.max(0, Math.min(STAGE_LABELS.length - 1, data.quest.stage))] ?? '';
  const tag = data.region&&isInteriorId(data.region.id) ? INTERIORS[data.region.id].name : data.region?.studio ? '遗忘画室' : data.quest.valleyChoice ? '渡口已完成' : data.region?.id===VALLEY.id ? '失色河谷' : data.flags.epilogue ? '后日谈' : data.flags.endingSeen ? '已通关' : stage;
  return `觉醒 Lv.${data.player.level} · 据点 ${caps}/4 · ${tag} · ${formatPlayTime(data.playTime)} · ${formatSavedAt(data.savedAt)}`;
}
