import { PAGE_TILES } from './places';

const tile = (tx: number, tz: number) => Object.freeze({ tx, tz });
export const VALLEY_BRIDGE_MARK = 'valley_bridge';
export const KNIGHT_MARK = 'valley_knight_defeated';
export const VALLEY_GUARD_MARK = 'valley_guard_defeated';
export const VALLEY_GUARD = Object.freeze({hp:42,damageBeforeElite:5,speed:22,aggroBeforeElite:52,leash:100,coin:5,ink:2});
// Optional pockets away from both crossings. Coordinates are local tiles.
export const VALLEY_HUNTS = Object.freeze([
  Object.freeze({kind:'ink_moth',tx:21,tz:36}),
  Object.freeze({kind:'chroma_leech',tx:37,tz:26}),
  Object.freeze({kind:'thread_soldier',tx:18,tz:14}),
  Object.freeze({kind:'brush_imp',tx:64,tz:17}),
  Object.freeze({kind:'hourglass',tx:82,tz:15}),
  Object.freeze({kind:'broken_mask',tx:77,tz:63}),
] as const);
export type ValleyChoice = 'lamp' | 'memory';
export const isValleyChoice = (value:unknown): value is ValleyChoice => value==='lamp'||value==='memory';
const strip = (left: number, top: number, right: number, bottom: number) =>
  Object.freeze({ left, top, right, bottom });

/** Stable, region-local tile coordinates. No session state or scene activation. */
export const VALLEY = Object.freeze({
  id: 'faded-valley',
  name: '失色河谷',
  size: PAGE_TILES,
  entry: tile(15, 63),
  exit: tile(12, 63),
  destination: tile(78, 33),
  clue: tile(19, 63),
  studio: Object.freeze({x:1144,y:776}),
  knightBanner: tile(80,43),
  knight: tile(80,48),
  guard: tile(37, 49),
  lamp: tile(76, 31),
  memory: tile(80, 31),
  bridgeWest: tile(42, 49),
  bridgeEast: tile(53, 49),
  ridgeWest: tile(42, 79),
  ridgeEast: tile(53, 79),
  river: strip(44, 3, 51, 92),
  bridge: strip(44, 48, 51, 50),
  ridge: strip(44, 78, 51, 80),
  entryBasin: strip(9, 57, 20, 68),
  colorTerrace: strip(73, 28, 83, 38),
});
