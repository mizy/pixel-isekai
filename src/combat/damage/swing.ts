import { huntQuality, type HuntRoll, forgeQuality, type ForgeTraits, type BrushStroke } from '../../data';
import { swordDamage } from '../attacks/sword';

type Combo = Readonly<{ dmg: number; reach: number; kb: number; heavy: boolean }>;
type Weapon = Readonly<{ id?:string; hunt?:HuntRoll; traits?:ForgeTraits; stroke?: BrushStroke; crit: number; reach: number; knockback: number; comboScale: readonly number[] }>;

export function swingStage(stage: number) {
  return Math.max(0, Math.min(2, stage));
}

// Each effect reads the same contact, before any damage or feedback is applied.
const strokeStages: Readonly<Record<BrushStroke['kind'], readonly number[]>> = Object.freeze({
  line: [0,1], circle: [2], lift: [1], sweep: [2], feather: [0,1,2],
});

export function weaponEffects(stage: number, weapon: Weapon, barrierT: number) {
  const stroke = barrierT > 0 && weapon.stroke && strokeStages[weapon.stroke.kind].includes(stage)
    ? weapon.stroke : undefined;
  const legendary = !!weapon.hunt && huntQuality(weapon.hunt)==='传奇';
  const forged = !!weapon.traits && forgeQuality(weapon.traits)==='传奇';
  const finisher = stage === 2;
  const extra = legendary && weapon.id==='boxing_gloves' && stage===1 ? 4
    : forged && weapon.id==='gale_dualblade' && stage===1 ? 3
    : forged && weapon.id==='iron_sword' && finisher ? 4 : 0;
  return {
    stroke, extra,
    spin: legendary && finisher && weapon.id==='oak_staff',
    split: legendary && finisher && weapon.id==='hunting_bow',
    finishBonus: finisher ? weapon.hunt?.finisher??0 : 0,
  } as const;
}

export function swingImpact(
  stage: number, base: Combo, weapon: Weapon, power: number, roll: number, barrierT = 0,
) {
  const finisher = stage === 2;
  const {stroke, extra, spin, split, finishBonus} = weaponEffects(stage, weapon, barrierT);
  const crit = roll < weapon.crit + (finisher ? 0.08 : 0);
  // Catalog multipliers have at most two decimals. Multiply their integer units
  // before dividing once so e.g. 56 × 1.15 × 1.25 lands exactly on 80.5.
  const scale = weapon.comboScale[stage]!;
  const a = Math.round(base.dmg * 100), b = Math.round(scale * 100);
  const exact = a / 100 === base.dmg && b / 100 === scale;
  const raw = exact
    ? power * a * b / 10000 : power * base.dmg * scale;
  const adjusted = !finishBonus ? raw : exact
    ? power*a*b*(100+finishBonus)/1000000 : raw*(100+finishBonus)/100;
  return {
    damage: swordDamage(adjusted, 1, crit) + extra,
    ...(spin ? {spin:true} : {}),
    ...(split ? {split:true} : {}),
    stroke,
    range: (finisher ? 44 : 36) * base.reach * weapon.reach + (stroke?.kind === 'line' || stroke?.kind==='sweep' ? stroke.extension : 0),
    options: { crit, kb: base.kb * weapon.knockback, stun: finisher ? 0.45 : 0, heavy: base.heavy },
  } as const;
}
