// localStorage 自动存档 / 槽位 / 导出导入（无外部依赖）
import { MAP_TILES, TILE } from './config';
import { ITEM_LIMITS, validInventory, type Inventory } from './economy';
import { EXPLORE_GRID, PLACES } from './places';
import { POI_BY_ID, type PoiSave } from './pois';
import { STABILITY_MAX, STRONGHOLDS, TIDE_DURATION, type StrongholdId } from './strongholds';

import type { OutfitId } from './outfits';
import { DEFAULT_OUTFIT_ID, isOutfitId } from './outfits';
import type { ActiveSkillId } from './skills';
import { DEFAULT_SKILL_SLOTS, isActiveSkillId } from './skills';
import { normalizeQuest, type QuestState } from './sidequest';
import { MAX_REFINE, type WeaponLevels, type WeaponId } from './weapons';
import { DEFAULT_WEAPON_ID, isWeaponId } from './weapons';

/**
 * v6：武器强化与池塘支线。
 * v5（2026-12-23）：武器/时装/技能槽（equipment.weapon/outfit、ownedWeapons、skillSlots、新技能等级）。
 * v4（2026-12-22）：沿路发现点 / 探索雾格 / 首次踏足区域；v3 旧档缺省为空，不影响进度。
 * v3（2026-12-22）：真实比例 4×4 页世界（384×384 格）；v1/v2 旧档自动迁移，旧坐标落到新晨星广场。
 */
export const SAVE_VERSION = 6;
export const SLOT_COUNT = 3;
const KEY_PREFIX = 'pixel-isekai-save-slot-';

export interface SkillRanks {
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
}

export interface StrongholdSave {
  captured: boolean;
  stability: number;
  anchorLevel: number;
  /** 下一次产出墨/金币的绝对游戏小时 */
  nextYieldAbs: number;
  /** 上一次夜潮的绝对游戏小时（用于轮换目标） */
  lastTideAbs: number;
  /** 补给点可再次使用的绝对游戏小时 */
  supplyReadyAbs: number;
}

export interface TideSave {
  active: boolean;
  strongholdId: StrongholdId | null;
  timeLeft: number;
  waveTotal: number;
  /** 尚存的擦除团数量（读档后按此重新生成，不算离线时间） */
  waveLeft: number;
  damaged: boolean;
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
  tidesDefended: number;
  tidesFailed: number;
  strongholdsLost: number;
  /** v1.2 前置：是否在格伦处买了学徒短剑（12 金币） */
  swordBought: boolean;
  /** v1.2 前置：是否在莉莉处买了旧冒险装（8 金币）并换上（equipment.cloak） */
  outfitBought: boolean;
  /** v1.2 前置：是否在露娜处学会火球术 */
  fireLearned: boolean;
}

