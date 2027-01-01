import type { HuntRoll, ForgeTraits, KitView } from '../../data';

export interface InventorySkillRow {
  upgradeHint?: string;
  name: string;
  icon: number;
  cost: string;
  desc: string;
  locked?: boolean;
  rank: number;
  maxRank: number;
  /** 当前可加点（技能点足够、已解锁、未满级） */
  canUpgrade?: boolean;
  /** v1.6：技能类型与槽位归属 */
  id?: string;
  kind?: 'basic' | 'active' | 'passive';
  /** 已装备的槽位下标（0/1/2），未装备为 -1 */
  equippedSlot?: number;
}

export type WeaponPurchasePreview = Readonly<{ error: string; remainingCoins: number | null }>;

export type GearCard = Readonly<{
  honor?: ReturnType<typeof import('../../data').honorPreview>;
  serial?: number;
  locked?: boolean;
  traits?: ForgeTraits;
  id?: string;
  hunt?: HuntRoll;
  huntRank?:number;
  name: string;
  icon: number;
  desc: string;
  speed: number;
  crit: number;
  damage: number;
  family?: import('../../data').WeaponFamily;
  reach?: number;
  stroke?: Readonly<{ name: string; hint: string }>;
  option?: number;
  price?: number;
  owned: boolean;
}>;
export type BagCell = Readonly<{
  name: string;
  icon: number;
  desc: string;
  category: number;
  count: number;
  action?: string;
  gear?: GearCard;
  equipped?: boolean;
}>;
type EquipmentTotals = Readonly<{
  attack: number; spell: number; guard: number; hp: number; mana: number; speed: number; luck: number;
}>;
export interface InventoryView {
  worn?: EquipmentTotals;
  swap?: EquipmentTotals;
  grid?: readonly BagCell[];
  cursor?: number;
  filter?: number;
  current?: GearCard;
  choices?: readonly GearCard[];
  choice?: number;
  offhand?: import('../../data').Offhand;
  sheathed?: boolean;
  pending?: string;
  removal?: number;
  power?: number;
  guard?: number;
  attributes?: ReturnType<typeof import('../../data').equipmentAttributes>;
  growth?: import('../../data').PracticeGrowth;
  kit?: KitView;
  relicSet?: Readonly<{ blade: boolean; brush: boolean; bonus: number }>;
  preview?: string;
  tab: number;
  items: readonly {
    category?: number;
    action?: string;
    name: string;
    icon: number;
    count: number;
    desc: string;
  }[];
  brush?: Readonly<{ learned:boolean; mp:number; cooldown:number; stroke?:string }>;
  skills: readonly InventorySkillRow[];
  equips: readonly { slot: string; name: string; icon: number; desc: string; equipped?: boolean }[];
  stats: readonly { label: string; value: string }[];
  /** 实时余额与同一交易报价的只读预览，不改变库存。 */
  weaponBudget?: Readonly<{ coin: number; purchase: WeaponPurchasePreview | null }>;
  readHint: string | null;
  skillPoints: number;
  skillSel: number;
  skillMsg: string | null;
  touch?: boolean;
  /** v1.6：3 个技能槽当前装备的主动技能 id */
  skillSlots?: readonly string[];
  /** 角色页属性摘要 + 高清立绘 */
  hero?: {
    exp?: number;
    expNext?: number;
    level: number;
    hp: number;
    maxHp: number;
    mp: number;
    maxMp: number;
    swordDmg: number;
    fireDmg: number;
    kills: number;
    ink: number;
    captured: number;
    skillPoints: number;
    actor: number;
    /** true = 已换上旧冒险装；false = 还穿着现代冲锋衣（兼容旧字段） */
    outfit?: boolean;
    /** 未穿衣裤时显示存档保留的形象。 */
    outfitName?: string;
  };
}

export type Rect = readonly [number, number, number, number];
export function weaponPage(count: number, choice: number) {
  const size = count > 10 ? 9 : 10;
  const start = Math.floor(choice / size) * size;
  return { start, size, next: start + size < count ? start + size : 0 };
}

export const INV_UI = Object.freeze({
  px: 6,
  py: 4,
  pw: 468,
  ph: 262,
  tabCount: 5,
  brush: (i: number): Rect => [215, 74 + i * 53, 248, 48],
  tab: (i: number): Rect => [10 + i * 57, 7, 56, 39],
  close: [405, 7, 64, 39],
  filter: (i: number): Rect => [12 + i * 46, 47, 45, 39],
  cell: (i: number): Rect => [12 + (i % 5) * 46, 86 + Math.floor(i / 5) * 46, 44, 44],
  page: (i: number): Rect => [150 + i * 47, 224, 44, 39],
  skillPage: [12,208,228,46] as Rect,
  skill: (i: number): Rect => [12 + (i % 3) * 77, 50 + Math.floor(i / 3) * 52, 74, 49],
  slot: (i: number): Rect => [255 + i * 70, 164, 67, 41],
  discard: [255, 156, 207, 44],
  action: [255, 214, 207, 42],
  confirm: [328, 214, 134, 42],
  removeMain: [255, 214, 47, 42],
  shield: [305, 214, 49, 42],
  maintain: [357, 214, 48, 42],
  equip: [328, 214, 76, 42],
  lock: [408, 214, 54, 42],
  cancel: [255, 214, 69, 42],
  gear: (i: number): Rect => [12 + i * 46, 50, 44, 40],
  option: (i: number): Rect => [12 + (i % 5) * 46, 107 + Math.floor(i / 5) * 60, 44, 58],
} as const);
