import { freezeData } from '../schemas/catalog';
// 第一页画布上的 4 处可占领据点（墨锚）定义与共用常量
import type { MonsterKind } from '../characters/actors';

export type StrongholdId = 'camp' | 'pond' | 'ruins' | 'gate';

export interface StrongholdDef {
  readonly id: StrongholdId;
  readonly name: string;
  /** 墨锚所在地块（与 world.ts 的 ensureOpen / 守卫出生点共用） */
  readonly tx: number;
  readonly tz: number;
  readonly blurb: string;
  readonly guardKind: MonsterKind;
  readonly guardCount: number;
  /** 守卫出生偏移（格），相对墨锚 */
  readonly guardOffsets: readonly (readonly [number, number])[];
  readonly color: string;
}

/** 落墨定稿消耗的墨 */
export const INK_CAPTURE_COST = 8;
/** 后日谈四锚巡守委托的一次性成长奖励。 */
export const ANCHOR_PATROL_REWARD_POINTS = 2;
/** 锚点强化（等级 2）消耗 */
export const FORTIFY_COST = freezeData({ coin: 20, ink: 4 } as const);
/** 修补 1 点稳定度消耗 */
export const REPAIR_COST = 10;
/** 稳定度上限：1 级 / 2 级 */
export const STABILITY_MAX = freezeData({ 1: 3, 2: 5 } as const);
/** 据点每次产出间隔（游戏小时）与数量 */
export const YIELD_INTERVAL_HOURS = 2;
export const YIELD_AMOUNT = freezeData({
  1: { ink: 2, coin: 2 },
  2: { ink: 4, coin: 3 },
} as const);
/** 夜潮时段（游戏内小时）：每夜 4 波，每 2 小时一波 */
export const TIDE_HOURS = freezeData([21, 23, 1, 3] as const);
/** 夜潮持续真实秒数（玩家可从任意位置赶来） */
export const TIDE_DURATION = 60;
/** 夜潮波次规模由墨锚等级决定（已开始的波次不追溯改变）。 */
export const TIDE_WAVE_COUNT = Object.freeze({ 1: 3, 2: 2 });
/** 补给点冷却（游戏小时） */
export const SUPPLY_COOLDOWN_HOURS = 1;
/** 据点压制普通魔物的半径（px） */
export const SUPPRESS_RADIUS = 118;

export const STRONGHOLDS: readonly StrongholdDef[] = freezeData([
  {
    id: 'camp',
    name: '森林营地',
    tx: 272,
    tz: 200,
    blurb: '巡林客歇脚的林间空地，适合作为深入东部森林的落脚点。',
    guardKind: 'goblin',
    guardCount: 2,
    guardOffsets: [
      [1.7, 0.4],
      [-1.3, 1.3],
    ],
    color: '#8be88f',
  },
  {
    id: 'pond',
    name: '月影池塘岸',
    tx: 188,
    tz: 70,
    blurb: '能同时看见两轮月亮的南岸浅滩，夜里水汽会凝成墨色。',
    guardKind: 'slime',
    guardCount: 2,
    guardOffsets: [
      [1.8, 0.2],
      [-1.5, -0.6],
    ],
    color: '#7fe7ff',
  },
  {
    id: 'ruins',
    name: '西北遗迹',
    tx: 82,
    tz: 76,
    blurb: '古代石碑旁的断柱之间，艾拉说这里的墨色最容易被唤醒。',
    guardKind: 'goblin',
    guardCount: 2,
    guardOffsets: [
      [1.6, 0.9],
      [-0.4, -1.5],
    ],
    color: '#b58cff',
  },
  {
    id: 'gate',
    name: '腐朽地牢门前',
    tx: 324.6,
    tz: 159.6,
    blurb: '地牢石拱外的火把下，压住裂隙的第一枚钉子。',
    guardKind: 'goblin',
    guardCount: 2,
    guardOffsets: [
      [1.0, 1.2],
      [-1.7, 0.6],
    ],
    color: '#ff9a6a',
  },
]);

export const STRONGHOLD_BY_ID: Readonly<Record<StrongholdId, StrongholdDef>> = Object.freeze(Object.fromEntries(
  STRONGHOLDS.map((s) => [s.id, s]),
) as Record<StrongholdId, StrongholdDef>);

export function strongholdAnchorPos(def: StrongholdDef): { x: number; y: number } {
  return { x: def.tx * 16 + 8, y: def.tz * 16 + 8 };
}
