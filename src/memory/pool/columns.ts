import type { CpuArena } from '../arena/cpu/arena';
import type { Handle } from '../handles/identity';
import { createPool, slotBytes } from './slots';

// All writes go through generation-checked commands. Never lend a raw column
// to an actor, a renderer, a save snapshot or an asynchronous consumer.
export function createRows<K extends string>(arena: CpuArena, capacity: number, keys: readonly K[]) {
  keys = [...keys];
  const { used, capacity: bytes } = arena.stats();
  if (!keys.length || new Set(keys).size !== keys.length) throw new Error('Invalid columns');
  const end = Math.ceil(used / 4) * 4 + slotBytes(capacity);
  if (Math.ceil(end / 8) * 8 + capacity * 8 * keys.length > bytes) throw new RangeError('Insufficient row storage');
  const epoch = arena.generation();
  const pool = createPool(arena, capacity, true);
  const columns = new Map(keys.map((key) => [key, arena.column(Float64Array, capacity)]));
  function acquire(values: Readonly<Record<K, number>>) {
    if (epoch !== arena.generation() || pool.size() === capacity) return null;
    const snapshot = keys.map(key => {
      const value = values[key];
      if (typeof value !== 'number') throw new TypeError('Invalid numeric column');
      return value;
    });
    // Getters may reset the Arena or acquire the last row recursively.
    const handle = pool.acquire();
    if (!handle) return null;
    for (let i = 0; i < keys.length; i++) columns.get(keys[i])![handle.slot] = snapshot[i];
    return handle;
  }
  function checkedSlot(handle: Handle) {
    const slot = pool.slotOf(handle);
    if (slot < 0) throw new Error('Expired row');
    return slot;
  }
  function read(handle: Handle, key: K) {
    return columns.get(key)![checkedSlot(handle)];
  }
  function write(handle: Handle, key: K, value: number) {
    if (typeof value !== 'number') throw new TypeError('Invalid numeric column');
    columns.get(key)![checkedSlot(handle)] = value;
  }
  return Object.freeze({ acquire, read, write, release: pool.release, size: pool.size });
}
