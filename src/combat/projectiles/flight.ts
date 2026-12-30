import { integratePlanar } from '../../world';

export interface FlightVelocity {
  readonly vx: number;
  readonly vy: number;
}

export interface FlightPoint {
  readonly x: number;
  readonly y: number;
}

/** Trail value written back when a trail interval elapses on a step. */
export const FLIGHT_TRAIL_RESET = 0.03;

/** Numeric state of one shot before a simulation step. */
export interface FlightState {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly life: number;
  readonly trail: number;
}

/** Pure result of one flight step; the flight owner writes these numbers back. */
export interface FlightStep {
  readonly from: FlightPoint;
  readonly to: FlightPoint;
  readonly velocity: FlightVelocity;
  readonly life: number;
  readonly trail: number;
  readonly trailTick: boolean;
}

/**
 * Homing steering for a guided projectile: keep the current speed and turn the
 * velocity toward the target by `min(1, dt * 7)` of the remaining angle.
 * Pure calculation; the flight owner applies the returned velocity.
 */
export function steerFlight(
  velocity: FlightVelocity,
  from: FlightPoint,
  toward: FlightPoint,
  dt: number,
): FlightVelocity {
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const sp = Math.hypot(velocity.vx, velocity.vy) || 1;
  const blend = Math.min(1, dt * 7);
  let vx = velocity.vx + ((dx / d) * sp - velocity.vx) * blend;
  let vy = velocity.vy + ((dy / d) * sp - velocity.vy) * blend;
  const nsp = Math.hypot(vx, vy) || 1;
  vx = (vx / nsp) * sp;
  vy = (vy / nsp) * sp;
  return Object.freeze({ vx, vy });
}

/**
 * Single pure flight step. Keeps the original per-frame order: life
 * decrement, optional homing steering toward `steerToward`, position
 * integration from the current position, then the trail countdown with its
 * reset when the interval elapses. No state is mutated here.
 */
export function stepFlight(state: FlightState, dt: number, steerToward: FlightPoint | null): FlightStep {
  const life = state.life - dt;
  let vx = state.vx;
  let vy = state.vy;
  if (steerToward) {
    const steered = steerFlight({ vx, vy }, { x: state.x, y: state.y }, steerToward, dt);
    vx = steered.vx;
    vy = steered.vy;
  }
  const {x,y}=integratePlanar(state,{vx,vy},dt);
  let trail = state.trail - dt;
  const trailTick = trail <= 0;
  if (trailTick) trail = FLIGHT_TRAIL_RESET;
  return Object.freeze({
    from: Object.freeze({ x: state.x, y: state.y }),
    to: Object.freeze({ x, y }),
    velocity: Object.freeze({ vx, vy }),
    life,
    trail,
    trailTick,
  });
}
