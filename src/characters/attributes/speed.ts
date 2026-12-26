export interface WalkingModifiers {
  readonly sprint: boolean;
  readonly boots: number;
  readonly stepBonus: number;
  readonly attacking: boolean;
}

// About 30 world pixels per 1.75 m character, at 1.4 m/s walking and 2.8 m/s running.
export function walkingSpeed(mod: WalkingModifiers): number {
  const speed = (mod.sprint ? 48 : 24) * (1 + mod.boots + mod.stepBonus);
  return mod.attacking ? speed * 0.55 : speed;
}
