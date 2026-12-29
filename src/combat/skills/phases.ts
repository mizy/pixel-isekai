export function interruptSwing(skill: 'jump_slash' | 'gust', invulnT: number, airborne = false) {
  // 独立跳跃不增加无敌；只有空中按普攻触发的跳攻沿用原有短暂保护。
  const protection = airborne ? 0 : skill === 'jump_slash' ? 0.45 : 0.36;
  return Object.freeze({
    invulnT: Math.max(invulnT, protection),
    attackT: 0,
    attackElapsed: 0,
    attackHitDone: true,
  });
}

/** 独立起跳：无位移、无伤害、无额外无敌；落地由 actions.advanceJump 统一判定。 */
export function independentJump(invulnT: number, total: number) {
  return Object.freeze({
    t: total,
    total,
    attack: false,
    tx: 0,
    ty: 0,
    dmg: 0,
    radius: 0,
    color: '#ffd27a',
    accent: '#7fe7ff',
    invulnT,
  });
}

/** 跳攻落点逐段验证碰撞：墙与水直接挡住位移，不会穿墙落地。 */
export function landJumpTarget(
  origin: Readonly<{ x: number; y: number }>,
  destination: Readonly<{ x: number; y: number }>,
  solidAt: (x: number, y: number) => boolean,
) {
  const dx = destination.x - origin.x;
  const dy = destination.y - origin.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
  const stepX = dx / steps;
  const stepY = dy / steps;
  const point = { x: origin.x, y: origin.y };
  for (let i = 0; i < steps; i++) {
    const nextX = point.x + stepX;
    const nextY = point.y + stepY;
    if (solidAt(nextX, nextY)) break;
    point.x = nextX;
    point.y = nextY;
  }
  return Object.freeze({ x: point.x, y: point.y, angle: Math.atan2(dy, dx) });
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
