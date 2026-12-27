export interface InventorySkillRow {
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

export interface InventoryView {
  pending?: string;
  power?: number;
  guard?: number;
  setBonus?: number;
  preview?: string;
  tab: number;
  items: readonly { category?: number; action?: string; name: string; icon: number; count: number; desc: string }[];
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
    /** v1.6：当前时装显示名 */
    outfitName?: string;
  };
}

/** 行囊 / 技能 / 装备 / 角色 四页签面板布局（点击热区与绘制共用） */
export const INV_UI = Object.freeze({
  px: 24,
  py: 4,
  pw: 432,
  ph: 262,
  tabX: 40,
  tabY: 28,
  tabW: 92,
  tabH: 22,
  tabStep: 98,
  tabCount: 4,
  cx: 40,
  cy: 58,
  cw: 392,
  ch: 188,
  /** v1.6 技能页：左列 9 行 + 右侧详情/槽位/加点 */
  skillStep: 20,
  skillH: 19,
  skillListW: 190,
  detailX: 240,
  detailY: 58,
  detailW: 192,
  detailH: 188,
  slotBtnY: 164,
  slotBtnW: 58,
  slotBtnH: 24,
  slotBtnStep: 62,
  upgradeBtnY: 196,
  upgradeBtnW: 192,
  upgradeBtnH: 22,
} as const);
