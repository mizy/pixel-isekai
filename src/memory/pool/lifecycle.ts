import type { CpuArena } from '../arena/cpu/arena';
import type { Handle } from '../handles/identity';
import { createRows } from './columns';

// Shared token key marking which row pool owns an object's numeric accessors.
// It is a single module-level symbol, so every pool created here sees the same
// key without any mutable global registry.
const BINDING = Symbol('rowPoolBinding');

type Entry = { handle: Handle; epoch: number; retired?: Record<string, number> };
type Binding = Record<symbol, unknown>;

/**
 * Generic generation-checked numeric pool for compatibility objects.
 * The domain factory stays the state owner; this helper only implements the
 * shared attach / sync / release / releaseAll lifecycle over `createRows`.
 *
 * - Enrolled keys are getters in readonly mode. Only the owner may write rows.
 * - Immutable views keep frozen getters backed by detached values after retirement.
 * - For the other modes, leaving the active set writes the last values back as plain data before
 *   the slot is recycled, so retained references cannot write into the next
 *   occupant.
 * - An object can only be bound to one pool at a time. Attaching an object
 *   already owned by another live pool is rejected instead of redefining its
 *   accessors and cross-writing two storages.
 * - `read` / `write` validate that the object is active in this pool and that
 *   the arena generation still matches; stale commands throw `Expired row`.
 */
