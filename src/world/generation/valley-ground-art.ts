// Ground-only story traces for the Faded Valley. Each mark is clipped by its
// own tile, and never decorates water, void or a restored bridge. No new
// interaction, actor, obstacle, region or mutable terrain state.
import { TILE } from '../../data';
import { T, hash2 } from './tiles';

type Mark = 'quay-border' | 'quay-deck' | 'rope' | 'oar' | 'bank-stone' |
  'bridge-remnant' | 'ridge-edge' | 'terrace-border' | 'terrace-fragment';

const between = (v: number, lo: number, hi: number) => v >= lo && v <= hi;
const grass = (t: number) => t <= T.FOREST || t === T.FLOWERS;
const cobble = (t: number) => t === T.COBBLE || t === T.COBBLE_DARK;
const dirt = (t: number) => t === T.DIRT || t === T.DIRT_DARK;
const stone = (t: number) => t === T.STONE || t === T.STONE_DARK;
// The entries in this function correspond only to original dry-land cells.
export function valleyGroundMark(x: number, z: number, t: number): Mark | null {
  if (cobble(t) && between(x, 10, 19) && between(z, 58, 67)) {
    // A ruined quay's original inset paving, with a gap at the road and gate.
    if ((z === 58 || z === 67) && between(x, 10, 19) ||
        (x === 10 || x === 19) && (between(z, 59, 60) || between(z, 65, 66)))
      return 'quay-border';
    // Boards are lying on land or part of the low old deck, not a wall.
    if (between(x, 12, 17) && between(z, 65, 66)) return 'quay-deck';
    if (x === 11 && z === 61 || x === 18 && z === 66) return 'rope';
    if (x === 12 && z === 59 || x === 17 && z === 60) return 'oar';
  }
  if ((t === T.SAND || dirt(t)) && between(z, 46, 52)) {
    if ((x === 42 || x === 53) && (z === 46 || z === 52)) return 'bank-stone';
    // The existing approach is weathered, but the repaired span has its own
    // untouched texture. Every board end stops well short of the water.
    if (dirt(t) && between(z, 48, 50) && ((between(x, 41, 43) || between(x, 52, 54)))) {
      return 'bridge-remnant';
    }
    if ((x === 43 || x === 52) && (z === 47 || z === 51)) return 'rope';
  }
  if (stone(t) && ((x === 28 || x === 30) && between(z, 69, 77) && z % 2 === 1 ||
      (z === 78 || z === 80) && between(x, 31, 41) && x % 2 === 1 ||
      (z === 78 || z === 80) && between(x, 54, 60) && x % 2 === 0))
    return 'ridge-edge';
  if (t === T.RUIN_FLOOR && between(x, 74, 82) && between(z, 29, 37)) {
    // Worn geometry of a former mural surrounding the existing story sites.
    // The ferry, lamp and memory tiles and their near neighbours remain plain.
    const dx = Math.abs(x - 78), dz = Math.abs(z - 33);
    if ((dx === 4 && dz <= 3) || (dz === 4 && dx <= 3)) return 'terrace-border';
    if (dx === 3 && dz === 3 || dx === 3 && dz === 0 || dx === 0 && dz === 3 && z > 33)
      return 'terrace-fragment';
  }
  return null;
}

/** The wash is only a visual palette shift. Walkable original tiles retain
 * their exact tile kind, including all routing and save compatibility. */
