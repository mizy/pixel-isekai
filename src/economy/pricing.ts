import type { StrongholdSave } from '../data';
import {
  MAX_REFINE, isForgeWeapon,
  SHOP,
  RECIPE_COSTS,
  REPAIR_COST,
  STABILITY_MAX,
  WEAPON_BY_ID,
  type ForgeWeapon, type CopyId,
  type WeaponId,
  type WeaponLevels,
} from '../data';
import { validInventory, type Inventory } from '../inventory';
import { advanceQuest, type Branch, type QuestState } from '../quests';

export const POTION_PRICE = SHOP.potion;
export const SELL_PRICES = SHOP.sell;
export type Material = keyof typeof SELL_PRICES;
type Resource = Material | 'coin';
export const RESOURCE = SHOP.names;
export const SOURCE = SHOP.sources;
export type Cost = Partial<Record<Resource, number>>;
export type Action =
  | { kind: 'temper'; branch: 'wind' | 'edge' }
  | { kind: 'sell'; item: Material }
  | { kind: 'potion' | 'brew' }
  | { kind: 'buy'; id: Exclude<WeaponId,'apprentice_sword'> }
  | { kind: 'upgrade'; id: ForgeWeapon }
  | { kind: 'forge'; id: ForgeWeapon; copySlot?: number | null }
  | { kind: 'repair'; material: boolean }
  | { kind: 'story'; branch: Branch };

export interface Economy {
  items: Readonly<Inventory>;
  ownedWeapons: readonly WeaponId[];
  levels: Readonly<WeaponLevels>;
  reserve: number;
  spearFull?: boolean;
  copySlot?: number | null;
  stage: number;
  side: QuestState;
  pondUnderAttack: boolean;
  anchor?: Readonly<StrongholdSave>;
}

const { forge: forgeCosts, upgrade } = RECIPE_COSTS;

// 预览与提交都以当前快照调用。只有成功结果才带可应用的完整变更。
export function quoteAction(s: Economy, a: Action) {
  const items = { ...s.items };
  const levels = { ...s.levels };
  const ownedWeapons = [...s.ownedWeapons];
  let side = s.side;
  let stability = s.anchor?.stability;
  let duplicate: CopyId | undefined;
  let equip: WeaponId | undefined;
  let cost: Cost = {};
  let error = '';
  let result = '';
  switch (a.kind) {
    case 'temper':
      if (a.branch !== 'wind' && a.branch !== 'edge') {
        error = '未知长枪词条';
        break;
      }
      cost = { ...RECIPE_COSTS.temper[a.branch] };
      if (!ownedWeapons.includes('traveler_spear') || !ownedWeapons.includes('apprentice_sword'))
        error = '先取得旅者长枪';
      else if (s.spearFull) error = '普通长枪栏已满，请先分解';
      result = '打造长枪';
      break;
    case 'sell':
      if (!Object.hasOwn(SELL_PRICES, a.item)) {
        error = '只能出售素材';
        break;
      }
      cost = { [a.item]: 1 };
      items.coin += SELL_PRICES[a.item];
      result = `卖出 ${RESOURCE[a.item]} +${SELL_PRICES[a.item]} 金币`;
      break;
    case 'brew':
    case 'potion':
      cost = a.kind === 'brew' ? { ...RECIPE_COSTS.brew } : { coin: POTION_PRICE };
      items.potion++;
      result = `${a.kind === 'brew' ? '炼制' : '买入'} 回复药水 ×1`;
      break;
    case 'repair': {
      const st = s.anchor;
      cost = a.material ? { ...SHOP.repair } : { coin: REPAIR_COST };
      if (!st?.captured) error = '请先落墨';
      else if (st.stability >= STABILITY_MAX[st.anchorLevel as 1 | 2]) error = '稳定度已满';
      else stability = st.stability + 1;
      result = '修补完成 · 稳定度 +1';
      break;
    }
    case 'buy':
    case 'forge':
    case 'upgrade': {
      if (a.kind==='buy' && Object.hasOwn(WEAPON_BY_ID,a.id) && !isForgeWeapon(a.id)) {
        if (ownedWeapons.includes(a.id)) error='已经持有，无需重复购买';
        else if (!ownedWeapons.includes('apprentice_sword')) error='先找格伦买学徒短剑';
        else {
          cost={coin:WEAPON_BY_ID[a.id].price};
          ownedWeapons.push(a.id);
          equip=a.id;
          result='取得并装备 '+WEAPON_BY_ID[a.id].name;
        }
        break;
      }
      if (!Object.hasOwn(forgeCosts, a.id)) {
        error = '未知武器';
        break;
      }
      const def = WEAPON_BY_ID[a.id];
      const has = ownedWeapons.includes(a.id);
      if (a.kind === 'upgrade') {
        const lv = levels[a.id];
        if (!has) error = '先取得这把武器';
        else if (lv >= MAX_REFINE) error = '已强化至满级';
        cost = {
          [upgrade.material[a.id]]: lv + 1,
          gel: upgrade.gel,
          coin: upgrade.coinPerLevel + lv * upgrade.coinPerLevel,
        };
        levels[a.id]++;
        result = `${def.name} +${lv + 1} · 已装备`;
      } else if (a.kind === 'forge' && a.copySlot !== undefined && a.id !== 'traveler_spear') {
        if (!s.copySlot) error = '备用武器栏已满，请先分解';
        else if (!has || a.copySlot !== s.copySlot) error = '备用格已变化，请重新选择配方';
        duplicate = a.id;
        levels[a.id] = 0;
        cost = { ...forgeCosts[a.id] };
        result = '新铸并装备 ' + def.name + ' #' + s.copySlot;
      } else {
        if (has) error = '已经持有，无需重复购买或锻造';
        else if (!ownedWeapons.includes('apprentice_sword')) error = '先找格伦买学徒短剑';
        cost = a.kind === 'forge' ? { ...forgeCosts[a.id] } : { coin: def.price };
        ownedWeapons.push(a.id);
        result = `取得并装备 ${def.name}`;
      }
      equip = a.id;
      break;
    }
    case 'story':
      side = advanceQuest(s.side, a.branch, s.stage);
      if (s.side !== 'forge' || (side !== 'light' && side !== 'stone')) error = '需要格伦的名钉';
      else if (s.pondUnderAttack) error = '池岸夜潮尚未结束';
      cost = { ...RECIPE_COSTS.story[a.branch === 'light' ? 'light' : 'stone'] };
      result = `制成${a.branch === 'light' ? '引路灯' : '刻名碑'} · 去池岸守夜`;
      break;
    default:
      error = '未知操作';
  }
  const missing: string[] = [];
  for (const key of Object.keys(cost) as Resource[]) {
    const count = cost[key]!;
    if (items[key] < count) missing.push(`${RESOURCE[key]}${count - items[key]}`);
    items[key] -= count;
  }
  if (!error && missing.length) error = '缺 ' + missing.join('、');
  if (!error && cost.coin && items.coin < s.reserve) error = `需留 ${s.reserve} 金币置办行头`;
  if (!error && (!validInventory(s.items) || !validInventory(items))) error = '库存异常或已满';
  return {
    cost,
    result,
    error,
    next: error ? null : { items, levels, ownedWeapons, side, stability, equip, ...(duplicate ? { duplicate } : {}) },
  };
}