export function createRowPool<K extends string, T extends Partial<Record<K, number>>>(
  arena: CpuArena,
  capacity: number,
  fields: readonly K[],
  access: 'internal' | 'readonly' | 'immutable' = 'internal',
) {
  const keys = [...fields];
  const rows = createRows(arena, capacity, keys);
  const active = new Map<T, Entry>();
  const arenaEpoch = arena.generation();
  const owner = Symbol('rowPoolOwner');
  let epoch = 0;
  let preparing = false;

  function live() {
    if (arena.generation() === arenaEpoch) return true;
    active.clear();
    return false;
  }
  function assertBindable(value: T) {
    if ((value as unknown as Binding)[BINDING] !== undefined)
      throw new RangeError('Row object is already bound to another pool');
    if (!Object.isExtensible(value)) throw new TypeError('Row is not extensible');
    if (access === 'immutable') {
      // Freezing an accessor cannot fix its return value or disable its setter.
      for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(value))) {
        if (!('value' in descriptor)) throw new TypeError('Invalid row accessor');
      }
    }
    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (descriptor && (!descriptor.configurable || !('value' in descriptor) ||
          typeof (descriptor.value ?? 0) !== 'number')) throw new TypeError('Invalid row column');
    }
  }
  function validateIncoming(group: readonly T[]) {
    if (!live()) throw new RangeError('Row pool is not live');
    for (const value of group) if (!active.has(value)) assertBindable(value);
  }
  function bind(value: T, entry: Entry) {
    for (const key of keys) Object.defineProperty(value, key, {
      enumerable: true, configurable: true,
      get: () => entry.retired ? entry.retired[key] : rows.read(entry.handle, key),
      set: access === 'internal' ? (next: number) => rows.write(entry.handle, key, next) : undefined,
    });
    Object.defineProperty(value, BINDING, { value: owner, configurable: true });
  }
  // Bind all incoming objects before retiring any old slot. No caller code
  // (including getters and defineProperty traps) runs in the acquire phase.
  function prepare(value: T) {
    assertBindable(value);
    const saved = new Map<K, PropertyDescriptor | undefined>();
    const initial = Object.create(null) as Record<K, number>;
    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      saved.set(key, descriptor);
      const n = (access === 'immutable' ? descriptor?.value : value[key]) ?? 0;
      if (typeof n !== 'number') throw new TypeError('Invalid numeric column');
      initial[key] = n;
    }
    const entry = { epoch, retired: initial } as Entry;
    function rollback() {
      Reflect.deleteProperty(value, BINDING);
      for (const [key, descriptor] of saved) {
        if (descriptor) Reflect.defineProperty(value, key, descriptor);
        else Reflect.deleteProperty(value, key);
      }
    }
    try {
      bind(value, entry);
    } catch (error) {
      rollback();
      throw error;
    }
    return {
      rollback,
      seal() {
        if (access === 'immutable') Object.freeze(value);
      },
      commit() {
        const slot = rows.acquire(initial);
        if (!slot) throw new RangeError('Session entity capacity exceeded');
        entry.handle = slot;
        entry.retired = undefined;
        active.set(value, entry);
      },
    };
  }
  function detach(value: T, handle: Handle) {
    if (access === 'immutable') {
      // The frozen shell keeps its own last values. Recycle only the private row.
      const final = Object.create(null) as Record<string, number>;
      for (const key of keys) final[key] = rows.read(handle, key);
      active.get(value)!.retired = final;
      rows.release(handle);
      return;
    }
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
    if (preparing) throw new Error('Row registration in progress');
    if (!live()) throw new RangeError('Row pool is not live');
    const entry = active.get(value);
    if (entry) {
      entry.epoch = epoch;
      return value;
    }
    if (active.size >= capacity) throw new RangeError('Session entity capacity exceeded');
    preparing = true;
    let incoming: ReturnType<typeof prepare> | undefined;
    try {
      incoming = prepare(value);
      incoming.seal();
      if (!live()) throw new RangeError('Row pool is not live');
      incoming.commit();
    } catch (error) {
      incoming?.rollback();
      throw error;
    } finally {
      preparing = false;
    }
    return value;
  }
  function sync(first: readonly T[], second?: readonly T[]) {
    if (preparing) throw new Error('Row registration in progress');
    if (!live()) return;
    preparing = true;
    epoch++;
    let incoming: Map<T, ReturnType<typeof prepare>> | undefined;
    let retained = 0;
    try {
      for (let i = 0; i < first.length + (second?.length ?? 0); i++) {
        const value = i < first.length ? first[i] : second![i - first.length];
        const entry = active.get(value);
        if (entry) {
          if (entry.epoch !== epoch) retained++;
          entry.epoch = epoch;
        } else if (!incoming?.has(value)) {
          incoming ??= new Map();
          incoming.set(value, prepare(value));
        }
      }
      if (retained + (incoming?.size ?? 0) > capacity)
        throw new RangeError('Session entity capacity exceeded');
      if (incoming && access === 'immutable') {
        // Reject proxies before freezing any member of a multi-row change.
        // The staged getters still read initial values, never an unowned slot.
        if (incoming.size > 1) structuredClone([...incoming.keys()]);
        for (const row of incoming.values()) row.seal();
      }
      if (!live()) throw new RangeError('Row pool is not live');
      if (retained < active.size) {
        for (const [value, entry] of active) {
          if (entry.epoch === epoch || access === 'immutable') continue;
          if (!Object.getOwnPropertyDescriptor(value, BINDING)?.configurable ||
              keys.some(key => !Object.getOwnPropertyDescriptor(value, key)?.configurable))
            throw new TypeError('Enrolled row cannot be detached');
        }
        for (const [value, entry] of active) {
          if (entry.epoch === epoch) continue;
          detach(value, entry.handle);
          active.delete(value);
        }
      }
      if (incoming) for (const row of incoming.values()) row.commit();
    } catch (error) {
      if (incoming) for (const row of incoming.values()) row.rollback();
      throw error;
    } finally {
      preparing = false;
    }
  }
  function release(value: T) {
    if (preparing) throw new Error('Row registration in progress');
    if (!live()) return false;
    const entry = active.get(value);
    if (!entry) return false;
    detach(value, entry.handle);
    active.delete(value);
    return true;
  }
  function releaseAll() {
    if (preparing) throw new Error('Row registration in progress');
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
    if (preparing) throw new Error('Row registration in progress');
    const handle = handleOf(value);
    if (!handle) throw new Error('Expired row');
    rows.write(handle, key, next);
  }
  return Object.freeze({ attach, sync, validateIncoming, release, releaseAll, has, size, read, write });
}

export type RowPool<K extends string, T extends Partial<Record<K, number>>> = ReturnType<
  typeof createRowPool<K, T>
>;
