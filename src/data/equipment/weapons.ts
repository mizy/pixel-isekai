import { freezeData } from '../schemas/catalog';
/**
 * 武器表（v1.6）：玩家已装备/持有的武器决定普攻 3 段连击的数值、速度、范围、击退与特效颜色。
 * 只描述数据，不持有状态；持有/装备状态存于 Game（并进入存档 v5 的 ownedWeapons / equipment.weapon）。
 */
export type WeaponId = 'apprentice_sword' | 'iron_sword' | 'gale_dualblade';

export interface WeaponDef {
  readonly id: WeaponId;
  readonly name: string;
  /** 行囊/图标表索引（assets/ui/icons.png，16×16/格） */
  readonly icon: number;
  /** 购置价（金币）；学徒短剑由格伦的铁匠铺剧情购置 */
  readonly price: number;
  /** 基础攻击加成（计入普攻基础伤害） */
  readonly atkBonus: number;
  /** 攻击速度倍率：>1 更快（缩短每段前摇/后摇与连段输入间隔） */
  readonly speed: number;
  /** 3 段连击的伤害倍率（每段乘普攻基础伤害） */
  readonly comboScale: readonly [number, number, number];
  /** 每段攻击范围倍率（基准 34px） */
  readonly reach: number;
  /** 每段扇形判定阈值（单位向量点积；越小越宽） */
  readonly arcDot: readonly [number, number, number];
  /** 每段击退倍率 */
  readonly knockback: number;
  /** 每段额外顿帧（秒）；负值为更轻快 */
  readonly stagger: number;
  /** 基础暴击率（0..1） */
  readonly crit: number;
  /** 剑光/特效主色与高光色 */
  readonly color: string;
  readonly accent: string;
  readonly desc: string;
}

export const WEAPONS: readonly WeaponDef[] = freezeData([
  {
    id: 'apprentice_sword',
    name: '学徒短剑',
    icon: 4,
    price: 12,
    atkBonus: 2,
    speed: 1,
    comboScale: [1, 1.15, 1.65],
    reach: 1,
    arcDot: [0.05, -0.15, -0.5],
    knockback: 1,
    stagger: 0,
    crit: 0.1,
    color: '#dffcff',
    accent: '#7fe7ff',
    desc: '裂痕短剑 · 均衡 3 段连击，第 3 段收招重击',
  },
  {
    id: 'iron_sword',
    name: '铁剑',
    icon: 4,
    price: 30,
    atkBonus: 5,
    speed: 0.86,
    comboScale: [1.1, 1.25, 1.9],
    reach: 1.08,
    arcDot: [0.1, -0.12, -0.45],
    knockback: 1.4,
    stagger: 0.012,
    crit: 0.12,
    color: '#ffe7b0',
    accent: '#ff9d4a',
    desc: '重刃 · 攻速较慢，攻击 +5，第 3 段击退与顿帧更重',
  },
  {
    id: 'gale_dualblade',
    name: '疾风双刃',
    icon: 4,
    price: 24,
    atkBonus: 3,
    speed: 1.28,
    comboScale: [0.92, 1.08, 1.45],
    reach: 0.95,
    arcDot: [0.0, -0.2, -0.6],
    knockback: 0.75,
    stagger: -0.006,
    crit: 0.22,
    color: '#dcffd4',
    accent: '#9af0a0',
    desc: '轻双刃 · 攻速快、暴击高，适合快速接连段',
  },
]);

export const WEAPON_BY_ID: Readonly<Record<WeaponId, WeaponDef>> = Object.freeze(Object.fromEntries(
  WEAPONS.map((w) => [w.id, w]),
) as Record<WeaponId, WeaponDef>);

export const DEFAULT_WEAPON_ID: WeaponId = 'apprentice_sword';

export function isWeaponId(v: unknown): v is WeaponId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(WEAPON_BY_ID, v);
}

export type ForgeWeapon = Exclude<WeaponId, 'apprentice_sword'>;
export type WeaponLevels = Record<ForgeWeapon, number>;
export const MAX_REFINE = 2;

export function resolveWeaponStats(id: WeaponId, levels: WeaponLevels): WeaponDef {
  const base = WEAPON_BY_ID[id];
  if (id === 'apprentice_sword' || !levels[id]) return base;
  const level = levels[id];
  return {
    ...base,
    name: `${base.name} +${level}`,
    atkBonus: base.atkBonus + (id === 'iron_sword' ? 2 * level : 0),
    crit: base.crit + (id === 'gale_dualblade' ? 0.08 * level : 0),
  };
}
