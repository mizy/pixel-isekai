/**
 * 时装/外观表（v1.6）：把原有的 hero（旧冒险装）与 hero-civil（现代冲锋衣）抽成 outfit 列表，
 * 供地图小人、对话头像、角色页立绘与装备页统一读取。后续新增时装只需在此登记并接入资产。
 */
export type OutfitId = 'civil' | 'adventurer' | 'starlight';

export interface OutfitDef {
  id: OutfitId;
  name: string;
  /** 装备页/角色页显示名 */
  title: string;
  /** 行走表：hero-civil 或 hero（assets.heroCivil / assets.sprites.hero） */
  sheet: 'hero' | 'hero-civil';
  /** 对话头像索引：16 = hero-civil 高清头像，0 = hero */
  portrait: number;
  /** 角色页立绘：heroFullbody 或 heroCivilFullbody */
  fullbody: 'hero' | 'hero-civil';
  /** 生命上限加成（旧冒险装 +10） */
  hpBonus: number;
  desc: string;
  /** false = 后续时装预留（暂不可获得） */
  available: boolean;
}

export const OUTFITS: OutfitDef[] = [
  {
    id: 'civil',
    name: '现代冲锋衣',
    title: '灰橙冲锋衣',
    sheet: 'hero-civil',
    portrait: 16,
    fullbody: 'hero-civil',
    hpBonus: 0,
    desc: '灰橙拼色冲锋衣 + 深色卫衣 + 牛仔裤 + 运动鞋',
    available: true,
  },
  {
    id: 'adventurer',
    name: '旧冒险装',
    title: '蓝斗篷旧冒险装',
    sheet: 'hero',
    portrait: 0,
    fullbody: 'hero',
    hpBonus: 10,
    desc: '蓝斗篷青镶边 + 束腰衣 + 棕靴 · 生命上限 +10',
    available: true,
  },
  {
    id: 'starlight',
    name: '星辉旅装',
    title: '星辉旅装（预留）',
    sheet: 'hero',
    portrait: 0,
    fullbody: 'hero',
    hpBonus: 0,
    desc: '后续时装扩展位（暂未实装）',
    available: false,
  },
];

export const OUTFIT_BY_ID: Record<OutfitId, OutfitDef> = Object.fromEntries(
  OUTFITS.map((o) => [o.id, o])
) as Record<OutfitId, OutfitDef>;

export const DEFAULT_OUTFIT_ID: OutfitId = 'civil';

export function isOutfitId(v: unknown): v is OutfitId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(OUTFIT_BY_ID, v);
}
