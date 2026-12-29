import type { monsterImpact } from '../../combat';

export type DamageEvent = Readonly<
  {
    readonly surface: ReturnType<typeof import('../../data').contactSurface>;
    readonly x: number;
    readonly y: number;
    readonly dmg: number;
    readonly source: 'sword' | 'fire' | 'ice' | 'skill';
  } & Omit<ReturnType<typeof monsterImpact>, 'displacement' | 'defeat' | 'stunT' | 'hurtT' | 'flashT'>
>;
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

// Serializable projection shared by live subscribers and a replay recorder.
export function contactFeedback(
  e: Pick<
    DamageEvent,
    'source' | 'surface' | 'crit' | 'sound' | 'x' | 'y' | 'arcOffset' | 'radius' | 'arcColor' | 'color'
  >,
) {
  const audio =
    e.source === 'sword'
      ? ({ kind: 'contact', ...e.surface, heavy: e.sound === 'heavy', critical: e.crit } as const)
      : e.sound;
  const arc = {
    x: e.x,
    y: e.y - e.arcOffset,
    angle: 0,
    radius: e.radius,
    sweep: 0,
    color: e.arcColor,
    accent: e.color,
    maxT: 0.22,
    kind: 'hit',
    reverse: false,
  } as const;
  return { audio, arc };
}

export function hurtFeedback(heavy: boolean) {
  return { kind: 'contact', material: 'body', massive: false, heavy, critical: false } as const;
}

// Only project a settled receipt. Windup, armor blocks and misses have no victim impulse.
export function hammerContact(
  from: Readonly<{ x: number; y: number; bossMove?: string | null; bossChargeT?: number }>,
  target: Readonly<{ x: number; y: number; kind?: string }>,
) {
  const slam = from.bossMove === 'slam';
  const charge = (from.bossChargeT ?? 0) > 0;
  const angle = Math.atan2(target.y - from.y, target.x - from.x);
  const shake = { angle, magnitude: slam ? 3 : charge ? 2.6 : 1.95, seconds: slam ? 0.16 : 0.11 };
  const arc = {
    x: target.x,
    y: target.y - (target.kind === 'goblin_king' ? 30 : 12),
    angle,
    radius: slam ? 19 : 14,
    sweep: 0,
    color: '#ff9a38',
    accent: '#fff3a1',
    maxT: 0.2,
    kind: 'hit',
    reverse: false,
  } as const;
  return { shake, arc };
}
