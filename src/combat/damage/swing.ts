import type { BrushStroke } from '../../data';
import { swordDamage } from '../attacks/sword';

type Combo = Readonly<{ dmg: number; reach: number; kb: number; heavy: boolean }>;
type Weapon = Readonly<{ stroke?: BrushStroke; crit: number; reach: number; knockback: number; comboScale: readonly number[] }>;

export function swingStage(stage: number) {
  return Math.max(0, Math.min(2, stage));
}

export function swingImpact(
  stage: number, base: Combo, weapon: Weapon, power: number, roll: number, barrierT = 0,
) {
  const finisher = stage === 2;
  // Sample the live shield at impact. No charge survives expiry or an absorbed hit.
  const effect = barrierT > 0 ? weapon.stroke : undefined;
  const stroke = (effect?.kind === 'circle' && finisher) || (effect?.kind === 'line' && !finisher)
    ? effect : undefined;
  const crit = roll < weapon.crit + (finisher ? 0.08 : 0);
  return {
    damage: swordDamage(power * base.dmg, weapon.comboScale[stage]!, crit),
    stroke,
    range: (finisher ? 44 : 36) * base.reach * weapon.reach + (stroke?.kind === 'line' ? stroke.extension : 0),
    options: { crit, kb: base.kb * weapon.knockback, stun: finisher ? 0.45 : 0, heavy: base.heavy },
  } as const;
}
