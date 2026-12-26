import type { CpuArena } from '../arena/cpu/arena';
import type { Handle } from '../handles/identity';
import { createRows } from './columns';

// Shared token key marking which row pool owns an object's numeric accessors.
// It is a single module-level symbol, so every pool created here sees the same
// key without any mutable global registry.
const BINDING = Symbol('rowPoolBinding');

type Entry = { readonly handle: Handle; epoch: number };
type Binding = Record<symbol, unknown>;

/**
 * Generic generation-checked numeric pool for compatibility objects.
 * The domain factory stays the state owner; this helper only implements the
 * shared attach / sync / release / releaseAll lifecycle over `createRows`.
 *
 * - Enrolled keys are getters in readonly mode. Only the owner may write rows.
 * - Leaving the active set writes the last values back as plain data before
 *   the slot is recycled, so retained references cannot write into the next
 *   occupant.
 * - An object can only be bound to one pool at a time. Attaching an object
 *   already owned by another live pool is rejected instead of redefining its
 *   accessors and cross-writing two storages.
 * - `read` / `write` validate that the object is active in this pool and that
 *   the arena generation still matches; stale commands throw `Expired row`.
 */
export function createRowPool<K extends string, T extends Record<K, number>>(
  arena: CpuArena,
  capacity: number,
  keys: readonly K[],
  access: 'internal' | 'readonly' = 'internal',
) {
  const rows = createRows(arena, capacity, keys);
  const active = new Map<T, Entry>();
  const arenaEpoch = arena.generation();
  const owner = Symbol('rowPoolOwner');
  let epoch = 0;

  function live() {
    if (arena.generation() === arenaEpoch) return true;
    active.clear();
    return false;
  }
  function bindingOf(value: T) {
    return (value as unknown as Binding)[BINDING];
  }
  function bind(value: T, handle: Handle) {
    for (const key of keys)
      Object.defineProperty(value, key, {
        enumerable: true,
        configurable: true,
        get: () => rows.read(handle, key),
        set: access === 'internal' ? (next: number) => rows.write(handle, key, next) : undefined,
      });
    Object.defineProperty(value, BINDING, {
      value: owner,
      enumerable: false,
      configurable: true,
      writable: false,
    });
  }
  function detach(value: T, handle: Handle) {
    for (const key of keys)
      Object.defineProperty(value, key, {
        enumerable: true,
        configurable: true,
        writable: true,
        value: rows.read(handle, key),
      });
    Reflect.deleteProperty(value, BINDING);
    rows.release(handle);
  }
  function attach(value: T) {
    if (!live()) throw new RangeError('Row pool is not live');
    const entry = active.get(value);
    if (entry) {
      entry.epoch = epoch;
      return value;
    }
    const bound = bindingOf(value);
    if (bound !== undefined && bound !== owner)
      throw new RangeError('Row object is already bound to another pool');
    const handle = rows.acquire(value);
    if (!handle) throw new RangeError('Session entity capacity exceeded');
    bind(value, handle);
    active.set(value, { handle, epoch });
    return value;
  }
  function sync(first: readonly T[], second?: readonly T[]) {
    if (!live()) return;
    epoch++;
    for (const group of [first, second]) {
      if (!group) continue;
      for (const value of group) {
        const entry = active.get(value);
        if (entry) entry.epoch = epoch;
      }
    }
    for (const [value, entry] of active) {
      if (entry.epoch === epoch) continue;
      detach(value, entry.handle);
      active.delete(value);
    }
    for (const group of [first, second]) {
      if (!group) continue;
      for (const value of group) if (!active.has(value)) attach(value);
    }
  }
  function release(value: T) {
    if (!live()) return false;
    const entry = active.get(value);
    if (!entry) return false;
    detach(value, entry.handle);
    active.delete(value);
    return true;
  }
  function releaseAll() {
    if (live()) for (const [value, entry] of active) detach(value, entry.handle);
    active.clear();
  }
  function has(value: T) {
    return live() && active.has(value);
  }
  function size() {
    return live() ? active.size : 0;
  }
  function handleOf(value: T) {
    if (!live()) return null;
    return active.get(value)?.handle ?? null;
  }
  function read(value: T, key: K) {
    const handle = handleOf(value);
    if (!handle) throw new Error('Expired row');
    return rows.read(handle, key);
  }
  function write(value: T, key: K, next: number) {
    const handle = handleOf(value);
    if (!handle) throw new Error('Expired row');
    rows.write(handle, key, next);
  }
  return Object.freeze({ attach, sync, release, releaseAll, has, size, read, write });
}

export type RowPool<K extends string, T extends Record<K, number>> = ReturnType<
  typeof createRowPool<K, T>
>;
