import type { ItemId } from '../items/limits';

const sell = Object.freeze({ gel: 4, ear: 6, herb: 5 } as const satisfies Partial<Record<ItemId, number>>);
export type TradeResource = keyof typeof sell | 'coin';
type Labels = Record<TradeResource, string>;

export const SHOP = Object.freeze({
  potion: 10,
  sell,
  names: Object.freeze({ gel: '凝胶', ear: '哥布林耳', herb: '月光草', coin: '金币' } as const satisfies Labels),
  sources: Object.freeze({
    gel: '农田史莱姆',
    ear: '遗迹哥布林',
    herb: '镇西南药园 / 钓鱼',
    coin: '行商卖素材',
  } as const satisfies Labels),
  repair: Object.freeze({ gel: 1, ear: 1 } satisfies Partial<Record<TradeResource, number>>),
} as const);
