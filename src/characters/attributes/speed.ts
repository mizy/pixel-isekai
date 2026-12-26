export interface WalkingModifiers {
  readonly sprint: boolean;
  readonly boots: number;
  readonly stepBonus: number;
  readonly attacking: boolean;
}

export function walkingSpeed(mod: WalkingModifiers, analog: number): number {
  const speed = (mod.sprint ? 116 : 74) * (1 + mod.boots + mod.stepBonus) * analog;
  return mod.attacking ? speed * 0.55 : speed;
}
