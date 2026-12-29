import type { Assets,EnvAssets } from '../../assets';
import { TILE, VALLEY } from '../../data';
import { tileCollision } from '../collision/tiles';
import { createNavigation } from '../navigation/destinations';
import { terrainSurface } from './terrain';
import { terrainArt } from './terrainArt';
import { T, hash2, tileKind, tileToWorld } from './tiles';
import { paintValleyGround } from './valley-ground-art';
import { createValleyWaterRuins } from './valley-water-ruins';
import { createValleyWestVillagePainter } from './valley-west-village';
import { createValleyEastWorkshopPainter } from './valley-east-workshop';
import { createValleyLifePainter } from './valley-life-art';
import { createValleyApproachPainter } from './valley-d1-approach';

type TileRect = Readonly<{ left: number; top: number; right: number; bottom: number }>;
const size = VALLEY.size;
const length = size * TILE;
const center = ({ tx, tz }: { tx: number; tz: number }) =>
  Object.freeze({ x: tileToWorld(tx), y: tileToWorld(tz) });

/** Build once per regional snapshot. Paint and collision derive from the same private grid. */
function valleyLayout(bridgeRestored: boolean) {
  const ground = new Uint8Array(size * size);
  const solid = new Uint8Array(size * size);
  const valid = (tx: number, tz: number) =>
    Number.isInteger(tx) && Number.isInteger(tz) && tx >= 0 && tz >= 0 && tx < size && tz < size;
  const getG = (tx: number, tz: number) => valid(tx, tz) ? ground[tz * size + tx]! : T.VOID_A;
  const paint = (rect: TileRect, tile: number) => {
    for (let z = rect.top; z <= rect.bottom; z++) for (let x = rect.left; x <= rect.right; x++)
      if (valid(x, z)) ground[z * size + x] = tile;
  };
  const rect = (left: number, top: number, right: number, bottom: number, tile: number) =>
    paint({ left, top, right, bottom }, tile);

  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    const edge = Math.min(x, z, size - 1 - x, size - 1 - z);
    const h = hash2(x, z);
    ground[z * size + x] = edge < 2 ? (h < 0.5 ? T.VOID_A : T.VOID_B) : edge < 3 ? T.VOID_EDGE :
      h < 0.14 ? T.GRASS_TUFT : h < 0.19 ? T.GRASS_FLOWER : T.GRASS;
  }

  // Irregular weathered terraces, not rectangular patches or invisible walls.
  const patch = (cx: number, cz: number, rx: number, rz: number, tile: number) => {
    for (let z = cz - rz; z <= cz + rz; z++) for (let x = cx - rx; x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 < 0.82 + hash2(x,z) * 0.31)
        rect(x, z, x, z, tile);
    }
  };
  patch(13, 15, 10, 8, T.FOREST);
  patch(22, 24, 8, 12, T.FOREST);
  patch(81, 65, 11, 10, T.FOREST);
  patch(74, 12, 12, 5, T.STONE_DARK);
  patch(68, 65, 4, 7, T.STONE_DARK);
  // Keep the cross-river channel continuous, while widening it into shaded shore pockets.
  const riverEdges = (z: number) => {
    const straight = Math.abs(z - VALLEY.bridgeWest.tz) <= 4 || Math.abs(z - VALLEY.ridgeWest.tz) <= 4;
    const left = VALLEY.river.left - (straight ? 0 : Math.round(1 + Math.sin(z * 0.28)));
    const right = VALLEY.river.right + (straight ? 0 : Math.round(1 + Math.cos(z * 0.23)));
    return { left, right };
  };
  for (let z = VALLEY.river.top; z <= VALLEY.river.bottom; z++) {
    const { left, right } = riverEdges(z);
    rect(left - 2, z, left - 1, z, T.SAND);
    rect(right + 1, z, right + 2, z, T.SAND);
  }

  // West: arrival basin, fork, a short broken causeway and a longer southern ridge.
  paint(VALLEY.entryBasin, T.COBBLE);
  rect(19, 62, 33, 64, T.DIRT);
  rect(31, 48, 33, 63, T.DIRT);
  rect(33, 48, 43, 50, T.DIRT);
  rect(28, 63, 30, 80, T.STONE);
  rect(29, 78, 43, 80, T.STONE);

  // East: paths meet at the colour terrace; no reward or scripted encounter in this phase.
  rect(52, 48, 65, 50, T.DIRT);
  rect(63, 32, 65, 49, T.DIRT);
  rect(52, 78, 61, 80, T.STONE);
  rect(59, 50, 61, 79, T.STONE);
  rect(60, 50, 65, 52, T.STONE);
  rect(64, 32, 75, 34, T.COBBLE);
  paint(VALLEY.colorTerrace, T.RUIN_FLOOR);

  // The river reaches the void at both ends: only these two named crossings span it.
  for (let z = VALLEY.river.top; z <= VALLEY.river.bottom; z++) {
    const { left, right } = riverEdges(z);
    rect(left, z, right, z, T.WATER);
    const bend = Math.round(Math.sin(z * 0.23));
    rect(VALLEY.river.left + 2 + bend, z, VALLEY.river.right - 2 + bend, z, T.WATER_DEEP);
  }
  paint(VALLEY.ridge, T.BRIDGE);
  if (bridgeRestored) paint(VALLEY.bridge, T.BRIDGE);

  for (let i = 0; i < ground.length; i++) {
    const kind = tileKind(ground[i]!);
    solid[i] = kind === 'water' || kind === 'void' ? 1 : 0;
  }
  const { isSolidAt, circleBlocked, moveWithCollision } = tileCollision(solid, length, length);
  const navigation = createNavigation(solid, size);
  const query = Object.freeze({
    id: VALLEY.id, width: length, height: length, bridgeRestored,
    entry: center(VALLEY.entry), exit: center(VALLEY.exit),
    destination: center(VALLEY.destination),
    bridgeWest: center(VALLEY.bridgeWest), bridgeEast: center(VALLEY.bridgeEast),
    ridgeWest: center(VALLEY.ridgeWest), ridgeEast: center(VALLEY.ridgeEast),
    isSolidAt, circleBlocked,
    tileKindAt: (tx: number, tz: number) => tileKind(getG(tx, tz)),
    reachable: navigation.reachable,
  });
  return { ground, getG, query, moveWithCollision };
}