export function paintValleyGround(c: CanvasRenderingContext2D, tx: number, tz: number, t: number): void {
  const x = tx * TILE, y = tz * TILE;
  const fill = (color: string, u: number, v: number, w: number, h: number) => {
    c.fillStyle = color; c.fillRect(x + u, y + v, w, h);
  };
  // Muted mist-grey rather than the first chapter's vivid green and warm soil.
  // Water/void/bridge remain exactly their original, legible colours.
  if (grass(t)) fill('rgba(119,136,145,.25)', 0, 0, 16, 16);
  else if (dirt(t)) fill('rgba(114,110,127,.19)', 0, 0, 16, 16);
  else if (t === T.SAND) fill('rgba(141,142,151,.18)', 0, 0, 16, 16);
  else if (cobble(t) || stone(t) || t === T.RUIN_FLOOR)
    fill('rgba(112,124,141,.12)', 0, 0, 16, 16);

  const mark = valleyGroundMark(tx, tz, t);
  if (!mark) return;
  const h = hash2(tx * 17, tz * 29), chip = Math.floor(h * 5);
  switch (mark) {
    case 'quay-border': {
      // Flat blue slate inlay, damaged warm grout, no glowing boundary.
      const horizontal = tz === 58 || tz === 67;
      if (horizontal) {
        fill('#474e5a', 0, 6, 16, 5); fill('#82949a', 0, 7, 16, 3);
        fill('#c1ada0', 1, 6, 6, 1); fill('#51696e', 9, 9, 5, 1);
        if (h < .5) fill('#626166', chip + 4, 6, 3, 5);
      } else {
        fill('#474e5a', 6, 0, 5, 16); fill('#82949a', 7, 0, 3, 16);
        fill('#c1ada0', 6, 2, 1, 6); fill('#51696e', 9, 10, 1, 5);
        if (h < .5) fill('#626166', 6, chip + 4, 5, 3);
      }
      break;
    }
    case 'quay-deck': {
      // Worn planks in two low strips, with chipped gaps revealing stone.
      const lo = tx === 12 ? 3 : 0, hi = tx === 17 ? 13 : 16;
      for (let j = 0; j < 3; j++) {
        const yy = 1 + j * 5;
        if ((tx + tz + j) % 7 === 0) continue;
        fill('#4f4848', lo, yy, hi - lo, 4);
        fill(j % 2 === 0 ? '#917b65' : '#a18b70', lo + 1, yy, Math.max(1, hi - lo - 2), 3);
        fill('#b9a389', lo + 1, yy, Math.max(1, hi - lo - 3), 1);
        fill('#5e5d55', lo + 3, yy + 2, 2, 1);
      }
      break;
    }
    case 'rope': {
      fill('#57515a', 3, 4, 10, 8); fill('#a4977e', 3, 4, 10, 2);
      fill('#a4977e', 3, 5, 2, 6); fill('#b6ac8d', 11, 5, 2, 6);
      fill('#a4977e', 4, 10, 8, 2); fill('#7a7063', 6, 7, 5, 2);
      fill('#b4a184', 10, 12, 4, 1); fill('#7b786b', 12, 13, 3, 1);
      break;
    }
    case 'oar': {
      // Two segments of a discarded broad oar lying on the cobble.
      fill('#4f4849', 1, 4, 11, 3); fill('#a99174', 2, 4, 9, 2);
      fill('#5b5554', 10, 2, 5, 7); fill('#a69780', 11, 2, 3, 6);
      fill('#756862', 3, 10, 4, 2); fill('#a79780', 8, 10, 6, 2);
      break;
    }
    case 'bank-stone': {
      // Squat flat mooring slab with a ring recessed into the top surface.
      fill('#5c5961', 2, 3, 12, 10); fill('#9c9fa4', 3, 3, 10, 8);
      fill('#b7b9b4', 4, 4, 8, 1); fill('#666976', 6, 6, 5, 5);
      fill('#b7b4a6', 7, 6, 3, 1); fill('#b7b4a6', 6, 7, 1, 3);
      fill('#b7b4a6', 10, 7, 1, 3); fill('#b7b4a6', 7, 10, 3, 1);
      break;
    }
    case 'bridge-remnant': {
      // Three broken plank outlines on the DRY approach, with uneven lengths.
      // Preserve a full visible dirt lane through the centre.
      const west = tx < 44, u = west ? 2 : 1;
      for (let j = 0; j < 2; j++) {
        const yy = j === 0 ? 1 : 12, w = 10 + ((tx + tz + j) % 4);
        fill('#504a4f', u, yy, w, 3);
        fill('rgba(162,146,122,.92)', u + 1, yy, w - 2, 2);
        fill('#c1af94', u + 1, yy, w - 3, 1);
      }
      break;
    }
    case 'ridge-edge': {
      const horizontal = tz >= 78, r = h < .5 ? 2 : 3;
      // Old inlaid stones along the border – not a railing and no obstruction.
      if (horizontal) {
        fill('#565b68', 0, 6, 16, 5); fill('#92969c', 1, 6, 5, 3);
        fill('#92969c', 9, 6, 6, 3); fill('#b3ada0', 2, 6, 3, 1);
        fill('#676771', 7, 5, r, 5);
      } else {
        fill('#565b68', 6, 0, 5, 16); fill('#92969c', 6, 1, 3, 5);
        fill('#92969c', 6, 9, 3, 6); fill('#b3ada0', 6, 2, 1, 3);
        fill('#676771', 5, 7, 5, r);
      }
      break;
    }
    case 'terrace-border': {
      // Faded Pigment in a broad, broken mosaic border. No rune emission.
      const horizontal = tz === 29 || tz === 37;
      const pigment = (tx + tz) % 3 === 0 ? '#8f9fa3' :
        (tx + tz) % 3 === 1 ? '#ad9b8f' : '#8a8b9e';
      if (horizontal) {
        fill('#555764', 0, 3, 16, 11); fill('#787b84', 0, 5, 16, 7);
        fill(pigment, 1, 6, 6, 4); fill(pigment, 9, 6, 6, 4);
        fill('#ada99e', 2, 6, 3, 1); fill('#605e65', chip + 5, 5, 2, 7);
      } else {
        fill('#555764', 3, 0, 11, 16); fill('#787b84', 5, 0, 7, 16);
        fill(pigment, 6, 1, 4, 6); fill(pigment, 6, 9, 4, 6);
        fill('#ada99e', 6, 2, 1, 3); fill('#605e65', 5, chip + 5, 7, 2);
      }
      break;
    }
    case 'terrace-fragment': {
      // Small painted tesserae that survived the rain; no pickup or prompt.
      const base = (tx + tz) % 2 ? '#9bafac' : '#b09b96';
      fill('#575865', 3, 3, 10, 10); fill(base, 4, 4, 4, 4); fill(base, 8, 8, 4, 4);
      fill('#b9afa3', 8, 4, 3, 3); fill('#777e8d', 4, 8, 3, 3);
      // Missing individual mosaic pieces.
      fill('#61606d', 10, 4, 2, 2); fill('#65606c', 4, 10, 3, 2);
      break;
    }
  }
}
