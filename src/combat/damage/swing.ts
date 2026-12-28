import { forgeQuality, type ForgeTraits, type BrushStroke } from '../../data';
import { swordDamage } from '../attacks/sword';

type Combo = Readonly<{ dmg: number; reach: number; kb: number; heavy: boolean }>;
type Weapon = Readonly<{ id?:string; traits?:ForgeTraits; stroke?: BrushStroke; crit: number; reach: number; knockback: number; comboScale: readonly number[] }>;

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
  // Catalog multipliers have at most two decimals. Multiply their integer units
  // before dividing once so e.g. 56 × 1.15 × 1.25 lands exactly on 80.5.
  const scale = weapon.comboScale[stage]!;
  const a = Math.round(base.dmg * 100), b = Math.round(scale * 100);
  const raw = a / 100 === base.dmg && b / 100 === scale
    ? power * a * b / 10000 : power * base.dmg * scale;
  // Fixed follow-up on contact, not a second hit or a second crit/relic roll.
  const extra = weapon.traits && forgeQuality(weapon.traits)==='传奇'
    ? weapon.id==='gale_dualblade' && stage===1 ? 3 : weapon.id==='iron_sword' && finisher ? 4 : 0
    : 0;
  return {
    damage: swordDamage(raw, 1, crit) + extra,
    stroke,
    range: (finisher ? 44 : 36) * base.reach * weapon.reach + (stroke?.kind === 'line' ? stroke.extension : 0),
    options: { crit, kb: base.kb * weapon.knockback, stun: finisher ? 0.45 : 0, heavy: base.heavy },
  } as const;
}
