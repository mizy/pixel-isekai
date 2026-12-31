import { chapterOnePlan, shapeRegion, type MapPlan } from './map-plan';
import { createNavigation } from '../navigation/destinations';
import { townFronts, type TownLayout } from '../buildings/fronts';
import { PLACES, TILE, WORLD } from '../../data';
import { tileCollision } from '../collision/tiles';
import { landscape } from './landscape';
import { readonlyRecords } from './records';
import { settlement } from './settlement';
import { spawns } from './spawns';
import { NS, tileKind, tileToWorld } from './tiles';

export type { TownLayout } from '../buildings/fronts';

export function worldLayout(town: TownLayout, prepared?: ArrayBuffer, plan:MapPlan=chapterOnePlan) {
  const hasStreets = town !== 'base';
  const context = spawns(settlement(landscape(prepared), hasStreets));
  const { solid, markSolid, getG, towerCx, npcSpawns, monsterSpawns, objectInteractables } = context;

  const { fronts, walls, towers, footprints } = townFronts(town);
  for (const { tx, tz, tw, th } of footprints) markSolid(tx, tz, tw, th);

  const heights=shapeRegion(context,plan);
  const { isSolidAt, circleBlocked, moveWithCollision } = tileCollision(solid, WORLD, WORLD);
  const tileKindAt = (tx: number, tz: number) => tileKind(getG(tx, tz));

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
    surfaceAt: getG,
    reliefAt: (x:number,z:number)=>Number.isInteger(x)&&Number.isInteger(z)&&x>=0&&x<NS&&z>=0&&z<NS?heights[z*NS+x]!:0,
  };
  const { ground, lamps, buildings, stalls, props, addLamp } = context;
  return { navigation: createNavigation(solid), query, moveWithCollision, heights, ground, getG, lamps, buildings, stalls, props, addLamp, fronts, walls, towers };
}

export type WorldQuery = ReturnType<typeof createWorldQuery>;

export function createWorldQuery(town: TownLayout = 'full',plan?:MapPlan) {
  return queryLayout(town,undefined,plan);
}

export function queryLayout(town: TownLayout, prepared?: ArrayBuffer, plan:MapPlan=chapterOnePlan) {
  const { query, buildings } = worldLayout(town, prepared,plan);
  return Object.freeze({
    ...query,
    buildings: readonlyRecords(buildings),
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
