import { createDeadlineResult, createWorkerPool } from '../../compute';
import { MAP_TILES, TILE } from '../../data';
import { connectedTiles } from './reachability';

export function createNavigation(solid: Uint8Array, columns = MAP_TILES) {
  if (!Number.isSafeInteger(columns) || columns < 1 || solid.length !== columns ** 2) throw new RangeError('Invalid world navigation grid');
  const ready = createDeadlineResult(() => ({ source: 'cpu', labels: connectedTiles(solid, columns) }));
  let pool: ReturnType<typeof createWorkerPool> | undefined;
  let result: ReturnType<typeof ready.take> | undefined;
  let closed = false,
    started = false;
  function release() {
    pool?.dispose();
    pool = undefined;
  }
  function start(spawn?: () => Worker) {
    if (started || closed || result) return;
    started = true;
    // The existing worker protocol accepts only the main-world plane. Smaller regions use the same CPU query.
    if (columns !== MAP_TILES || (!spawn && typeof Worker === 'undefined')) return;
    try {
      pool = createWorkerPool(
        spawn ??
          (() =>
            new Worker(new URL('../generation/landscape.worker.ts', import.meta.url), { type: 'module' })),
        1,
        0,
      );
      void pool
        .run('walkableRegions', solid)
        .then(
          (buffer) => {
            if (!closed && buffer.byteLength === solid.length * 4)
              ready.resolve({ source: 'worker', labels: new Uint32Array(buffer) });
          },
          () => {},
        )
        .finally(release);
    } catch {
      release();
    }
  }
  function index(x: number, y: number) {
    if (!(x >= 0 && x < columns * TILE && y >= 0 && y < columns * TILE)) return -1;
    return Math.floor(y / TILE) * columns + Math.floor(x / TILE);
  }
  function reachable(fromX: number, fromY: number, x: number, y: number) {
    if (closed) return false;
    const first = index(fromX, fromY),
      last = index(x, y);
    if (first < 0 || last < 0 || solid[first] || solid[last]) return false;
    if (!result) {
      result = ready.take();
      release();
    }
    const labels = result.labels;
    return labels[first] !== 0 && labels[first] === labels[last];
  }
  function dispose() {
    closed = true;
    result = undefined;
    ready.cancel();
    release();
  }
  return Object.freeze({
    start,
    reachable,
    dispose,
    backend: () => (closed ? 'closed' : (result?.source ?? 'pending')),
  });
}
