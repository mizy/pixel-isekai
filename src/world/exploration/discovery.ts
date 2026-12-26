import { EXPLORE_CELL_TILES, EXPLORE_GRID, POIS, TILE } from '../../data';

type Discoveries = Readonly<Record<string, Readonly<{ found: boolean }> | undefined>>;

export function explorationRowsAt(x: number, y: number, rows: readonly number[]) {
  const cx = Math.floor(x / TILE / EXPLORE_CELL_TILES);
  const cz = Math.floor(y / TILE / EXPLORE_CELL_TILES);
  let mask = 0;
  for (let dx = -1; dx <= 1; dx++) {
    const column = cx + dx;
    if (column >= 0 && column < EXPLORE_GRID) mask |= 1 << column;
  }
  const changes: Readonly<{ row: number; bits: number }>[] = [];
  for (let dz = -1; dz <= 1; dz++) {
    const row = cz + dz;
    if (row < 0 || row >= EXPLORE_GRID) continue;
    const previous = rows[row] ?? 0;
    if ((previous & mask) !== mask) changes.push(Object.freeze({ row, bits: previous | mask }));
  }
  return Object.freeze(changes);
}

export function countFoundPois(found: Discoveries): number {
  let count = 0;
  for (const def of POIS) if (found[def.id]?.found) count++;
  return count;
}

export function nearbyUndiscoveredPois(x: number, y: number, found: Discoveries) {
  const ids: string[] = [];
  for (const def of POIS) {
    if (found[def.id]?.found) continue;
    const dx = (def.tx + 0.5) * TILE - x;
    const dy = (def.tz + 0.5) * TILE - y;
    if (Math.hypot(dx, dy) <= 76) ids.push(def.id);
  }
  return Object.freeze(ids);
}
