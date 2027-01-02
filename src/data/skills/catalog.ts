// Unlock requirements belong to the same entry used by equipment, the HUD,
// the live player and detached fighters. Spending still belongs to the actor.
import { templateSkills } from './templates';
import type { WeaponFamily } from '../equipment/weapons';
import { freezeData } from '../schemas/catalog';
import type { SpellElement } from '../effects/presets';

export const FIREBALL_LIFETIME = 1.15;
export const FIREBALL_SPEED = 205;
export const ARROW_SPEED = 280;
export const ARROW_LIFETIME = .6;
export const FIREBALL_RANGE = FIREBALL_SPEED * Math.round(FIREBALL_LIFETIME * 1000) / 1000;
export const ARROW_RANGE = ARROW_SPEED * ARROW_LIFETIME;
export const VOLLEY_TAIL = .56;

export const teachers = Object.freeze({ geln:'格伦', luna:'露娜', aila:'艾拉' });
export type Teacher = keyof typeof teachers;
export type TemplateAction = Readonly<{kind:'launch';body:'stone'} | {kind:'pulse';radius:number}>;
export { templateSkills };
export type TemplateId = typeof templateSkills[number]['id'];
export const templateIds = Object.freeze(templateSkills.map(s=>s.id));
export function templateMap<T>(f:(id:TemplateId)=>T){
  return Object.fromEntries(templateIds.map(id=>[id,f(id)])) as Record<TemplateId,T>;
}
export type ActiveSkillId = TemplateId | 'fire' | 'rewrite' | 'jump_slash' | 'starlight' | 'gust' | 'crescent' | 'parry' | 'dodge';

export function fitsSkillWeapon(id: ActiveSkillId, family?: WeaponFamily) {
  const allowed = ACTIVE_SKILL_BY_ID[id]?.families;
  return !allowed || (!!family && allowed.includes(family));
}

export type ActiveSkillDef = Readonly<{
  id: ActiveSkillId;
  teacher: Teacher;
  action?: TemplateAction;
  families?: readonly WeaponFamily[];
  level?: number;
  learned?: 'hasFireball' | 'rewriteUnlocked';
  presentation?: SpellElement;
  name: string;
  /** 触屏按钮上的短名（2 字以内） */
  short: string;
  icon: number;
  /** 基础 MP 消耗 */
  mp: number;
  /** 基础冷却（秒），随技能等级缩短 */
  cooldown: number;
  /** 前摇（秒） */
  windup: number;
  /** 后摇（秒） */
  recover: number;
  color: string;
  /** 解锁提示（技能页/浮动提示） */
  unlockHint: string;
  desc: string;
}>;

