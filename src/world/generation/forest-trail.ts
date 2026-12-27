// A worn way to the existing forest traveller. Paint *after* the tree pass:
// a new path must not silently suppress a tree or create a route through it.
import { NS, T } from './tiles';

type Ground = {
  solid: Uint8Array;
  getG(x: number, z: number): number;
  setG(x: number, z: number, tile: number): void;
};
const dryGrass = (t: number) => t === T.GRASS || t === T.GRASS_TUFT ||
  t === T.GRASS_FLOWER || t === T.FOREST || t === T.FLOWERS;

export function paintForestTrail({ solid, getG, setG }: Ground): void {
  for (let z = 163; z <= 169; z++) {
    // The last three rows bend west into the existing traveller's rest.
    for (let x = z >= 167 ? 258 : 259; x <= 260; x++) {
      if (!solid[z * NS + x] && dryGrass(getG(x, z))) setG(x, z, T.DIRT_DARK);
    }
  }
}
