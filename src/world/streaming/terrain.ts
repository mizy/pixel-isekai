import { H as BASE_H, W as BASE_W } from '../../data';
import { CHUNK_PX, WORLD_CHUNKS, chunkRange } from '../chunks/range';

export const MAX_CHUNK_CACHE = 12;

export interface TerrainChunkHandle {
  readonly id: string;
  readonly source: HTMLCanvasElement;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface TerrainChunks {
  visible(camX: number, camY: number, width?: number, height?: number): readonly TerrainChunkHandle[];
  readonly cachedChunks: number;
  clear(): void;
  dispose(): void;
}

type Schedule = (work: () => void) => () => void;

function idle(work: () => void) {
  if (typeof requestIdleCallback !== 'function') return () => {};
  const id = requestIdleCallback(work);
  return () => cancelIdleCallback(id);
}

export function createTerrainChunks(
  paintChunk: (cx: number, cz: number) => HTMLCanvasElement,
  scheduleOrColumns: Schedule | number = idle,
  regionId = 'terrain',
): TerrainChunks {
  const columns = typeof scheduleOrColumns === 'number' ? scheduleOrColumns : WORLD_CHUNKS;
  const schedule = typeof scheduleOrColumns === 'function' ? scheduleOrColumns : idle;
  if (!Number.isSafeInteger(columns) || columns < 1) throw new RangeError('Invalid terrain bounds');
  const cache = new Map<number, TerrainChunkHandle>();
  let previous: ReturnType<typeof chunkRange> | undefined;
  let visibleNow: readonly TerrainChunkHandle[] = Object.freeze([]);
  let generation = 0;
  let cancel: (() => void) | undefined;
  let closed = false;
  let clearing = false;

  function stopIdle(stop?: () => void) {
    try { stop?.(); } catch (error) { console.error('Terrain cancellation failed', error); }
  }
  function invalidate() {
    const request = ++generation;
    const stop = cancel;
    cancel = undefined;
    // A failed idle cancellation cannot retain a visible cache or authorize
    // the old callback. It already carries an obsolete request number.
    stopIdle(stop);
    return request;
  }
  function clear() {
    if (clearing) return;
    clearing = true;
    previous = undefined;
    visibleNow = Object.freeze([]);
    cache.clear();
    try { invalidate(); } finally { clearing = false; }
  }
  function paint(x: number, z: number) {
    return Object.freeze({
      id: regionId + ':' + x + ',' + z, source: paintChunk(x, z),
      x: x * CHUNK_PX, y: z * CHUNK_PX, width: CHUNK_PX, height: CHUNK_PX,
    });
  }
  function retain(key: number, handle: TerrainChunkHandle) {
    cache.delete(key);
    cache.set(key, handle);
    if (cache.size > MAX_CHUNK_CACHE) cache.delete(cache.keys().next().value!);
  }

  // Only the leading edge, one paint per idle callback. Visible entries have
  // just been promoted, so spare slots evict only older, off-screen terrain.
  function prefetch(range: ReturnType<typeof chunkRange>, dx: number, dz: number) {
    let spare = MAX_CHUNK_CACHE - visibleNow.length;
    if (!visibleNow.length || spare <= 0) return;
    const request = generation;
    const vertical = dz !== 0 && Math.abs(dz) >= Math.abs(dx);
    const edge = vertical ? (dz < 0 ? range.top - 1 : range.bottom + 1)
      : (dx < 0 ? range.left - 1 : range.right + 1);
    if (edge < 0 || edge >= columns) return;
    let cursor = vertical ? range.left : range.top;
    const end = vertical ? range.right : range.bottom;
    function next() {
      while (cursor <= end && spare > 0 && generation === request) {
        const offset = cursor++;
        const x = vertical ? offset : edge, z = vertical ? edge : offset;
        const key = z * columns + x;
        if (cache.has(key)) continue;
        spare--;
        let ran = false;
        const stop = schedule(() => {
          if (ran || generation !== request) return;
          ran = true;
          cancel = undefined;
          let handle;
          try {
            handle = paint(x, z);
          } catch {
            return; // Optional work. A visible miss retries synchronously.
          }
          if (generation !== request || cache.has(key)) return;
          retain(key, handle);
          next();
        });
        if (!ran) {
          if (generation === request) cancel = stop;
          else stopIdle(stop);
        }
        break;
      }
    }
    next();
  }

  function visible(camX: number, camY: number, width = BASE_W, height = BASE_H) {
    if (closed || clearing) return visibleNow;
    const range = chunkRange(camX, camY, width, height);
    range.left = Math.max(0, range.left);
    range.top = Math.max(0, range.top);
    range.right = Math.min(columns - 1, range.right);
    range.bottom = Math.min(columns - 1, range.bottom);
    const { left, top, right, bottom } = range;
    const last = previous;
    if (last && last.left === left && last.top === top && last.right === right && last.bottom === bottom)
      return visibleNow;
    previous = undefined;
    const request = invalidate();
    if (request !== generation || closed) return visibleNow;
    const handles: TerrainChunkHandle[] = [];
    for (let z = top; z <= bottom; z++) {
      for (let x = left; x <= right; x++) {
        const key = z * columns + x;
        const handle = cache.get(key) ?? paint(x, z);
        if (request !== generation || closed) return visibleNow;
        retain(key, handle);
        handles.push(handle);
      }
    }
    if (request !== generation || closed) return visibleNow;
    previous = range;
    visibleNow = Object.freeze(handles);
    prefetch(range, last ? left - last.left || right - last.right : 1,
      last ? top - last.top || bottom - last.bottom : 0);
    return visibleNow;
  }
  return Object.freeze({
    visible,
    clear,
    dispose() {
      if (closed) return;
      closed = true;
      clear();
    },
    get cachedChunks() { return cache.size; },
  });
}
