import { REPAIR_COST, STABILITY_MAX } from './strongholds';
import { MAX_REFINE, WEAPON_BY_ID, type ForgeWeapon, type WeaponId, type WeaponLevels } from './weapons';
import { advanceQuest, type Branch, type QuestState } from './sidequest';
import type { StrongholdSave } from './save';

export const ITEM_LIMITS = {
  herb: 9999, potion: 9999, gel: 9999, ear: 9999, coin: 999999, ink: 999999, scroll: 99, crown: 99,
} as const;
export type Inventory = Record<keyof typeof ITEM_LIMITS, number>;

export function validInventory(items: Readonly<Inventory>): boolean {
  for (const key of Object.keys(ITEM_LIMITS) as (keyof Inventory)[]) {
    if (!Number.isSafeInteger(items[key]) || items[key] < 0 || items[key] > ITEM_LIMITS[key]) return false;
  }
  return true;
}

export const POTION_PRICE = 10;
export const SELL_PRICES = { gel: 4, ear: 6, herb: 5 } as const;
export type Material = keyof typeof SELL_PRICES;
type Resource = Material | 'coin';
export const RESOURCE = { gel: '凝胶', ear: '哥布林耳', herb: '月光草', coin: '金币' };
export const SOURCE = { gel: '农田史莱姆', ear: '遗迹哥布林', herb: '镇西南药草园', coin: '行商卖素材' };
export type Cost = Partial<Record<Resource, number>>;
export type Action =
  | { kind: 'sell'; item: Material }
  | { kind: 'potion' | 'brew' }
  | { kind: 'buy' | 'forge' | 'upgrade'; id: ForgeWeapon }
  | { kind: 'repair'; material: boolean }
  | { kind: 'story'; branch: Branch };

export interface Economy {
  items: Readonly<Inventory>;
  ownedWeapons: readonly WeaponId[];
  levels: Readonly<WeaponLevels>;
  reserve: number;
  stage: number;
  side: QuestState;
  pondUnderAttack: boolean;
  anchor?: Readonly<StrongholdSave>;
}

const forgeCosts: Record<ForgeWeapon, Cost> = {
  iron_sword: { ear: 3, gel: 2, coin: 2 },
  gale_dualblade: { herb: 2, gel: 2, coin: 4 },
};

// 预览与提交都以当前快照调用。只有成功结果才带可应用的完整变更。
export function quoteAction(s: Economy, a: Action) {
  const items = { ...s.items };
  const levels = { ...s.levels };
  const ownedWeapons = [...s.ownedWeapons];
  let side = s.side;
  let stability = s.anchor?.stability;
  let equip: ForgeWeapon | undefined;
  let cost: Cost = {};
  let error = '';
  let result = '';
  switch (a.kind) {
    case 'sell':
      if (!Object.hasOwn(SELL_PRICES, a.item)) { error = '只能出售素材'; break; }
      cost = { [a.item]: 1 };
      items.coin += SELL_PRICES[a.item];
      result = `卖出 ${RESOURCE[a.item]} +${SELL_PRICES[a.item]} 金币`;
      break;
    case 'brew':
    case 'potion':
      cost = a.kind === 'brew' ? { gel: 1, herb: 1 } : { coin: POTION_PRICE };
      items.potion++;
      result = `${a.kind === 'brew' ? '炼制' : '买入'} 回复药水 ×1`;
      break;
    case 'repair': {
      const st = s.anchor;
      cost = a.material ? { gel: 1, ear: 1 } : { coin: REPAIR_COST };
      if (!st?.captured) error = '请先落墨';
      else if (st.stability >= STABILITY_MAX[st.anchorLevel as 1 | 2]) error = '稳定度已满';
      else stability = st.stability + 1;
      result = '修补完成 · 稳定度 +1';
      break;
    }
    case 'buy':
    case 'forge':
    case 'upgrade': {
      if (!Object.hasOwn(forgeCosts, a.id)) { error = '未知武器'; break; }
      const def = WEAPON_BY_ID[a.id];
      const has = ownedWeapons.includes(a.id);
      if (a.kind === 'upgrade') {
        const lv = levels[a.id];
        if (!has) error = '先取得这把武器';
        else if (lv >= MAX_REFINE) error = '已强化至满级';
        cost = { [a.id === 'iron_sword' ? 'ear' : 'herb']: lv + 1, gel: 2, coin: 8 + lv * 8 };
        levels[a.id]++;
        result = `${def.name} +${lv + 1} · 已装备`;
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
      cost = a.branch === 'light' ? { gel: 2, herb: 1 } : { gel: 1, ear: 2 };
      result = `制成${a.branch === 'light' ? '引路灯' : '刻名碑'} · 去池岸守夜`;
      break;
    default: error = '未知操作';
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
  return { cost, result, error, next: error ? null : { items, levels, ownedWeapons, side, stability, equip } };
}
