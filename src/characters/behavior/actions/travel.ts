import { facing } from '../../appearance/facing';
import type { offset } from '../../movement/step';

export function travel(delta: ReturnType<typeof offset>, speed: number, dt: number, pace = 1) {
  return {
    vx: (delta.dx / delta.distance) * speed * pace * dt,
    vy: (delta.dy / delta.distance) * speed * pace * dt,
  } as const;
}

export function advance(target: ReturnType<typeof offset>, speed: number, dt: number, rate: number, pace = 1) {
  return { ...travel(target, speed, dt, pace), radius: 4.5, animation: dt * rate } as const;
}

export type MonsterStep = ReturnType<typeof advance>;

export function monsterStride(step: MonsterStep, distance: number, animT: number) {
  return distance > 0.01
    ? { moving: true, animT: animT + step.animation, dir: facing(step.vx, step.vy) } as const
    : { moving: false } as const;
}