export interface SaveData {
  version: number;
  savedAt: number;
  slot: number;
  playTime: number;
  prologueSeen: boolean;
  prologueMode: 'none' | 'watched' | 'skipped';
  day: number;
  hours: number;
  player: { x: number; y: number; dir: string; level: number; exp: number; hp: number; mp: number };
  skillPoints: number;
  skills: SkillRanks;
  equipment: {
    sword: boolean;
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
  ownedWeapons: WeaponId[];
  levels: WeaponLevels;
  side: QuestState;
  /** v1.6：3 个主动技能槽（默认火球 / 像素改写 / 跳斩） */
  skillSlots: ActiveSkillId[];
  items: Inventory;
  quest: { stage: number; kills: number; herbsPicked: number; totalKills: number; edgeTouched: number; portalUsed: boolean };
  strongholds: Record<StrongholdId, StrongholdSave>;
  tide: TideSave;
  nextTideAbs: number;
  flags: SaveFlags;
  /** v1.4：沿路发现点状态（id → found / opened / usedAbs） */
  discoveries: Record<string, PoiSave>;
  /** v1.4：探索雾格（24 行 × 24 位，每格 16 格 / 128m） */
  explored: number[];
  /** v1.4：已经踏足过的区域名 */
  seenRegions: string[];
}

/** 主线阶段（v1.2 · 11 阶段）：0 醒来探索 → 1 登记+置办行头 → 2 回米拉接委托 → 3 清剿 → 4 地牢入口 → 5 艾拉 → 6 落墨 → 7 守夜 → 8 地牢 → 9 第 0 笔 → 10 后日谈 */
export const STAGE_LABELS = [
  '醒来 · 找米拉登记',
  '置办行头（剑 / 衣服 / 魔法）',
  '回公会接清剿委托',
  '清剿镇外魔物',
  '调查腐朽地牢入口',
  '拜访觉醒者·艾拉',
  '落墨定稿',
  '守夜',
  '地牢深处',
  '终章 · 第 0 笔',
  '后日谈',
];
/** v1.1（0–8）→ v1.2（0–10）阶段迁移：旧档已有装备/火球，直接落在对应新阶段 */
const V1_STAGE_MAP = [0, 3, 4, 5, 6, 7, 8, 9, 10] as const;

function defaultStrongholds(): Record<StrongholdId, StrongholdSave> {
  const out = {} as Record<StrongholdId, StrongholdSave>;
  for (const s of STRONGHOLDS) {
    out[s.id] = { captured: false, stability: 0, anchorLevel: 1, nextYieldAbs: 0, lastTideAbs: -999, supplyReadyAbs: 0 };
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
    player: { x: PLACES.spawn.tx * TILE + 8, y: PLACES.spawn.tz * TILE + 8, dir: 'down', level: 1, exp: 0, hp: 60, mp: 30 },
    skillPoints: 0,
    skills: { slash: 0, fire: 0, ward: 0, step: 0, rewrite: 0, jumpSlash: 0, starlight: 0, gust: 0, crescent: 0 },
    // 新档：只有现代冲锋衣；无剑、无防具加成、无金币、无药水
    equipment: { sword: false, cloak: false, amulet: false, boots: false, crown: false, weapon: '', outfit: DEFAULT_OUTFIT_ID },
    ownedWeapons: [],
    levels: { iron_sword: 0, gale_dualblade: 0 },
    side: 'idle',
    skillSlots: [...DEFAULT_SKILL_SLOTS],
    items: { herb: 0, potion: 0, gel: 0, ear: 0, coin: 0, ink: 0, scroll: 0, crown: 0 },
    quest: { stage: 0, kills: 0, herbsPicked: 0, totalKills: 0, edgeTouched: 0, portalUsed: false },
    strongholds: defaultStrongholds(),
    tide: { active: false, strongholdId: null, timeLeft: 0, waveTotal: 0, waveLeft: 0, damaged: false },
    nextTideAbs: 21,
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
      tidesDefended: 0,
      tidesFailed: 0,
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

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function num(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function int(v: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  return Math.floor(num(v, fallback, min, max));
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function str(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback;
}

function rec(v: unknown): Record<string, unknown> {
  return isRecord(v) ? v : {};
}

/** 把任意输入规范化为合法 SaveData（缺失字段用默认值补齐） */
export function normalizeSave(raw: unknown, slot = 0): SaveData {
  if (!isRecord(raw)) throw new Error('存档内容不是对象');
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1) throw new Error('缺少存档版本号');
  if (raw.version > SAVE_VERSION) throw new Error(`存档版本过新（v${raw.version}），当前仅支持 v${SAVE_VERSION}`);
  /** v1.1 旧档：开局自带剑/斗篷/护符/靴与火球，且阶段为 0–8（0 登记 / 1 清剿 / 2 地牢 / 3 艾拉 / 4 落墨 / 5 守夜 / 6 Boss / 7 终章 / 8 后日谈） */
  const fromV1 = raw.version < 2;
  /** v1/v2 旧档是 96×96 单页坐标；v3 起世界扩成 384×384 格，旧坐标统一落回新晨星广场 */
  const fromOldMap = raw.version < 3;
  const d = defaultSave(int(raw.slot, slot, 0, SLOT_COUNT - 1));
  d.version = SAVE_VERSION;
  d.savedAt = int(raw.savedAt, Date.now(), 0);
  d.playTime = num(raw.playTime, 0, 0, 1e9);
  d.prologueMode = raw.prologueMode === 'watched' || raw.prologueMode === 'skipped' ? raw.prologueMode : 'none';
  d.prologueSeen = bool(raw.prologueSeen, d.prologueMode !== 'none') || d.prologueMode !== 'none';
  if (d.prologueSeen && d.prologueMode === 'none') d.prologueMode = 'watched';
  d.day = int(raw.day, 1, 1, 99999);
  d.hours = num(raw.hours, 20, 0, 23.999);
  const p = rec(raw.player);
  const maxWorldCoord = (MAP_TILES - 1) * TILE;
  d.player = {
    x: fromOldMap ? d.player.x : num(p.x, d.player.x, 0, maxWorldCoord),
    y: fromOldMap ? d.player.y : num(p.y, d.player.y, 0, maxWorldCoord),
    dir: ['down', 'up', 'left', 'right'].includes(str(p.dir, 'down')) ? str(p.dir, 'down') : 'down',
    level: int(p.level, 1, 1, 99),
    exp: num(p.exp, 0, 0, 1e7),
    hp: num(p.hp, fromV1 ? 110 : 60, 1, 1e5),
    mp: num(p.mp, 30, 0, 1e5),
  };
  d.skillPoints = int(raw.skillPoints, 0, 0, 999);
  const sk = rec(raw.skills);
  d.skills = {
    slash: int(sk.slash, 0, 0, 3),
    fire: int(sk.fire, 0, 0, 3),
    ward: int(sk.ward, 0, 0, 3),
    step: int(sk.step, 0, 0, 3),
    rewrite: int(sk.rewrite, 0, 0, 3),
    jumpSlash: int(sk.jumpSlash, 0, 0, 3),
    starlight: int(sk.starlight, 0, 0, 3),
    gust: int(sk.gust, 0, 0, 3),
    crescent: int(sk.crescent, 0, 0, 3),
  };
  const eq = rec(raw.equipment);
  const f0 = rec(raw.flags);
  // v1 旧档默认四件套为 true（旧版开局自带）；v2 新档默认只有现代冲锋衣
  const equippedSword = bool(eq.sword, fromV1);
  const equippedCloak = bool(eq.cloak, fromV1);
  // v1.6：武器 / 时装 / 技能槽（v1–v4 旧档按已有装备推导，不丢进度）
  const rawWeapons = Array.isArray(raw.ownedWeapons) ? raw.ownedWeapons : [];
  const ownedWeapons: WeaponId[] = [];
  for (const w of rawWeapons) if (isWeaponId(w) && !ownedWeapons.includes(w)) ownedWeapons.push(w);
  if (equippedSword && !ownedWeapons.includes(DEFAULT_WEAPON_ID)) ownedWeapons.unshift(DEFAULT_WEAPON_ID);
  const rawWeapon = eq.weapon;
  let weapon: WeaponId | '' = isWeaponId(rawWeapon) && ownedWeapons.includes(rawWeapon) ? rawWeapon : '';
  if (raw.version < 6 && !weapon && isWeaponId(rawWeapon) && !ownedWeapons.includes(rawWeapon)) {
    // 手改/异常存档：保留已声明武器并补进持有表
    ownedWeapons.push(rawWeapon);
    weapon = rawWeapon;
  }
  if (!weapon && ownedWeapons.length) weapon = ownedWeapons[0]!;
  const ownsAdventurer = equippedCloak || bool(f0.outfitBought, false);
  const rawOutfit = eq.outfit;
  let outfit: OutfitId = isOutfitId(rawOutfit) ? rawOutfit : ownsAdventurer ? 'adventurer' : DEFAULT_OUTFIT_ID;
  if (outfit === 'starlight') outfit = DEFAULT_OUTFIT_ID;
  if (outfit === 'adventurer' && !ownsAdventurer) outfit = DEFAULT_OUTFIT_ID;
  d.equipment = {
    sword: equippedSword || ownedWeapons.length > 0,
    cloak: ownsAdventurer,
    amulet: bool(eq.amulet, fromV1),
    boots: bool(eq.boots, fromV1),
    crown: bool(eq.crown, false),
    weapon,
    outfit,
  };
  d.ownedWeapons = ownedWeapons;
  const rawSlots = Array.isArray(raw.skillSlots) ? raw.skillSlots : [];
  const slots: ActiveSkillId[] = [];
  for (const s of rawSlots) {
    if (isActiveSkillId(s) && slots.length < 3) slots.push(s);
  }
  for (const s of DEFAULT_SKILL_SLOTS) {
    if (slots.length >= 3) break;
    slots.push(s);
  }
  d.skillSlots = slots;
  const it = rec(raw.items);
  d.items = {
    herb: int(it.herb, 0, 0, ITEM_LIMITS.herb),
    potion: int(it.potion, fromV1 ? 2 : 0, 0, ITEM_LIMITS.potion),
    gel: int(it.gel, 0, 0, ITEM_LIMITS.gel),
    ear: int(it.ear, 0, 0, ITEM_LIMITS.ear),
    coin: int(it.coin, fromV1 ? 12 : 0, 0, ITEM_LIMITS.coin),
    ink: int(it.ink, 0, 0, ITEM_LIMITS.ink),
    scroll: int(it.scroll, 0, 0, ITEM_LIMITS.scroll),
    crown: int(it.crown, 0, 0, ITEM_LIMITS.crown),
  };
  const q = rec(raw.quest);
  const rawStage = int(q.stage, 0, 0, fromV1 ? 8 : 10);
  const mappedStage = fromV1 ? (V1_STAGE_MAP[rawStage] ?? 0) : rawStage;
  d.quest = {
    stage: Math.max(0, Math.min(10, mappedStage)),
    kills: int(q.kills, 0, 0, 9999),
    herbsPicked: int(q.herbsPicked, 0, 0, 1e6),
    totalKills: int(q.totalKills, 0, 0, 1e7),
    edgeTouched: int(q.edgeTouched, 0, 0, 99),
    portalUsed: bool(q.portalUsed, false),
  };
  if (raw.version >= 6) {
    const ranks = rec(raw.levels);
    for (const id of ['iron_sword', 'gale_dualblade'] as const) {
      if (ownedWeapons.includes(id)) d.levels[id] = int(ranks[id], 0, 0, MAX_REFINE);
    }
    d.side = normalizeQuest(raw.side, d.quest.stage);
  }
  const sh = rec(raw.strongholds);
  d.strongholds = defaultStrongholds();
  for (const s of STRONGHOLDS) {
    const src = rec(sh[s.id]);
    const base = d.strongholds[s.id]!;
    const level = int(src.anchorLevel, 1, 1, 2);
    const maxStab = STABILITY_MAX[level as 1 | 2];
    base.anchorLevel = level;
    base.captured = bool(src.captured, false);
    base.stability = base.captured ? int(src.stability, maxStab, 0, maxStab) : 0;
    base.nextYieldAbs = num(src.nextYieldAbs, 0, -1e6, 1e6);
    base.lastTideAbs = num(src.lastTideAbs, -999, -1e6, 1e6);
    base.supplyReadyAbs = num(src.supplyReadyAbs, 0, -1e6, 1e6);
  }
  const td = rec(raw.tide);
  const tid = typeof td.strongholdId === 'string' && STRONGHOLDS.some((s) => s.id === td.strongholdId) ? (td.strongholdId as StrongholdId) : null;
  const active = bool(td.active, false) && tid !== null && !!d.strongholds[tid]?.captured;
  d.tide = {
    active,
    strongholdId: active ? tid : null,
    timeLeft: active ? num(td.timeLeft, TIDE_DURATION, 1, TIDE_DURATION) : 0,
    waveTotal: active ? int(td.waveTotal, 3, 1, 9) : 0,
    waveLeft: active ? int(td.waveLeft, 3, 1, 9) : 0,
    damaged: active ? bool(td.damaged, false) : false,
  };
  d.nextTideAbs = num(raw.nextTideAbs, 21, 0, 1e6);
  const f = rec(raw.flags);
  const def = d.flags;
  d.flags = {
    firstKill: bool(f.firstKill, def.firstKill),
    firstRespawnSeen: bool(f.firstRespawnSeen, def.firstRespawnSeen),
    firstDeathSeen: bool(f.firstDeathSeen, def.firstDeathSeen),
    rewriteUnlocked: bool(f.rewriteUnlocked, def.rewriteUnlocked),
    rewriteTried: bool(f.rewriteTried, def.rewriteTried),
    bossDefeated: bool(f.bossDefeated, def.bossDefeated),
    firstPageFinalized: bool(f.firstPageFinalized, def.firstPageFinalized),
    endingSeen: bool(f.endingSeen, def.endingSeen),
    epilogue: bool(f.epilogue, def.epilogue),
    tidesDefended: int(f.tidesDefended, 0, 0, 1e6),
    tidesFailed: int(f.tidesFailed, 0, 0, 1e6),
    strongholdsLost: int(f.strongholdsLost, 0, 0, 1e6),
    // 旧档已自带装备并会火球：迁移时直接标记已购置/已换装/已学会，不再要求重新购买
    swordBought: fromV1 ? true : bool(f.swordBought, equippedSword),
    outfitBought: fromV1 ? true : bool(f.outfitBought, equippedCloak),
    fireLearned: fromV1 ? true : bool(f.fireLearned, false),
  };
  // v1.4：发现点 / 探索雾格 / 首次踏足区域（旧档缺省为空）
  const disc = rec(raw.discoveries);
  d.discoveries = {};
  for (const id of Object.keys(POI_BY_ID)) {
    const src = rec(disc[id]);
    d.discoveries[id] = {
      found: bool(src.found, false),
      opened: bool(src.opened, false),
      usedAbs: num(src.usedAbs, -999, -1e6, 1e6),
    };
  }
  d.explored = Array.from({ length: EXPLORE_GRID }, () => 0);
  if (Array.isArray(raw.explored)) {
    for (let i = 0; i < EXPLORE_GRID; i++) {
      d.explored[i] = int(raw.explored[i], 0, 0, (1 << EXPLORE_GRID) - 1);
    }
  }
  d.seenRegions = Array.isArray(raw.seenRegions)
    ? raw.seenRegions.filter((r): r is string => typeof r === 'string').slice(0, 32)
    : [];
  void f0;
  return d;
}

export function parseSaveJson(text: string, slot = 0): { ok: true; data: SaveData } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: '导入失败：不是合法的 JSON 文本' };
  }
  try {
    const data = normalizeSave(raw, slot);
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: `导入失败：${err instanceof Error ? err.message : String(err)}` };
  }
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function slotKey(i: number): string {
  return `${KEY_PREFIX}${i}`;
}

export function readSlot(i: number): SaveData | null {
  const ls = storage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(slotKey(i));
    if (!raw) return null;
    const res = parseSaveJson(raw, i);
    return res.ok ? res.data : null;
  } catch {
    return null;
  }
}

