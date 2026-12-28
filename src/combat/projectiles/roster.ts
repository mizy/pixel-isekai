import type { Projectile } from '../../data';
import { createRowPool, type CpuArena } from '../../memory';
import { stepFlight, type FlightPoint, type FlightStep } from './flight';

/** Numeric projectile columns owned by combat while a shot is in flight. */
export const PROJECTILE_NUMERIC_FIELDS = Object.freeze(['x', 'y', 'vx', 'vy', 'life', 'trail'] as const);

export type ProjectileNumericField = (typeof PROJECTILE_NUMERIC_FIELDS)[number];

export interface ProjectileAdvanceReceipt extends FlightStep {
  /** True when life reached or crossed zero on this step; settle hits, then retire the shot. */
  readonly exhausted: boolean;
}

export function createProjectileRoster(arena: CpuArena, capacity = 1024) {
  const pool = createRowPool<ProjectileNumericField, Projectile>(arena, capacity, PROJECTILE_NUMERIC_FIELDS, 'immutable');
  const { release, releaseAll, has, size } = pool;

  // A frozen row must never inherit mutable defaults. Check descriptors before
  // reading any producer fields, including optional homing and damage metadata.
  function validateRows(group: readonly Projectile[]) {
    pool.validateIncoming(group);
    for (const value of group) {
      if (has(value)) continue;
      const prototype = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null)
        throw new TypeError('Inherited projectile configuration');
      for (const key of ['owner', 'element', 'kind', 'dmg', 'crit', 'target'] as const) {
        if (key in value && !Object.hasOwn(value, key)) throw new TypeError('Inherited projectile field');
      }
      const { dmg, crit, owner, element, kind } = value;
      if (PROJECTILE_NUMERIC_FIELDS.some(key => !Number.isFinite(value[key] ?? 0)) ||
          (dmg !== undefined && !Number.isFinite(dmg)) ||
          (crit !== undefined && typeof crit !== 'boolean') ||
          (owner !== undefined && owner !== 'player' && owner !== 'enemy') ||
          (element !== undefined && element !== 'fire' && element !== 'ice') ||
          (kind !== undefined && kind !== 'fireball' && kind !== 'orb' && !(kind === 'arrow' && owner === 'player') && !(kind === 'shard' && owner === 'enemy')))
        throw new TypeError('Invalid projectile configuration');
    }
  }
  const empty: readonly Projectile[] = Object.freeze([]);
  // Scene flights keep their frozen membership until a spawn or retirement.
  // Cache only the list, never the validity of a row or its current values.
  const batches = new WeakMap<readonly Projectile[], readonly Projectile[]>();
  function membership(group: readonly Projectile[]): readonly Projectile[] {
    const known = batches.get(group);
    if (known) return known;
    const length = group.length;
    if (!Number.isSafeInteger(length) || length < 0) throw new TypeError('Invalid projectile batch');
    if (!length) return empty;
    const snapshot: Projectile[] = [];
    for (let i = 0; i < length; i++) {
      const item = Object.getOwnPropertyDescriptor(group, i);
      if (!item || !('value' in item)) throw new TypeError('Invalid projectile batch accessor');
      snapshot.push(item.value);
    }
    Object.freeze(snapshot);
    batches.set(snapshot, snapshot);
    if (Object.isFrozen(group)) batches.set(group, snapshot);
    return snapshot;
  }
  function validateIncoming(group: readonly Projectile[]): readonly Readonly<Projectile>[] {
    const batch = membership(group);
    validateRows(batch);
    return batch;
  }
  function attach(value: Projectile): Readonly<Projectile> {
    if (!has(value)) validateRows([value]);
    return pool.attach(value);
  }
  function sync(first: readonly Projectile[], second?: readonly Projectile[]) {
    const a = membership(first);
    const b = second && membership(second);
    validateRows(a);
    if (b) validateRows(b);
    pool.sync(a, b);
  }
  /**
   * Advance one enrolled shot by `dt`: life, optional homing steering toward
   * `steerToward`, position and trail. Returns a frozen receipt, or null when
   * the reference is expired (released, never enrolled or arena reset) or the
   * arguments are invalid; rejected calls write nothing.
   */
  function advance(
    projectile: Projectile,
    dt: number,
    steerToward: FlightPoint | null = null,
  ): ProjectileAdvanceReceipt | null {
    if (!has(projectile) || !Number.isFinite(dt) || dt < 0) return null;
    if (steerToward !== null && !(Number.isFinite(steerToward.x) && Number.isFinite(steerToward.y)))
      return null;
    const step = stepFlight(
      {
        x: pool.read(projectile, 'x'),
        y: pool.read(projectile, 'y'),
        vx: pool.read(projectile, 'vx'),
        vy: pool.read(projectile, 'vy'),
        life: pool.read(projectile, 'life'),
        trail: pool.read(projectile, 'trail'),
      },
      dt,
      steerToward,
    );
    pool.write(projectile, 'life', step.life);
    pool.write(projectile, 'vx', step.velocity.vx);
    pool.write(projectile, 'vy', step.velocity.vy);
    pool.write(projectile, 'x', step.to.x);
    pool.write(projectile, 'y', step.to.y);
    pool.write(projectile, 'trail', step.trail);
    return Object.freeze({ ...step, exhausted: step.life <= 0 });
  }
  /**
   * Move an enrolled shot to its contact point. Returns the frozen point, or
   * null when the reference is expired or the point is not finite; rejected
   * calls write nothing.
   */
  function contact(projectile: Projectile, x: number, y: number): FlightPoint | null {
    if (!has(projectile) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    pool.write(projectile, 'x', x);
    pool.write(projectile, 'y', y);
    return Object.freeze({ x, y });
  }
  return Object.freeze({ attach, sync, validateIncoming, release, releaseAll, has, size, advance, contact });
}

export type ProjectileRoster = ReturnType<typeof createProjectileRoster>;
