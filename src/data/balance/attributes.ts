import type { PracticeGrowth } from './practice';
import { kitBonus, type Kit } from '../equipment/kit';

import { templateSkills } from '../skills/templates';
export const FROST_RADIUS = templateSkills.find(s=>s.id==='frost')!.action.radius;
export const frostDuration = (rank: number) => (12 + 2 * rank) / 10;
type Strike = 'frost' | 'jump_slash' | 'starlight' | 'gust' | 'crescent' | 'parry';
const growth = (level: number) => Math.floor((level - 1) / 2);

// These queries take already validated ranks and equipped items. They never roll or spend.
export function attackPower(level: number, slash: number, power: number, weapon: number, kit?: Kit, practice?: PracticeGrowth) {
  return 4 + (practice?.weapon ?? 0) + kitBonus(kit).attack + power + weapon + growth(level) + slash * 2;
}
export function spellPower(level: number, fire: number, kit?: Kit, practice?: PracticeGrowth) {
  return 7 + (practice?.spell ?? 0) + kitBonus(kit).spell + growth(level) + fire * 2;
}
export function strikePower(id: Strike, rank: number, level: number, weapon = 0, practice?: PracticeGrowth) {
  const bonus = growth(level) + ((id==='starlight'||id==='frost'?practice?.spell:practice?.weapon) ?? 0);
  switch (id) {
    case 'jump_slash': return Math.max(1, Math.round(10 + weapon + bonus + rank * 3));
    case 'frost': return 4 + rank * 2 + bonus;
    case 'starlight': return 6 + rank * 3 + bonus;
    case 'gust': return 5 + rank * 2 + bonus;
    case 'crescent': return Math.max(1, Math.round(11 + weapon + bonus + rank * 4));
    case 'parry': return 12 + rank * 4 + (practice?.guard ?? 0);
  }
}
export const starlightCharges = (rank: number) => rank >= 2 ? 2 : 1;
export const crescentRadius = (rank: number) => 56 + rank * 6;
export const footworkSpeed = (rank: number) => rank * 0.06;
export const defense = (guard: number, armor: number) => guard + armor;
export function incomingDamage(damage: number, guard: number, armor: number) {
  return damage > 0 ? Math.max(1, damage - defense(guard, armor)) : damage;
}
