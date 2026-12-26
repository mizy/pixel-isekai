import type { SwordCandidate } from '../attacks/sword';

export type SkillPoint = Readonly<{ x: number; y: number }>;
export type SkillPower = Readonly<{ rank: number; level: number; atkBonus: number }>;

function levelBonus(level: number): number {
  return Math.floor((level - 1) / 2);
}

export function planJumpSlash(
  origin: SkillPoint,
  aim: SkillPoint,
  target: SwordCandidate | null,
  { rank, level, atkBonus }: SkillPower,
) {
  const maxDist = 58 + rank * 10;
  let land = maxDist;
  if (target && !target.dead) {
    const distance = Math.hypot(target.x - origin.x, target.centerY - (origin.y - 10));
    land = Math.max(0, Math.min(maxDist, distance - 20));
  }
  return Object.freeze({
    t: 0.2,
    total: 0.2,
    sx: origin.x,
    sy: origin.y,
    tx: origin.x + aim.x * land,
    ty: origin.y + aim.y * land,
    dmg: Math.max(1, Math.round(10 + atkBonus + levelBonus(level) + rank * 3)),
    radius: 36 + rank * 4,
  });
}

export function jumpApproach(origin: SkillPoint, destination: SkillPoint) {
  const dx = destination.x - origin.x;
  const dy = destination.y - origin.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
  return Object.freeze({ steps, stepX: dx / steps, stepY: dy / steps, angle: Math.atan2(dy, dx) });
}

export function jumpImpact(rank: number) {
  return Object.freeze({ kb: 12 + rank * 2, stun: 0.45, heavy: true });
}

export const JUMP_RECOVERY = 0.16;

export function planStarlight(rank: number, level: number) {
  return Object.freeze({
    duration: 5 + rank * 0.8,
    charges: 1 + (rank >= 2 ? 1 : 0),
    dmg: 6 + rank * 3 + levelBonus(level),
    radius: 52 + rank * 5,
    impact: Object.freeze({ kb: 14, stun: 0.35 }),
  });
}

export function planGust(aim: SkillPoint, rank: number, level: number) {
  const speed = 520 + rank * 30;
  return Object.freeze({
    t: 0.15 + rank * 0.01,
    vx: aim.x * speed,
    vy: aim.y * speed,
    dmg: 5 + rank * 2 + levelBonus(level),
  });
}

export function planCrescent({ rank, level, atkBonus }: SkillPower, knockback: number) {
  return Object.freeze({
    radius: 56 + rank * 6,
    dmg: Math.max(1, Math.round(11 + atkBonus + levelBonus(level) + rank * 4)),
    impact: Object.freeze({ kb: 16 * knockback, stun: 0.5, heavy: true }),
  });
}

export type SkillArea = Readonly<
  | { kind: 'jump_slash' | 'starlight'; radius: number }
  | { kind: 'crescent'; radius: number; aim: SkillPoint }
  | { kind: 'gust' }
>;

/** Center is sampled after collision. Targets are checked individually before damage. */
export function inSkillArea(area: SkillArea, center: SkillPoint, target: SwordCandidate): boolean {
  if (target.dead) return false;
  const dx = target.x - center.x;
  const dy = target.centerY - center.y;
  const d = Math.hypot(dx, dy);
  if (area.kind === 'gust') return d < (target.boss ? 34 : 24);
  if (area.kind === 'starlight') return d < area.radius + (target.boss ? 16 : 0);
  const within = d < area.radius + (target.boss ? 18 : 6);
  if (area.kind !== 'crescent') return within;
  const dot = d > 0 ? (dx * area.aim.x + dy * area.aim.y) / d : 1;
  return within && (dot > -0.35 || d < 22);
}
