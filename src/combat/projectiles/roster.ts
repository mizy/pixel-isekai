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
  function validateIncoming(group: readonly Projectile[]) {
    pool.validateIncoming(group);
    for (const value of group) {
      if (has(value)) continue;
      const prototype = Object.getPrototypeOf(value);
      if (prototype !== Object.prototype && prototype !== null)
        throw new TypeError('Inherited projectile configuration');
      for (const key of ['owner', 'element', 'kind', 'dmg', 'crit', 'target'] as const) {
        if (key in value && !Object.hasOwn(value, key)) throw new TypeError('Inherited projectile field');
      }
      if ((value.dmg !== undefined && !Number.isFinite(value.dmg)) ||
          (value.crit !== undefined && typeof value.crit !== 'boolean') ||
          (value.owner !== undefined && value.owner !== 'player' && value.owner !== 'enemy') ||
          (value.element !== undefined && value.element !== 'fire' && value.element !== 'ice') ||
          (value.kind !== undefined && value.kind !== 'fireball' && value.kind !== 'orb'))
        throw new TypeError('Invalid projectile configuration');
    }
  }
  function attach(value: Projectile): Readonly<Projectile> {
    if (!has(value)) validateIncoming([value]);
    return pool.attach(value);
  }
  function sync(first: readonly Projectile[], second?: readonly Projectile[]) {
    validateIncoming(first);
    if (second) validateIncoming(second);
    pool.sync(first, second);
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
