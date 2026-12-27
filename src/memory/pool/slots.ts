import type { CpuArena } from '../arena/cpu/arena';
import { createHandle, matchingSlot, type Handle } from '../handles/identity';
import { positive } from '../layout/bytes';

// Positions use zero as the inactive sentinel and store dense index + 1.
export const slotBytes = (capacity: number) => capacity * (capacity <= 65535 ? 10 : 16);

export function createPool(arena: CpuArena, capacity: number, compact = false) {
  if (positive(capacity) > 0xffffffff) throw new RangeError('Pool too large');
  const { used, capacity: bytes } = arena.stats();
  if (Math.ceil(used / 4) * 4 + (compact ? slotBytes(capacity) : capacity * 16) > bytes) throw new RangeError('Insufficient pool storage');
  const epoch = arena.generation();
  const pool = Symbol('pool');
  const generation = arena.column(Uint32Array, capacity);
  const index = compact && capacity <= 65535 ? Uint16Array : Uint32Array;
  const available = arena.column<Uint16Array | Uint32Array>(index, capacity);
  const dense = arena.column<Uint16Array | Uint32Array>(index, capacity);
  const position = arena.column<Uint16Array | Uint32Array>(index, capacity);
  let count = 0;
  let remaining = capacity;
  for (let i = 0; i < capacity; i++) available[i] = capacity - i - 1;
  function slotOf(h: Handle) {
    // Snapshot external properties before checking the Arena epoch.
    const slot = matchingSlot(h, pool, generation);
    return epoch === arena.generation() && slot >= 0 && position[slot] > 0 ? slot : -1;
  }
  function has(h: Handle) {
    return slotOf(h) >= 0;
  }
  function acquire(): Handle | null {
    if (!remaining || epoch !== arena.generation()) return null;
    const slot = available[--remaining];
    dense[count] = slot;
    position[slot] = ++count;
    return createHandle(pool, slot, generation[slot]);
  }
  function release(h: Handle) {
    const slot = slotOf(h);
    if (slot < 0) return false;
    const i = position[slot] - 1;
    const last = dense[--count];
    dense[i] = last;
    position[last] = i + 1;
    position[slot] = 0;
    if (generation[slot] !== 0xffffffff) {
      generation[slot]++;
      available[remaining++] = slot;
    }
    return true;
  }
  function forEach(visit: (slot: number) => void) {
    if (epoch !== arena.generation()) return;
    for (let i = 0; i < count && epoch === arena.generation(); i++) visit(dense[i]);
  }
  return Object.freeze({
    acquire,
    release,
    has,
    slotOf,
    forEach,
    size: () => (epoch === arena.generation() ? count : 0),
  });
}
