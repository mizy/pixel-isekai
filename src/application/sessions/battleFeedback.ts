import type { monsterImpact } from '../../combat';

export type DamageEvent = Readonly<{
  readonly x: number; readonly y: number; readonly dmg: number; readonly source: 'sword' | 'fire' | 'ice' | 'skill';
} & Omit<ReturnType<typeof monsterImpact>, 'displacement' | 'defeat' | 'stunT' | 'hurtT' | 'flashT'>>;
export type DamageListener = (event: DamageEvent) => void;

// Presentation ports are best effort. Keep each call independent so one broken
// effect cannot suppress another effect, a committed hit, or the next target.
export function present(effect: () => void): void {
  try {
    effect();
  } catch (error) {
    console.error('Battle feedback failed', error);
  }
}
