import type { Monster } from '../../data';
import type { DamageSource } from '../../combat';
import type { PracticeAction } from '../../progression';
import type { PlayState } from './state';

type Participant = Pick<PlayState, 'actions' | 'progression'> & {
  readonly pages?: Pick<PlayState['pages'], 'relics'>;
};

// Base power and the attacker's equipment follow the action. Armour, HP and
// status belong to the target and are evaluated on actual contact.
export function outgoingDamage(
  owner: Pick<Participant, 'pages'>,
  source: DamageSource,
  raw: number,
  action?: PracticeAction,
) {
  return source === 'sword' ? raw + (owner.pages?.relics.setBonus(action) ?? 0) : raw;
}

// Only call after the health owner has accepted the hit. Each owner controls
// its own granularity (action, distinct opponent, or passive cooldown).
export function recordContact(
  owner: Participant,
  source: DamageSource,
  action: PracticeAction | undefined,
  target: Readonly<Monster>,
  applied: number,
  lethal: boolean,
) {
  if (!Number.isFinite(applied) || applied <= 0) return;
  if (action) owner.progression?.training.credit(action);
  if (source !== 'sword') return;
  if (!lethal) owner.pages?.relics.queue(target, applied, false, action);
  if (action) return owner.actions?.weaponContact?.(action, target, lethal);
}
