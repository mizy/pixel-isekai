import { createNavigation } from '../navigation/destinations';
import { townFronts, type TownLayout } from '../buildings/fronts';
import { PLACES, TILE, WORLD, type TileKind } from '../../data';
import { tileCollision } from '../collision/tiles';
import { landscape } from './landscape';
import { readonlyRecords } from './records';
import { settlement } from './settlement';
import { spawns } from './spawns';
import { T, tileToWorld } from './tiles';

export type { TownLayout } from '../buildings/fronts';

export function worldLayout(town: TownLayout, prepared?: ArrayBuffer) {
  const hasStreets = town !== 'base';
  const context = spawns(settlement(landscape(prepared), hasStreets));
  const { solid, markSolid, getG, towerCx, npcSpawns, monsterSpawns, objectInteractables } = context;

  const { fronts, walls, footprints } = townFronts(town);
  for (const { tx, tz, tw, th } of footprints) markSolid(tx, tz, tw, th);

  const { isSolidAt, circleBlocked, moveWithCollision } = tileCollision(solid, WORLD, WORLD);
  const tileKindAt = (tx: number, tz: number): TileKind => {
    const g = getG(tx, tz);
    if (g === T.WATER || g === T.WATER_DEEP) return 'water';
    if (g === T.BRIDGE) return 'bridge';
    if (g === T.SAND) return 'sand';
    if (g === T.DIRT || g === T.DIRT_DARK) return 'dirt';
    if (g === T.COBBLE || g === T.COBBLE_DARK) return 'cobble';
    if (g === T.STONE || g === T.STONE_DARK || g === T.RUNE) return 'stone';
    if (g === T.VOID_A || g === T.VOID_B || g === T.VOID_EDGE) return 'void';
    if (g === T.RUIN_FLOOR) return 'ruin';
    if (g === T.FOREST) return 'forest';
    return 'grass';
  };

  // 玩家出生点：广场南侧，喷泉下方
  const playerSpawn = { x: tileToWorld(PLACES.spawn.tx), y: tileToWorld(PLACES.spawn.tz) };

  const query = {

    playerSpawn,
    portal: { x: tileToWorld(PLACES.portal.tx), y: tileToWorld(PLACES.portal.tz) },
    tower: { x: towerCx, y: 170 * TILE - 34 },
    npcSpawns,
    monsterSpawns,
    objectInteractables,
    isSolidAt,
    circleBlocked,
    tileKindAt,
  };
  const { ground, lamps, buildings, stalls, props, addLamp } = context;
  return { navigation: createNavigation(solid), query, moveWithCollision, ground, getG, lamps, buildings, stalls, props, addLamp, fronts, walls };
}

export type WorldQuery = ReturnType<typeof createWorldQuery>;

export function createWorldQuery(town: TownLayout = 'full') {
  return queryLayout(town);
}

export function queryLayout(town: TownLayout, prepared?: ArrayBuffer) {
  const { query } = worldLayout(town, prepared);
  return Object.freeze({
    ...query,
    width: WORLD,
    height: WORLD,
    playerSpawn: Object.freeze(query.playerSpawn),
    portal: Object.freeze(query.portal),
    tower: Object.freeze(query.tower),
    npcSpawns: readonlyRecords(query.npcSpawns),
    monsterSpawns: readonlyRecords(query.monsterSpawns),
    objectInteractables: readonlyRecords(query.objectInteractables),
  });
}
