import { MAP_TILES } from '../../data';

// Each open cell is enqueued at most once. A shared scratch queue is reused
// for all islands; only the component labels are returned to the caller.
export function connectedTiles(blocked: Uint8Array, columns: number) {
  if (!Number.isSafeInteger(columns) || columns < 1 || !blocked.length || blocked.length % columns)
    throw new RangeError('Invalid collision grid');
  const labels = new Uint32Array(blocked.length);
  const queue = new Uint32Array(blocked.length);
  let group = 0,
    end = 0;
  function visit(cell: number) {
    if (blocked[cell] || labels[cell]) return;
    labels[cell] = group;
    queue[end++] = cell;
  }
  for (let cell = 0; cell < blocked.length; cell++) {
    if (blocked[cell] || labels[cell]) continue;
    group++;
    end = 0;
    visit(cell);
    for (let i = 0; i < end; i++) {
      const at = queue[i],
        x = at % columns;
      if (x > 0) visit(at - 1);
      if (x + 1 < columns) visit(at + 1);
      if (at >= columns) visit(at - columns);
      if (at + columns < blocked.length) visit(at + columns);
    }
  }
  return labels;
}

export function walkableRegions(input: ArrayBuffer) {
  if (input.byteLength !== MAP_TILES ** 2) throw new RangeError('Invalid region size');
  return connectedTiles(new Uint8Array(input), MAP_TILES).buffer;
}
