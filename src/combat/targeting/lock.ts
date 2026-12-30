import type { SwordCandidate } from '../attacks/sword';
import type { SkillPoint } from '../skills/strikes';

export const LOCK_RANGE=158;

type LockCandidate = SwordCandidate & { readonly elite?: boolean };
type LockRules = Readonly<{ range: number; cancel: number; hold: number; switchWeight: number }>;

export function targetCenterY(y: number, boss: boolean) {
  return y - (boss ? 20 : 8);
}

export function liveTarget<T extends { readonly dead?: boolean }>(target: T | null | undefined, active: readonly T[]) {
  return target && active?.includes(target) && !target.dead ? target : null;
}

export function distinctTargets<T extends { readonly dead?: boolean }>(targets: readonly T[]) {
  return [...new Set(targets)].filter(target => !target.dead);
}

function offset(origin: SkillPoint, target: SwordCandidate) {
  const x = target.x - origin.x;
  const y = target.centerY - (origin.y - 10);
  return { x, y, distance: Math.hypot(x, y) };
}

export function stepLock<T extends { readonly dead?: boolean }>(
  origin: SkillPoint, facing: readonly [number, number], candidates: readonly T[],
  view: (target: T) => LockCandidate, current: T | null, remaining: number, dt: number, rules: LockRules,
) {
  if (current !== null) {
    const target = !current.dead && candidates.includes(current) ? view(current) : null;
    if (!target || offset(origin, target).distance > rules.cancel) {
      current = null;
      remaining = 0;
    }
  }
  remaining = Math.max(0, remaining - dt);
  if (current !== null && remaining > 0) return { target: current, remaining, acquired: false };

  let best: T | null = null;
  let bestScore = Infinity;
  for (const item of candidates) {
    if (item.dead) continue;
    const target = view(item);
    const { x, y, distance } = offset(origin, target);
    if (distance > rules.range) continue;
    const dot = distance > 0 ? (x * facing[0] + y * facing[1]) / distance : 1;
    let score = distance;
    if (item === current) score -= rules.switchWeight;
    if (dot > 0.35) score -= 10;
    if (target.elite) score -= 6;
    if (score < bestScore) {
      bestScore = score;
      best = item;
    }
  }
  const acquired = best !== null && best !== current;
  return { target: best, remaining: acquired ? rules.hold : remaining, acquired };
}

export function lockDirection(origin: SkillPoint, target: SwordCandidate | null, cancel: number) {
  if (!target || target.dead) return null;
  const delta = offset(origin, target);
  return delta.distance < cancel + 40 ? delta : null;
}

export function lockAim(
  delta: ReturnType<typeof lockDirection>, [x, y]: readonly [number, number],
) {
  if (delta && delta.distance > 0.01)
    return { x: delta.x / delta.distance, y: delta.y / delta.distance, hasTarget: true };
  return { x, y, hasTarget: false };
}

export function rewriteImpact(origin: SkillPoint, target: SkillPoint, boss: boolean, rank: number, stun: number) {
  const distance = Math.hypot(target.x - origin.x, target.y - origin.y);
  if (!(distance < (boss ? 120 : 68 + rank * 6))) return null;
  return { interrupt: boss, stun: boss ? 0.9 + rank * 0.2 : stun };
}

export function rewriteClears(origin: SkillPoint, shot: SkillPoint, enemy: boolean) {
  return enemy && Math.hypot(shot.x - origin.x, shot.y - (origin.y - 10)) < 90;
}
