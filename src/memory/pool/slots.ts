import type { CpuArena } from '../arena/cpu/arena';
import type { Handle } from '../handles/identity';
import { positive } from '../layout/bytes';

export function createPool(arena: CpuArena, capacity: number) {
  if (positive(capacity) > 0xffffffff) throw new RangeError('Pool too large');
  const { used, capacity: bytes } = arena.stats();
  if (Math.ceil(used / 4) * 4 + capacity * 16 > bytes) throw new RangeError('Insufficient pool storage');
  const epoch = arena.generation();
  const pool = Symbol('pool');
  const generation = arena.column(Uint32Array, capacity);
  const available = arena.column(Uint32Array, capacity);
  const dense = arena.column(Uint32Array, capacity);
  const position = arena.column(Uint32Array, capacity);
  let count = 0;
  let remaining = capacity;
  for (let i = 0; i < capacity; i++) available[i] = capacity - i - 1;
  function has(h: Handle) {
    return (
      epoch === arena.generation() &&
      h.pool === pool &&
      Number.isInteger(h.slot) &&
      h.slot >= 0 &&
      h.slot < capacity &&
      position[h.slot] > 0 &&
      generation[h.slot] === h.generation
    );
  }
  function acquire(): Handle | null {
    if (!remaining || epoch !== arena.generation()) return null;
    const slot = available[--remaining];
    dense[count] = slot;
    position[slot] = ++count;
    return Object.freeze({ pool, slot, generation: generation[slot] });
  }
  function release(h: Handle) {
    if (!has(h)) return false;
    const slot = h.slot;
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
    for (let i = 0; i < count; i++) visit(dense[i]);
  }
  return Object.freeze({
    acquire,
    release,
    has,
    forEach,
    size: () => (epoch === arena.generation() ? count : 0),
  });
}
