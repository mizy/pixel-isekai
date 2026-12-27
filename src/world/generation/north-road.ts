// The wayfarer's loop: connect the existing north-road stele to both ends of
// the road. Only dry ground changes; solid grid, POI identities and rewards
// remain owned by the original landscape/settlement and discovery systems.
import type { Lamp, WorldProp } from '../../data';
import { T, tileToWorld } from './tiles';

type Ground = {
  getG(x: number, z: number): number;
  setG(x: number, z: number, value: number): void;
};
type Rect = readonly [x: number, z: number, width: number, height: number];

const beatenTrack: readonly Rect[] = Object.freeze([
  Object.freeze([160, 124, 5, 2] as const), // southern fork just beyond the gate
  Object.freeze([164, 122, 2, 3] as const),
  Object.freeze([164, 122, 5, 2] as const), // the stele lies on a short stone apron
  Object.freeze([167, 118, 2, 5] as const),
  Object.freeze([165, 118, 3, 2] as const), // bend through the meadow
  Object.freeze([165, 115, 2, 4] as const),
  Object.freeze([160, 115, 6, 2] as const), // rejoins the same northbound road
]);
const stoneApron: Rect = Object.freeze([165, 121, 3, 3] as const);
const meadows: readonly { readonly area: Rect; readonly ground: number }[] = Object.freeze([
  Object.freeze({ area: Object.freeze([162, 126, 3, 2] as const), ground: T.GRASS_TUFT }),
  Object.freeze({ area: Object.freeze([165, 126, 3, 2] as const), ground: T.GRASS_FLOWER }),
  Object.freeze({ area: Object.freeze([170, 123, 3, 3] as const), ground: T.GRASS_TUFT }),
  Object.freeze({ area: Object.freeze([170, 119, 3, 3] as const), ground: T.GRASS_FLOWER }),
  Object.freeze({ area: Object.freeze([171, 116, 3, 2] as const), ground: T.FOREST }),
  Object.freeze({ area: Object.freeze([163, 117, 2, 2] as const), ground: T.GRASS_FLOWER }),
  Object.freeze({ area: Object.freeze([162, 112, 3, 2] as const), ground: T.GRASS_TUFT }),
]);
const dry = (t: number) => t === T.GRASS || t === T.GRASS_TUFT ||
  t === T.GRASS_FLOWER || t === T.FOREST || t === T.FLOWERS;

export function paintNorthRoad({ getG, setG }: Ground): void {
  function patch([x0, z0, w, h]: Rect, t: number, allow: (old: number) => boolean) {
    for (let z = z0; z < z0+h; z++) for (let x = x0; x < x0+w; x++)
      if (allow(getG(x,z))) setG(x,z,t);
  }
  for (const area of beatenTrack) patch(area, T.DIRT_DARK, dry);
  patch(stoneApron, T.RUIN_FLOOR, t => dry(t) || t === T.DIRT_DARK);
  for (const { area, ground } of meadows) patch(area, ground, dry);
}

type Decoration = {
  props: WorldProp[];
  addLamp(x: number, y: number, kind?: Lamp['kind'], color?: Lamp['color'], r?: number, intensity?: number): void;
};
export function decorateNorthRoad({ props, addLamp }: Decoration): void {
  // Existing roadside sign and lamp conventions are passable scenery.
  // No new collision footprints, invisible walls, events or interactive objects.
  props.push(
    { kind:'sign', x:tileToWorld(162), y:tileToWorld(124)+8, variant:1 },
    { kind:'sign', x:tileToWorld(162), y:tileToWorld(114)+8, variant:1 },
  );
  addLamp(tileToWorld(168.5), tileToWorld(121)-6, 'lamp', [252,217,157], 42, .82);
  addLamp(tileToWorld(163), tileToWorld(114)-6, 'lamp', [252,217,157], 36, .72);
}
