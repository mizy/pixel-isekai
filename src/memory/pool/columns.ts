import type { CpuArena } from '../arena/cpu/arena';
import type { Handle } from '../handles/identity';
import { createPool, slotBytes } from './slots';

// All writes go through generation-checked commands. Never lend a raw column
// to an actor, a renderer, a save snapshot or an asynchronous consumer.
export function createRows<K extends string>(arena: CpuArena, capacity: number, keys: readonly K[]) {
  const { used, capacity: bytes } = arena.stats();
  if (!keys.length || new Set(keys).size !== keys.length) throw new Error('Invalid columns');
  const end = Math.ceil(used / 4) * 4 + slotBytes(capacity);
  if (Math.ceil(end / 8) * 8 + capacity * 8 * keys.length > bytes) throw new RangeError('Insufficient row storage');
  const pool = createPool(arena, capacity, true);
  const columns = new Map(keys.map((key) => [key, arena.column(Float64Array, capacity)]));
  function acquire(values: Readonly<Record<K, number>>) {
    const handle = pool.acquire();
    if (!handle) return null;
    try {
      for (const [key, column] of columns) column[handle.slot] = values[key];
    } catch (error) {
      pool.release(handle);
      throw error;
    }
    return handle;
  }
  function read(handle: Handle, key: K) {
    if (!pool.has(handle)) throw new Error('Expired row');
    return columns.get(key)![handle.slot];
  }
  function write(handle: Handle, key: K, value: number) {
    if (!pool.has(handle)) throw new Error('Expired row');
    columns.get(key)![handle.slot] = value;
  }
  return Object.freeze({ acquire, read, write, release: pool.release, size: pool.size });
}
