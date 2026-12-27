export function interruptSwing(skill: 'jump_slash' | 'gust', invulnT: number) {
  return Object.freeze({
    invulnT: Math.max(invulnT, skill === 'jump_slash' ? 0.45 : 0.36),
    attackT: 0,
    attackElapsed: 0,
    attackHitDone: true,
  });
}

export function stepSkillTimer(time: number, dt: number) {
  const remaining = time - dt;
  return Object.freeze({ remaining, due: remaining <= 0 });
}

export type GustMotion = Readonly<{ t: number; vx: number; vy: number }>;

export function stepGust(motion: GustMotion, dt: number) {
  // The last tick still moves and checks hits for the full frame.
  return Object.freeze({
    ...stepSkillTimer(motion.t, dt),
    dx: motion.vx * dt,
    dy: motion.vy * dt,
    kb: 5,
  });
}

export function swingLunge(lunge: number, speed: number, dt: number): number {
  return lunge * 8 * speed * dt;
}

export type SwingTiming = Readonly<{ elapsed: number; hitAt: number; hitDone: boolean }>;

export function swordHitDue(swing: SwingTiming): boolean {
  return !swing.hitDone && swing.elapsed >= swing.hitAt;
}

export type SwingWindow = Readonly<
  | { active: true; swing: SwingTiming; stage: number; contactAt: number | null; grace: number }
  | { active: false; cooldown: number; recovery: number; skillBusy: boolean }
>;

export function canChainSwing(window: SwingWindow): boolean {
  if (!window.active) return window.cooldown <= 0 && window.recovery <= 0 && !window.skillBusy;
  const { swing, stage, contactAt, grace } = window;
  // Only confirmed light hits may shorten recovery. Whiffs and the finisher keep their full duration.
  return (stage === 0 || stage === 1) && contactAt !== null && Number.isFinite(contactAt) &&
    swing.hitDone && swing.elapsed >= Math.max(swing.hitAt, contactAt) + grace;
}