export function writeSlot(i: number, data: SaveData): boolean {
  const ls = storage();
  if (!ls) return false;
  try {
    if (!validInventory(data.items)) return false;
    const copy: SaveData = { ...data, version: SAVE_VERSION, slot: i, savedAt: Date.now() };
    ls.setItem(slotKey(i), JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

export function deleteSlot(i: number): void {
  const ls = storage();
  if (!ls) return;
  try {
    ls.removeItem(slotKey(i));
  } catch {
    /* ignore */
  }
}

export function listSlots(): (SaveData | null)[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => readSlot(i));
}

/** 最近保存的槽位（用于标题「继续游戏」） */
export function latestSlot(): { slot: number; data: SaveData } | null {
  let best: { slot: number; data: SaveData } | null = null;
  for (let i = 0; i < SLOT_COUNT; i++) {
    const d = readSlot(i);
    if (d && (!best || d.savedAt > best.data.savedAt)) best = { slot: i, data: d };
  }
  return best;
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
  const tag = data.flags.epilogue ? '后日谈' : data.flags.endingSeen ? '已通关' : stage;
  return `觉醒 Lv.${data.player.level} · 据点 ${caps}/4 · ${tag} · ${formatPlayTime(data.playTime)} · ${formatSavedAt(data.savedAt)}`;
}
