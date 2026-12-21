// localStorage 自动存档 / 槽位 / 导出导入（无外部依赖）
import { STABILITY_MAX, STRONGHOLDS, TIDE_DURATION, type StrongholdId } from './strongholds';

export const SAVE_VERSION = 1;
export const SLOT_COUNT = 3;
const KEY_PREFIX = 'pixel-isekai-save-slot-';

export interface SkillRanks {
  slash: number;
  fire: number;
  ward: number;
  step: number;
  rewrite: number;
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
  equipment: { sword: boolean; cloak: boolean; amulet: boolean; boots: boolean; crown: boolean };
  items: { herb: number; potion: number; gel: number; ear: number; coin: number; ink: number; scroll: number; crown: number };
  quest: { stage: number; kills: number; herbsPicked: number; totalKills: number; edgeTouched: number; portalUsed: boolean };
  strongholds: Record<StrongholdId, StrongholdSave>;
  tide: TideSave;
  nextTideAbs: number;
  flags: SaveFlags;
}

export const STAGE_LABELS = [
  '登记冒险者',
  '清剿魔物',
  '调查腐朽地牢',
  '拜访觉醒者',
  '落墨定稿',
  '守夜',
  '地牢深处',
  '终章 · 第 0 笔',
  '后日谈',
];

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
    player: { x: 38 * 16 + 8, y: 45 * 16 + 8, dir: 'down', level: 1, exp: 0, hp: 110, mp: 30 },
    skillPoints: 0,
    skills: { slash: 0, fire: 0, ward: 0, step: 0, rewrite: 0 },
    equipment: { sword: true, cloak: true, amulet: true, boots: true, crown: false },
    items: { herb: 0, potion: 2, gel: 0, ear: 0, coin: 12, ink: 0, scroll: 0, crown: 0 },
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
    },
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
  if (typeof raw.version !== 'number') throw new Error('缺少存档版本号');
  if (raw.version > SAVE_VERSION) throw new Error(`存档版本过新（v${raw.version}），当前仅支持 v${SAVE_VERSION}`);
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
  d.player = {
    x: num(p.x, d.player.x, 0, 95 * 16),
    y: num(p.y, d.player.y, 0, 95 * 16),
    dir: ['down', 'up', 'left', 'right'].includes(str(p.dir, 'down')) ? str(p.dir, 'down') : 'down',
    level: int(p.level, 1, 1, 99),
    exp: num(p.exp, 0, 0, 1e7),
    hp: num(p.hp, 110, 1, 1e5),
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
  };
  const eq = rec(raw.equipment);
  d.equipment = {
    sword: bool(eq.sword, true),
    cloak: bool(eq.cloak, true),
    amulet: bool(eq.amulet, true),
    boots: bool(eq.boots, true),
    crown: bool(eq.crown, false),
  };
  const it = rec(raw.items);
  d.items = {
    herb: int(it.herb, 0, 0, 9999),
    potion: int(it.potion, 2, 0, 9999),
    gel: int(it.gel, 0, 0, 9999),
    ear: int(it.ear, 0, 0, 9999),
    coin: int(it.coin, 12, 0, 999999),
    ink: int(it.ink, 0, 0, 999999),
    scroll: int(it.scroll, 0, 0, 99),
    crown: int(it.crown, 0, 0, 99),
  };
  const q = rec(raw.quest);
  d.quest = {
    stage: int(q.stage, 0, 0, 8),
    kills: int(q.kills, 0, 0, 9999),
    herbsPicked: int(q.herbsPicked, 0, 0, 1e6),
    totalKills: int(q.totalKills, 0, 0, 1e7),
    edgeTouched: int(q.edgeTouched, 0, 0, 99),
    portalUsed: bool(q.portalUsed, false),
  };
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
  };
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
