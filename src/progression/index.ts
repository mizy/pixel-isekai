import { templateMap, type Teacher } from '../data';
import { createPractice } from './practice';
export { practiceAction, type PracticeAction } from './practice';
import {
  readPractice, practiceGrowth, type PracticeHistory, type PracticeGrowth,
  ACTIVE_SKILL_IDS, ACTIVE_SKILL_BY_ID, fitsSkillWeapon, type WeaponFamily,
  ACTIVE_SKILL_RANK_KEY,
  DEFAULT_SKILL_SLOTS,
  combatSlots,
  SKILL_SLOT_KEYS,
  isActiveSkillId,
  type ActiveSkillId,
} from '../data';

export type ExperienceSnapshot = Readonly<{ level: number; exp: number; expNext: number }>;

function threshold(level: number) {
  return level === 1 ? 40 : 30 + level * 18;
}

function advance({ level, exp, expNext }: ExperienceSnapshot, amount: number): ExperienceSnapshot {
  if (![amount, exp, level, expNext, exp + amount].every(Number.isSafeInteger)
    || amount < 0 || exp < 0 || expNext <= 0 || level < 1)
    throw new RangeError('Invalid experience');
  exp += amount;
  while (exp >= expNext) {
    exp -= expNext;
    level++;
    expNext = threshold(level);
  }
  return { level, exp, expNext };
}

export function gainExperience(
  player: ExperienceSnapshot & Readonly<{ maxHp: number; maxMp: number }>,
  amount: number,
) {
  const next = advance(player, amount);
  const levels = next.level - player.level;
  return { ...next, maxHp: player.maxHp + levels * 15, maxMp: player.maxMp + levels * 5 };
}

export type SkillRankKey = (typeof ACTIVE_SKILL_RANK_KEY)[ActiveSkillId] | 'slash' | 'ward' | 'step';
export type SkillAccess = Readonly<{
  sword: boolean;
  family?: WeaponFamily;
  lessons?: readonly ActiveSkillId[];
  hasFireball: boolean;
  rewriteUnlocked: boolean;
  level: number;
}>;

export function skillUnlocked(key: SkillRankKey, access: SkillAccess, checkWeapon=true): boolean {
  if (key === 'slash') return access.sword;
  if (key === 'ward') return access.level >= 2;
  if (key === 'step') return true;
  const id = activeSkill(key);
  if (!id) return false;
  const { level, learned } = ACTIVE_SKILL_BY_ID[id];
  const hand = access.sword ? access.family ?? 'sword' : undefined;
  const known = learned ? access[learned] : access.lessons?.includes(id);
  return !!known && (!level || access.level >= level) && (!checkWeapon || fitsSkillWeapon(id, hand));
}

function activeSkill(key: SkillRankKey) {
  return ACTIVE_SKILL_IDS.find((id) => ACTIVE_SKILL_RANK_KEY[id] === key);
}

export type SkillSlotPlan =
  | Readonly<{ kind: 'invalid' }>
  | Readonly<{ kind: 'fixed' }>
  | Readonly<{ kind: 'locked'; id: ActiveSkillId }>
  | Readonly<{ kind: 'assign'; id: ActiveSkillId; slots: readonly ActiveSkillId[] }>;

export function planSkillSlot(
  key: SkillRankKey | undefined,
  slot: number,
  slots: readonly ActiveSkillId[],
  access: SkillAccess,
): SkillSlotPlan {
  if (!key || !Number.isInteger(slot) || slot < 0 || slot >= SKILL_SLOT_KEYS.length || !slots[slot])
    return { kind: 'invalid' };
  const id = activeSkill(key);
  if (!id || id === 'rewrite') return { kind: 'fixed' };
  if (!skillUnlocked(key, access)) return { kind: 'locked', id };
  const next = slots.slice();
  const previous = slots.indexOf(id);
  if (previous >= 0) next[previous] = slots[slot];
  next[slot] = id;
  return { kind: 'assign', id, slots: next };
}

