import { WEAPONS, type ForgeWeapon } from '../equipment/weapons';
import { ITEM_CAPS } from '../items/limits';
import { createCatalog } from '../schemas/catalog';
import { SHOP, type TradeResource } from '../shops/trade';

type Materials = Readonly<Partial<Record<TradeResource, number>>>;
type RecipeAction =
  | { readonly kind: 'brew' }
  | { readonly kind: 'temper'; readonly branch: 'wind' | 'edge' }
  | { readonly kind: 'forge' | 'upgrade'; readonly id: ForgeWeapon }
  | { readonly kind: 'story'; readonly branch: 'light' | 'stone' };
export type RecipeDefinition = Readonly<{ label: string; action: RecipeAction; tip: string }>;

// 奖励由池岸守夜结算，预览与实际发放共用数量（不含常规守夜收入）。
export const FERRY_REWARDS = Object.freeze({
  light: Object.freeze({ potion: 3 }),
  stone: Object.freeze({ ink: 8 }),
});

export const SPEAR_SALVAGE = Object.freeze({ gel: 1 } satisfies Materials);

export const RECIPE_COSTS = Object.freeze({
  brew: Object.freeze({ gel: 1, herb: 1 } satisfies Materials),
  forge: Object.freeze({
    iron_sword: Object.freeze({ ear: 3, gel: 2, coin: 2 }),
    gale_dualblade: Object.freeze({ herb: 2, gel: 2, coin: 4 }),
    traveler_spear: Object.freeze({ herb: 1, gel: 1, coin: 4 }),
  } satisfies Record<ForgeWeapon, Materials>),
  temper: Object.freeze({
    wind: Object.freeze({ herb: 2, gel: 2, coin: 12 }),
    edge: Object.freeze({ ear: 2, gel: 2, coin: 12 }),
  }),
  upgrade: Object.freeze({
    material: Object.freeze({
      iron_sword: 'ear',
      gale_dualblade: 'herb',
      traveler_spear: 'ear',
    } as const satisfies Record<ForgeWeapon, TradeResource>),
    gel: 2,
    coinPerLevel: 8,
  }),
  story: Object.freeze({
    light: Object.freeze({ gel: 2, herb: 1 }),
    stone: Object.freeze({ gel: 1, ear: 2 }),
  } satisfies Record<'light' | 'stone', Materials>),
});

function freezeRecipe({ label, action, tip }: RecipeDefinition): RecipeDefinition {
  return Object.freeze({ label, action: Object.freeze(action), tip });
}

const definitions = Object.freeze(([
  { label: '炼制 · 回复药水', action: { kind: 'brew' }, tip: '恢复 40 生命 · 可重复炼制' },
  { label: '锻造 · 铁剑', action: { kind: 'forge', id: 'iron_sword' }, tip: '重刃 · 击退强，第三击破阵' },
  {
    label: '锻造 · 疾风双刃',
    action: { kind: 'forge', id: 'gale_dualblade' },
    tip: '轻刃 · 连击快，暴击率高',
  },
  { label: '强化 · 铁剑', action: { kind: 'upgrade', id: 'iron_sword' }, tip: '每级攻击 +2 · 上限 +2 级' },
  {
    label: '强化 · 疾风双刃',
    action: { kind: 'upgrade', id: 'gale_dualblade' },
    tip: '每级暴击 +8% · 上限 +2 级',
  },
  {
    label: '渡口 · 引路灯',
    action: { kind: 'story', branch: 'light' },
    tip: '照亮渡口救旅人 · 格伦忘记小芦的名字',
  },
  {
    label: '渡口 · 刻名碑',
    action: { kind: 'story', branch: 'stone' },
    tip: '保留小芦的名字 · 夜里的渡口无灯',
  },
  { label: '锻造 · 旅者长枪', action: { kind: 'forge', id: 'traveler_spear' }, tip: '词条掉落 · 史莱姆王出疾风，石像守护者出锋锐' },
  { label: '强化 · 旅者长枪', action: { kind: 'upgrade', id: 'traveler_spear' }, tip: '所有长枪共享 · 每级攻击 +1 · 上限 +2' },
  { label: '疾风长枪', action: { kind: 'temper', branch: 'wind' }, tip: '疾风 · 攻速提高 6%、12% 或 18%' },
  { label: '锋锐长枪', action: { kind: 'temper', branch: 'edge' }, tip: '锋锐 · 攻击增加 1、2 或 3 点' },
] satisfies RecipeDefinition[]).map(freezeRecipe));

function itemRefs(cost: Materials) {
  return Object.keys(cost).map((item) => 'item:' + item);
}

// 同一套引用规则用于初始化和导入校验。配方身份与显示顺序无关。
export function createTradeCatalog(recipes: readonly RecipeDefinition[]) {
  const costs = RECIPE_COSTS;
  return createCatalog([
    ...Object.keys(ITEM_CAPS).map((id) => ({ id: 'item:' + id })),
    ...WEAPONS.map(({ id }) => ({ id: 'weapon:' + id })),
    { id: 'shop:sell', references: itemRefs(SHOP.sell).concat('item:coin') },
    { id: 'shop:potion', references: ['item:coin', 'item:potion'] },
    { id: 'shop:repair', references: itemRefs(SHOP.repair).concat('item:coin') },
    ...recipes.map(({ action }) => {
      switch (action.kind) {
        case 'brew':
          return { id: 'brew', references: itemRefs(costs.brew).concat('item:potion') };
        case 'temper':
          if (!Object.hasOwn(costs.temper, action.branch)) throw new RangeError('Unknown temper branch');
          return { id: 'temper:' + action.branch, references: ['weapon:traveler_spear', ...itemRefs(costs.temper[action.branch])] };
        case 'story':
          if (!Object.hasOwn(costs.story, action.branch)) throw new RangeError('Unknown story branch');
          return { id: 'story:' + action.branch, references: itemRefs(costs.story[action.branch]) };
        case 'forge':
        case 'upgrade': {
          const id = action.id;
          if (!Object.hasOwn(costs.forge, id)) throw new RangeError('Unknown forge weapon: ' + id);
          const materials = action.kind === 'forge'
            ? itemRefs(costs.forge[id])
            : ['item:' + costs.upgrade.material[id], 'item:gel', 'item:coin'];
          return { id: action.kind + ':' + id, references: ['weapon:' + id, ...materials] };
        }
      }
    }),
  ]);
}

createTradeCatalog(definitions);

export function recipeDefinitions(): readonly RecipeDefinition[] {
  return definitions;
}
