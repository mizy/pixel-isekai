import { swordDamage } from '../attacks/sword';

type Combo = Readonly<{ dmg: number; reach: number; kb: number; heavy: boolean }>;
type Weapon = Readonly<{ crit: number; reach: number; knockback: number; comboScale: readonly number[] }>;

export function swingStage(stage: number) {
  return Math.max(0, Math.min(2, stage));
}

export function swingImpact(
  stage: number, base: Combo, weapon: Weapon, power: number, roll: number,
) {
  const finisher = stage === 2;
  const crit = roll < weapon.crit + (finisher ? 0.08 : 0);
  return {
    damage: swordDamage(power * base.dmg, weapon.comboScale[stage]!, crit),
    range: (finisher ? 44 : 36) * base.reach * weapon.reach,
    options: { crit, kb: base.kb * weapon.knockback, stun: finisher ? 0.45 : 0, heavy: base.heavy },
  } as const;
}