export type SkillUpgradePlan =
  | Readonly<{ kind: 'locked'; id: ActiveSkillId | undefined }>
  | Readonly<{ kind: 'max' }>
  | Readonly<{ kind: 'noPoints' }>
  | Readonly<{ kind: 'upgrade'; rank: number; points: number }>;

export function planSkillUpgrade(
  key: SkillRankKey | Attribute,
  access: SkillAccess,
  rank: number,
  points: number,
  maxRank: number,
): SkillUpgradePlan {
  if (key === 'rewrite') return { kind: 'locked', id: 'rewrite' };
  if (key !== 'power' && key !== 'guard' && !skillUnlocked(key, access, false)) return { kind: 'locked', id: activeSkill(key) };
  if (rank >= maxRank) return { kind: 'max' };
  if (points <= 0) return { kind: 'noPoints' };
  return { kind: 'upgrade', rank: rank + 1, points: points - 1 };
}

export const SKILL_MAX_RANK = 3;
export type Attribute = 'power' | 'guard';
type SkillSnapshot = Readonly<{
  skills: Readonly<Record<SkillRankKey, number> & Partial<Record<Attribute, number>>>;
  skillPoints: number;
  skillSlots: readonly ActiveSkillId[];
}>;

export type ProgressionSnapshot = SkillSnapshot & ExperienceSnapshot & Readonly<{lessons:readonly ActiveSkillId[]}> &
  Readonly<{practice:PracticeHistory;growth:PracticeGrowth}>;
type SavedProgression = SkillSnapshot & Partial<Pick<ProgressionSnapshot, 'lessons'>> & Partial<Pick<ExperienceSnapshot, 'level' | 'exp'>> & Readonly<{practice?: PracticeHistory}>;

function snapshot({ lessons=[], skills, skillPoints, skillSlots, level = 1, exp = 0, practice }: SavedProgression): ProgressionSnapshot {
  // Earlier level-one saves could accumulate up to 47 XP before promotion.
  const next = advance({ level, exp, expNext: threshold(level) }, 0);
  const history=readPractice(practice,level) ??
    Object.freeze({from:next.level,encounters:0,recent:Object.freeze([])});
  return Object.freeze({
    ...next, practice:history, growth:practiceGrowth(history,next.level),
    lessons: Object.freeze([...new Set(lessons)]),
    skills: Object.freeze({ ...skills }),
    skillPoints: skillPoints + (next.level - level),
    skillSlots: Object.freeze(combatSlots(skillSlots)),
  });
}

function startingProgression(): ProgressionSnapshot {
  return snapshot({
    skills: { slash: 0, fire: 0, ward: 0, step: 0, rewrite: 0, jumpSlash: 0, starlight: 0, gust: 0, crescent: 0, ...templateMap(()=>0), parry: 0, dodge: 0 },
    skillPoints: 0,
    skillSlots: DEFAULT_SKILL_SLOTS,
  });
}