/** DOM-free queries have no subscriptions, mutable storage, or actor commands. */
export function createValleyQuery(bridgeRestored = false) {
  return valleyLayout(bridgeRestored).query;
}
export type ValleyQuery = ReturnType<typeof createValleyQuery>;

/** Same atlas, terrain detail, chunk cache and minimap as the first page.
 * Area selection, dialogue and persistence remain application responsibilities. */
export function createValleyWorld(
  tileset: HTMLImageElement,
  bridgeRestored = false,
  paving?: Assets['paving'],
  env:EnvAssets|null=null,
) {
  const { ground, getG, query, moveWithCollision } = valleyLayout(bridgeRestored);
  const ruins=createValleyWaterRuins({getG,query});
  const paintVillage=createValleyWestVillagePainter({getG,query});
  const paintWorkshop=createValleyEastWorkshopPainter({getG,query});
  const paintLife=createValleyLifePainter(env,{getG,query},bridgeRestored);
  const paintApproach=createValleyApproachPainter({getG,query});
  const surface = terrainSurface({
    ...terrainArt(tileset), tileset, ground, getG, paving,
    decor: undefined, walls: [], buildings: [], stalls: [], entries: [], fronts: [], districts: [],
    paintGroundArt:(c,x,z,t)=>{paintValleyGround(c,x,z,t);ruins.paint(c,x,z,t);paintVillage(c,x,z,t);paintWorkshop(c,x,z,t);paintLife(c,x,z,t);paintApproach(c,x,z,t);},
    occludesGroundMotion:ruins.occludesMotion,
  }, size, VALLEY.id + (bridgeRestored ? ':restored' : ':draft'));
  return Object.freeze({ query, surface: Object.freeze(surface), moveWithCollision });
}

export type ValleyWorld = ReturnType<typeof createValleyWorld>;
