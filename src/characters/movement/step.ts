import { ACTION_SAMPLING } from '../../data';
import { facing } from '../appearance/facing';
import { walkingSpeed, type WalkingModifiers } from '../attributes/speed';

export type Position = Readonly<{ x: number; y: number }>;
export type Blocked = (x: number, y: number, radius: number) => boolean;

export function offset(from: Position, to: Position) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return { dx, dy, distance: Math.hypot(dx, dy) };
}

export function playerStep(mx: number, my: number, mod: WalkingModifiers, dt: number) {
  const length = Math.hypot(mx, my);
  if (!length) return null;
  const speed = walkingSpeed(mod);
  const x = mx / length;
  const y = my / length;
  return { vx: x * speed * dt, vy: y * speed * dt, radius: 5, dir: facing(x, y) } as const;
}

export function playerStride(distance: number, animT: number, sprint: boolean) {
  const cycle = sprint ? ACTION_SAMPLING.runCycle : ACTION_SAMPLING.walkCycle;
  return { moving: distance > 0.001, animT: animT + distance / cycle } as const;
}

export function clearPath(from: Position, to: Position, blocked: Blocked, radius: number) {
  const { dx, dy, distance } = offset(from, to);
  const steps = Math.max(1, Math.ceil(distance / 2));
  for (let i = 1; i <= steps; i++) {
    if (blocked(from.x + (dx * i) / steps, from.y + (dy * i) / steps, radius)) return false;
  }
  return true;
}
