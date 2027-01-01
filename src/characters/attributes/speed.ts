import {PLAYER_RUN} from '../../data';
export interface WalkingModifiers {
  readonly sprint: boolean;
  readonly boots: number;
  readonly stepBonus: number;
  readonly attacking: boolean;
}

// Both speeds use the same distance-driven run cycle.
export function walkingSpeed(mod: WalkingModifiers): number {
  const speed = PLAYER_RUN.speed * (mod.sprint ? PLAYER_RUN.boost : 1) * (1 + mod.boots + mod.stepBonus);
  return mod.attacking ? speed * 0.55 : speed;
}