export function createProgression() {
  let state = startingProgression();
  const {prepare,settle, ...practiceControls}=createPractice();
  const training=Object.freeze(practiceControls);

  let preview: { key: SkillRankKey | Attribute; before: ProgressionSnapshot } | undefined;
  function pending() {
    return preview?.before === state ? preview.key : undefined;
  }
  function allocate(key: SkillRankKey | Attribute, access: SkillAccess) {
    const rank = state.skills[key] ?? 0;
    const plan = planSkillUpgrade(key, access, rank, state.skillPoints, SKILL_MAX_RANK);
    if (plan.kind !== 'upgrade') return plan.kind;
    if (pending() !== key) {
      preview = { key, before: state };
      return 'preview';
    }
    preview = undefined;
    const skills = Object.freeze({ ...state.skills, [key]: plan.rank });
    state = Object.freeze({ ...state, skills, skillPoints: plan.points });
    return 'confirmed';
  }

  function prepareExperience(amount: number) {
    const before = state;
    const next = advance(before, amount);
    const levels = next.level - before.level;
    const skillPoints = before.skillPoints + levels;
    if (!Number.isSafeInteger(skillPoints)) throw new RangeError('Invalid skill points');
    return Object.freeze({
      levels,
      commit() {
        if (state !== before) throw new Error('Stale experience plan');
        const practice=amount>0 ? prepare(before.practice) : before.practice;
        state = Object.freeze({ ...before, ...next, skillPoints, practice, growth:practiceGrowth(practice,next.level) });
        if (amount>0) settle();
      },
    });
  }

  function grantPoints(amount: number) {
    const skillPoints = state.skillPoints + amount;
    if (!Number.isSafeInteger(skillPoints) || skillPoints < 0 || amount <= 0) return false;
    state = Object.freeze({ ...state, skillPoints });
    return true;
  }

  /** Prepare a reversible one-time skill point settlement for an application transaction. */
  function preparePoints(amount: number) {
    const before = state;
    const skillPoints = before.skillPoints + amount;
    const valid = () => state === before && Number.isSafeInteger(amount) && amount > 0
      && Number.isSafeInteger(before.skillPoints) && before.skillPoints >= 0
      && Number.isSafeInteger(skillPoints) && skillPoints <= 999;
    let applied: ProgressionSnapshot | undefined;
    return {
      valid,
      apply() {
        if (!valid()) throw new Error('Invalid skill point reward');
        applied = Object.freeze({ ...before, skillPoints });
        state = applied;
      },
      rollback() {
        if (applied && state === applied) state = before;
        applied = undefined;
      },
    };
  }

  function assign(key: SkillRankKey | undefined, slot: number, access: SkillAccess) {
    const plan = planSkillSlot(key, slot, state.skillSlots, access);
    if (plan.kind === 'assign') state = Object.freeze({ ...state, skillSlots: Object.freeze(plan.slots) });
    return plan;
  }

  function upgrade(key: SkillRankKey, access: SkillAccess) {
    const plan = planSkillUpgrade(key, access, state.skills[key], state.skillPoints, SKILL_MAX_RANK);
    if (plan.kind === 'upgrade') {
      const skills = Object.freeze({ ...state.skills, [key]: plan.rank });
      state = Object.freeze({ ...state, skills, skillPoints: plan.points });
    }
    return plan;
  }

  function debugSetSlot(slot: number, id: ActiveSkillId) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= SKILL_SLOT_KEYS.length || !isActiveSkillId(id) || id === 'rewrite') return;
    const slots = state.skillSlots.map((current, i) => i === slot ? id : current);
    state = Object.freeze({ ...state, skillSlots: Object.freeze(slots) });
  }

  function availableLessons(teacher: Teacher) {
    return ACTIVE_SKILL_IDS.filter(id=>{
      const def=ACTIVE_SKILL_BY_ID[id];
      return !def.learned && def.teacher===teacher && (def.level??1)<=state.level && !state.lessons.includes(id);
    });
  }

  return Object.freeze({
    read: () => state,
    availableLessons,
    study(teacher: Teacher, offered: readonly ActiveSkillId[], save:()=>boolean) {
      const before=state;
      const eligible=availableLessons(teacher).filter(id=>offered.includes(id));
      if(!eligible.length)return false;
      const next=Object.freeze({...state,lessons:Object.freeze([...state.lessons,...eligible])});
      state=next;
      let saved=false;
      try { saved=save(); return saved; }
      finally { if(!saved && state===next) state=before; }
    },
    training,
    reset() { state = startingProgression(); training.clear(); },
    restore(value: SavedProgression) {
      const practice=value.level===undefined ? state.practice : value.practice;
      state = snapshot({ lessons:state.lessons, level: state.level, exp: state.exp, ...value, practice });
      if (value.level!==undefined) training.clear();
    },
    allocate,
    pending,
    cancel() { preview = undefined; },
    prepareExperience,
    grantPoints,
    preparePoints,
    assign,
    upgrade,
    debugSetSlot,
  });
}
