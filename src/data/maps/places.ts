import { freezeData } from '../schemas/catalog';
// 真实比例世界坐标（单位：格；1 格 = 8m；每页 96×96 格，世界 4×4 页 = 384×384 格）
import type { Building, TileKind, MonsterSpawn } from '../characters/actors';

// Horizontal deceleration (world px/s²). Passability still belongs to the map.
export const GROUND_DRAG = freezeData({
  grass: 72,
  dirt: 56,
  forest: 84,
  sand: 96,
  cobble: 40,
  stone: 36,
  ruin: 44,
  bridge: 48,
  water: 80,
  void: 72,
} satisfies Record<TileKind, number>);

// Optional physical props at the eastern fields, in world pixels. They never
// alter the underlying map, navigation mesh, quests, or old save positions.
export const WORLD_PROPS = freezeData([
  {kind:'stone', x:3148, y:2504},
  {kind:'stone', x:3040, y:2640},
  {kind:'crate', x:3100, y:2640},
  {kind:'jar', x:3100, y:2670},
  {kind:'coil', x:3100, y:2700},
] as const satisfies readonly import('../balance/physics').BodyPlacement[]);
export function worldPropKey(origin:typeof WORLD_PROPS[number]){
  return origin.kind+'@'+origin.x+','+origin.y;
}
// Optional eastern river-bank hunting pocket, outside the original travel and
// fishing routes. Existing creature and field-boss profiles supply the rules.
export const SOUTH_BANK_ENCOUNTER = freezeData([
  { kind: 'reed_serpent', tx: 196, tz: 303 },
  { kind: 'marsh_crab', tx: 203, tz: 303 },
  { kind: 'goblin', tx: 215, tz: 300, elite: true, fieldBoss: 'stone_guardian', name: '河岸残碑守卫' },
] as const satisfies readonly MonsterSpawn[]);

// Optional western meadow mixed encounter: close-range guard, charge and ranged pressure.
export const WEST_MIXED_ENCOUNTER = freezeData([
  { kind: 'shell_beetle', tx: 96, tz: 140 },
  { kind: 'bristle_boar', tx: 100, tz: 140 },
  { kind: 'lantern_wisp', tx: 101, tz: 136 },
] as const satisfies readonly MonsterSpawn[]);

// Optional southwest meadow, well away from the old inn-road and fishing loop.
export const SOUTH_MEADOW_ENCOUNTER = freezeData([
  { kind: 'spore_mushroom', tx: 137, tz: 250 },
  { kind: 'forest_wolf', tx: 140, tz: 252, elite: true, name: '风草狼' },
  { kind: 'thorn_vine', tx: 141, tz: 247 },
] as const satisfies readonly MonsterSpawn[]);

export const TILE_METERS = 8;
export const PAGE_TILES = 96;
export const MAP_PAGES = 4;
/** 探索雾格：每 16 格（128m）为一格；384 格 → 24×24 格 */
export const EXPLORE_CELL_TILES = 16;
export const EXPLORE_GRID = (PAGE_TILES * MAP_PAGES) / EXPLORE_CELL_TILES;

export const PLACES = freezeData({
  /** 晨星镇（第一页核心小村） */
  town: { tx: 160, tz: 160 },
  spawn: { tx: 160, tz: 163 },
  plaza: { tx: 153, tz: 160, tw: 8, th: 7 },
  fountain: { tx: 155, tz: 164 },
  guild: { tx: 146, tz: 142, tw: 12, th: 11 },
  smithy: { tx: 171, tz: 142, tw: 9, th: 9 },
  tavern: { tx: 168, tz: 170, tw: 11, th: 9 },
  tower: { tx: 144, tz: 170, tw: 6, th: 8 },
  /** 星界传送门（镇东北约 0.25km） */
  portal: { tx: 184, tz: 140 },
  /** 腐朽地牢入口（镇东约 1.3km，森林深处） */
  dungeon: { tx: 315, tz: 151, tw: 7, th: 6 },
  dungeonDoor: { tx: 318, tz: 157 },
  dungeonReturn: { tx: 318, tz: 159.6 },
  /** 月影湖（镇北约 0.75km） */
  lake: { tx: 192, tz: 56, rx: 18, rz: 11 },
  pondShore: { tx: 188, tz: 70 },
  /** 西北遗迹（镇西北约 1km，隔溪流） */
  ruins: { tx: 76, tz: 70, rx: 14, rz: 10 },
  stele: { tx: 72, tz: 68 },
  ruinsAnchor: { tx: 82, tz: 76 },
  /** 药草园（镇西南，出镇一小段） */
  herbGarden: { tx: 140, tz: 184, tw: 11, th: 11 },
  /** 农田（镇东 0.3–0.8km） */
  farm: { tx: 194, tz: 148, tw: 55, th: 54 },
  /** 东部大森林（镇东约 0.7km 起） */
  forest: { tx: 250, tz: 90, tw: 100, th: 180 },
  /** 森林营地（墨锚） */
  forestCamp: { tx: 272, tz: 200 },
  /** 月影河（南侧边界） */
  river: { tz: 316 },
  /** 西北溪流（遗迹与镇之间的缓冲） */
  creek: { tx: 118 },
  /** 世界边缘裂隙（西 / 北尽头） */
  edgeWest: { tx: 5.5, tz: 162 },
  edgeNorth: { tx: 160, tz: 5.5 },
} as const);

/** 主要建筑（与 world.ts 共用，可含 AI 环境美术换皮） */
export interface PlaceBuilding extends Building {
  key?: string;
}

export function placeBuildingCenter(
  tx: number,
  tz: number,
  tw: number,
  th: number,
): { x: number; y: number } {
  return { x: (tx + tw / 2) * 16, y: (tz + th / 2) * 16 };
}

/** Stable saved region identifiers and existing exterior door bindings. */
export const INTERIORS = freezeData({
  'moon-deer-tavern': { door: 'tavern_door', name: '醉月鹿酒馆' },
  'morningstar-guild': { door: 'guild_door', name: '晨星冒险者公会' },
  'morningstar-smithy': { door: 'smithy_door', name: '晨星铁匠铺' },
  'star-tower': { door: 'tower_door', name: '星辉魔法塔' },
} as const);
export type InteriorId = keyof typeof INTERIORS;
export function isInteriorId(value: unknown): value is InteriorId {
  return typeof value === 'string' && Object.hasOwn(INTERIORS,value);
}
export function interiorAtDoor(door:string): InteriorId|undefined {
  return (Object.keys(INTERIORS) as InteriorId[]).find(id=>INTERIORS[id].door===door);
}
