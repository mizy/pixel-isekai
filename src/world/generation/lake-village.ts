// First inhabited lakeshore footprint. A closed, solid dwelling, not a shop or
// an enterable interior. Keep access to the plank landing and open fight space.
import { TILE, type Building, type Lamp } from '../../data';
import { NS, T, tileToWorld } from './tiles';

const footprint = Object.freeze({ tx: 208, tz: 70, tw: 7, th: 6 });
type Ground = { getG(x: number, z: number): number; setG(x: number, z: number, t: number): void };
const meadow = (g: number) => g === T.GRASS || g === T.GRASS_TUFT || g === T.GRASS_FLOWER || g === T.FLOWERS;

export function paintLakeVillage({ getG, setG }: Ground): void {
  const paint = (x: number, z: number, w: number, h: number, tile: number) => {
    for (let j = z; j < z + h; j++) for (let i = x; i < x + w; i++)
      if (meadow(getG(i, j))) setG(i, j, tile);
  };
  // Dry approach from the fishing landing, open forecourt and east bypass.
  // Leave at least two walkable tiles by either side; do not repaint the water
  // or the existing landing, road, or fishing interaction.
  paint(204, 70, 3, 8, T.DIRT_DARK);
  paint(211, 76, 2, 1, T.WOOD);
  paint(205, 76, 12, 2, T.DIRT_DARK);
  paint(215, 68, 2, 9, T.DIRT_DARK);
}

type Placement = Pick<Ground, 'getG'> & {
  solid: Readonly<Uint8Array>;
  buildings: Building[];
  markSolid(x: number, z: number, w: number, h: number): void;
  addLamp(x: number, y: number, kind?: Lamp['kind'], color?: Lamp['color'], r?: number, intensity?: number): void;
};

export function placeLakeVillage({ getG, solid, buildings, markSolid, addLamp }: Placement): void {
  const { tx, tz, tw, th } = footprint;
  // All cells must be dry, unoccupied meadow; never erase old collision.
  for (let z = tz; z < tz + th; z++) for (let x = tx; x < tx + tw; x++)
    if (!meadow(getG(x, z)) || solid[z * NS + x]) return;
  buildings.push({ ...footprint, kind: 'house', roof: '#466779', roofLight: '#819dab', roofDark: '#293e4b',
    wall: '#c7b69b', wallDark: '#8c725b', accent: '#ffd78f',
    doorX: (tx + tw / 2) * TILE, doorY: (tz + th) * TILE });
  markSolid(tx, tz, tw, th);
  addLamp(tileToWorld(207), tileToWorld(76) - 6, 'lamp', [255, 208, 148], 36, .75);
  addLamp(tileToWorld(214.5), tileToWorld(76) - 6, 'torch', [255, 171, 80], 32, .62);
}