export const ACTIVE_SKILLS: readonly ActiveSkillDef[] = Object.freeze(freezeData([
  {
    id: 'fire', teacher:'luna',
    learned: 'hasFireball',
    presentation: 'fire',
    name: '火球术',
    short: '火球',
    icon: 16,
    mp: 4,
    cooldown: 0.55,
    windup: 0.08,
    recover: 0.12,
    color: '#ffb066',
    unlockHint: '去星辉魔法塔前找露娜（免费）',
    desc: '低耗追踪火球，普攻收招后补射（每级 +2 伤害）',
  },
  {
    id: 'rewrite', teacher:'aila',
    learned: 'rewriteUnlocked',
    name: '像素改写',
    short: '改写',
    icon: 17,
    mp: 6,
    cooldown: 6,
    windup: 0.06,
    recover: 0.12,
    color: '#c9b8ff',
    unlockHint: '在西北遗迹拜访艾拉后解锁',
    desc: '屏障挡下一次伤害，定身周围小怪并清除附近敌方弹道',
  },
  {
    id: 'jump_slash', teacher:'geln',
    families: ['sword','spear','staff','fist'],
    name: '跳斩',
    short: '跳斩',
    icon: 18,
    mp: 5,
    cooldown: 4.5,
    windup: 0.12,
    recover: 0.18,
    color: '#ffd27a',
    unlockHint: '需装备剑、双刃、枪、棍或拳套',
    desc: '向锁定目标短位移跃起，落地横斩范围伤害并击退',
  },
  {
    id: 'starlight', teacher:'luna',
    level: 2,
    name: '星辉护体',
    short: '护体',
    icon: 19,
    mp: 8,
    cooldown: 12,
    windup: 0.08,
    recover: 0.14,
    color: '#9be6ff',
    unlockHint: '觉醒度 Lv.2 解锁',
    desc: '星辉护盾挡下一次伤害、震退周围魔物，适合连段收招后保护自己。',
  },
  {
    id: 'gust', teacher:'geln',
    level: 2,
    name: '疾风步',
    short: '疾风',
    icon: 20,
    mp: 4,
    cooldown: 3.2,
    windup: 0.04,
    recover: 0.1,
    color: '#a6ffd0',
    unlockHint: '觉醒度 Lv.2 解锁',
    desc: '按住方向疾冲；不推方向时自动对准锁定目标。路径斩击，短暂无敌，可切入后接普攻。',
  },
  {
    id: 'crescent', teacher:'geln',
    level: 2,
    families: ['sword','spear'],
    name: '月牙斩',
    short: '月斩',
    icon: 21,
    mp: 7,
    cooldown: 5.5,
    windup: 0.1,
    recover: 0.18,
    color: '#bfe9ff',
    unlockHint: 'Lv.2 · 需装备剑、双刃或长枪',
    desc: '大范围扇斩，重击退与长顿帧。适合疾风步切入后接连段。',
  },
  {
    id: 'parry', teacher:'geln', name:'盾反', short:'盾反', icon:5, mp:0, cooldown:2, windup:0, recover:0.2,
    color:'#9fefff', unlockHint:'通用 · 无武器限制',
    desc:'短按 0.2 秒内挡一次，反击近身敌人。长按转为举盾，减伤 65%，松开解除。',
  },
  {
    id: 'dodge', teacher:'geln', name:'闪避', short:'闪避', icon:11, mp:0, cooldown:1.8, windup:0, recover:0.16,
    color:'#adebff', unlockHint:'通用 · 无武器限制',
    desc:'按方向闪避，静止时后撤。无敌 0.30 秒，不耗魔、无伤害。',
  },
  ...templateSkills.map(def=>({...def,unlockHint:''})),
] satisfies ActiveSkillDef[]).map((def:ActiveSkillDef)=>Object.freeze({
  ...def, unlockHint: [teachers[def.teacher]+'教学', def.level && 'Lv.'+def.level,
    def.families && def.unlockHint].filter(Boolean).join(' · ')
})));

export const ACTIVE_SKILL_BY_ID = Object.freeze(Object.fromEntries(
  ACTIVE_SKILLS.map((s) => [s.id, s]),
) as Record<ActiveSkillId, ActiveSkillDef>);

export const ACTIVE_SKILL_IDS = Object.freeze(ACTIVE_SKILLS.map((s) => s.id));

export const DEFAULT_SKILL_SLOTS: readonly ActiveSkillId[] = Object.freeze(['fire', 'starlight', 'dodge']);

/** 3 个技能槽对应的键盘按键（K / L / U） */
export const SKILL_SLOT_KEYS = Object.freeze(['k', 'l', 'u'] as const);
export const SKILL_SLOT_LABELS = Object.freeze(['K', 'L', 'U'] as const);

/** 主动技能 → 存档 skills 字段 */
export const ACTIVE_SKILL_RANK_KEY = Object.freeze({
  fire: 'fire',
  rewrite: 'rewrite',
  jump_slash: 'jumpSlash',
  starlight: 'starlight',
  gust: 'gust',
  crescent: 'crescent',
  ...templateMap(id=>id), parry: 'parry', dodge: 'dodge',
} as const);

export function isActiveSkillId(v: unknown): v is ActiveSkillId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(ACTIVE_SKILL_BY_ID, v);
}

// Preserve valid slot positions when loading a legacy brush or duplicate.
export function combatSlots(raw: readonly unknown[]): ActiveSkillId[] {
  const used = new Set<ActiveSkillId>();
  const slots = DEFAULT_SKILL_SLOTS.map((_, i) => {
    const id = raw[i];
    if (!isActiveSkillId(id) || id === 'rewrite' || used.has(id)) return;
    used.add(id);
    return id;
  });
  return slots.map((id, i) => {
    if (id) return id;
    const preferred = DEFAULT_SKILL_SLOTS[i]!;
    const next = used.has(preferred) ? DEFAULT_SKILL_SLOTS.find(s => !used.has(s))! : preferred;
    used.add(next);
    return next;
  });
}
