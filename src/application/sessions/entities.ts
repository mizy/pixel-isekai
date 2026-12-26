import type { Monster, Projectile } from '../../data';
import { createRows, type CpuArena, type Handle } from '../../memory';

// Keep the existing debug and save object shape. Numeric properties delegate
// to private columns. Unlinked objects get detached values before recycling,
// so a retained reference can never write into the next occupant.
function bindings<K extends string, T extends Record<K, number>>(
  arena: CpuArena,
  capacity: number,
  keys: readonly K[],
) {
  const rows = createRows(arena, capacity, keys);
  const active = new Map<T, { handle: Handle; epoch: number }>();
  let epoch = 0;
  function attach(value: T) {
    const current = active.get(value);
    if (current) {
      current.epoch = epoch;
      return value;
    }
    const handle = rows.acquire(value);
    if (!handle) throw new RangeError('Session entity capacity exceeded');
    for (const key of keys)
      Object.defineProperty(value, key, {
        enumerable: true,
        configurable: true,
        get: () => rows.read(handle, key),
        set: (v: number) => rows.write(handle, key, v),
      });
    active.set(value, { handle, epoch });
    return value;
  }
  function sync(first: readonly T[], second?: readonly T[]) {
    epoch++;
    for (const group of [first, second]) {
      if (group)
        for (const entity of group) {
          const row = active.get(entity);
          if (row) row.epoch = epoch;
        }
    }
    for (const [value, entry] of active) {
      if (entry.epoch === epoch) continue;
      for (const key of keys)
        Object.defineProperty(value, key, {
          enumerable: true,
          configurable: true,
          writable: true,
          value: rows.read(entry.handle, key),
        });
      rows.release(entry.handle);
      active.delete(value);
    }
    for (const value of first) if (!active.has(value)) attach(value);
    if (second) for (const value of second) if (!active.has(value)) attach(value);
  }
  return { attach, sync };
}

const monsterFields = ['x', 'y', 'hp', 'attackCd', 'hurtT', 'flashT', 'animT', 'targetX', 'targetY'] as const;
const projectileFields = ['x', 'y', 'vx', 'vy', 'life', 'trail'] as const;
export function createEntities(arena: CpuArena) {
  const monsters = bindings<(typeof monsterFields)[number], Monster>(arena, 1024, monsterFields);
  const shots = bindings<(typeof projectileFields)[number], Projectile>(arena, 1024, projectileFields);
  return {
    monster: monsters.attach,
    projectile: shots.attach,
    sync: (world: readonly Monster[], flight: readonly Projectile[], dungeon?: readonly Monster[]) => {
      monsters.sync(world, dungeon);
      shots.sync(flight);
    },
  };
}
