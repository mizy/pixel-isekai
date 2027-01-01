// Pure sword-strike rules. The caller supplies combo parameters from its own
// rule table and injects the random sample, so combat never reads a session.

export function chargedReach(kind:'wave'|'pierce',power:number,range:number){
  return kind==='wave'?{range:range*1.55,dot:.58,thrustWidth:undefined}
    :{range:138*(1.3+.43*power),dot:0,thrustWidth:9+10*power};
}

export interface SwordAim {
  /** Attacker position in world pixels (feet). */
  readonly x: number;
  readonly y: number;
  readonly aimX: number;
  readonly aimY: number;
  /** Horizontal reach already scaled by stage and weapon. */
  readonly range: number;
  /** Minimum facing dot product for targets outside the close radius. */
  readonly dot: number;
  /** Narrow forward stab half-width; if absent, retain the old arc. */
  readonly thrustWidth?: number;
  readonly fullCircle?: boolean;
}

export interface SwordCandidate {
  readonly x: number;
  readonly centerY: number;
  readonly boss?: boolean;
  readonly dead?: boolean;
}

/** Stage damage before and after the critical multiplier, matching the combo rules. */
export function swordDamage(baseDamage: number, comboScale: number, crit: boolean): number {
  let damage = Math.max(1, Math.round(baseDamage * comboScale));
  if (crit) damage = Math.round(damage * 1.5);
  return damage;
}

/** A boss reads as a wider target: longer reach and a larger close radius. */
export function inSwordArc(strike: SwordAim, target: SwordCandidate): boolean {
  if (target.dead) return false;
  const boss = target.boss === true;
  const dx = target.x - strike.x;
  const dy = target.centerY - (strike.y - 10);
  const dist = Math.hypot(dx, dy);
  const dot = dist > 0 ? (dx * strike.aimX + dy * strike.aimY) / dist : 1;
  const reach = strike.range + (boss ? 14 : 0);
  if (strike.thrustWidth !== undefined) {
    const along = dx * strike.aimX + dy * strike.aimY;
    const lateral = Math.abs(dx * strike.aimY - dy * strike.aimX);
    return along > 0 && along < reach && lateral < strike.thrustWidth + (boss ? 8 : 0);
  }
  return dist < reach && (strike.fullCircle || dot > strike.dot || dist < (boss ? 26 : 18));
}

/** Stable-order selection of every live target inside the swing arc. */
export function selectSwordTargets<T>(
  strike: SwordAim,
  candidates: readonly T[],
  view: (candidate: T) => SwordCandidate,
): T[] {
  const hit: T[] = [];
  for (const candidate of candidates) if (inSwordArc(strike, view(candidate))) hit.push(candidate);
  return hit;
}
