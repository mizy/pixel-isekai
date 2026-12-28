import type { Monster } from '../../data';
import { stepGust } from './phases';
import type { planGust, planJumpSlash } from './strikes';

type Jump = Omit<ReturnType<typeof planJumpSlash>, "t"> & { t: number; color: string; accent: string };
type Dash = ReturnType<typeof planGust> & { color: string };

export function createBattleActions(enrollment: (monster: Monster) => object | null = m => m) {
  let locked: object | null = null;
  let target: Monster | null = null;
  let remaining = 0, freeze = 0, hits = 0;
  let buffered = false;
  let contactAt: number | null = null;
  let shieldTime = 0, raised = false, spent = false;
  function lowerShield() { shieldTime = 0; raised = spent = false; }
  let jumpTime = 0, dashTime = 0;
  let jump: Readonly<Jump> | null = null;
  let dash: Readonly<Dash> | null = null;
  const contacts = new Set<Monster>();
  function clear() {
    lowerShield();
    locked = null;
    target = jump = dash = null;
    remaining = freeze = 0;
    buffered = false;
    contactAt = null;
    contacts.clear();
  }
  let closed = false;
  return Object.freeze({
    dispose() { if (!closed) { closed = true; clear(); hits = 0; } },
    get target() { return target && locked && enrollment(target) === locked ? target : null; },
    get remaining() { return remaining; },
    get buffered() { return buffered; },
    get freeze() { return freeze; },
    get hits() { return hits; },
    get swingContactAt() { return contactAt; },
    get jump() { return jump; },
    get shield() { return shieldTime > 0 && !spent ? 'parry' : raised && !shieldTime ? 'guard' : null; },
    raiseShield() {
      if (closed) return;
      shieldTime = 0.2;
      raised = true;
      spent = false;
      buffered = false;
    },
    lowerShield,
    advanceShield(dt:number, held:boolean) {
      raised = raised && held;
      shieldTime = shieldTime - dt < 1e-9 ? 0 : shieldTime - dt;
    },
    parry() {
      if (closed || spent || shieldTime <= 0) return false;
      spent = true;
      return true;
    },
    get dash() { return dash; },
    lock(next: Monster | null, seconds = 0) {
      if (closed) return;
      locked = next ? enrollment(next) : null;
      target = next;
      remaining = next ? seconds : 0;
    },
    buffer(value: boolean) { if (!closed) buffered = value; },
    beginSwing() { if (!closed) contactAt = null; },
    hit(elapsed?: number) {
      if (closed) return;
      hits++;
      if (contactAt === null && elapsed !== undefined && Number.isFinite(elapsed) && elapsed >= 0) contactAt = elapsed;
    },
    resetHits() { hits = 0; },
    stop(seconds: number, stagger: number) {
      if (closed) return;
      freeze = Math.max(freeze, Math.min(0.05, (seconds + stagger) * 0.48));
    },
    resume(dt: number) { freeze = Math.max(0, freeze - dt); },
    leap(plan: Jump) {
      if (closed) return;
      jumpTime = plan.t;
      const motion: Jump = Object.freeze({ ...plan, get t(): number { return jump === motion ? jumpTime : 0; } });
      jump = motion;
    },
    advanceJump(dt: number) {
      if (!jump) return false;
      jumpTime -= dt;
      return jump.t <= 0;
    },
    land() { jump = null; },
    gust(plan: Dash) {
      contacts.clear();
      if (closed) return;
      dashTime = plan.t;
      const motion: Dash = Object.freeze({ ...plan, get t(): number { return dash === motion ? dashTime : 0; } });
      dash = motion;
    },
    advanceDash(dt: number) {
      if (!dash) return null;
      const step = stepGust(dash, dt);
      dashTime = step.remaining;
      return step;
    },
    contact(expected: Readonly<Dash>, monster: Monster) {
      if (!dash || dash !== expected || contacts.has(monster)) return false;
      contacts.add(monster);
      return true;
    },
    hasContact(monster: Monster) { return contacts.has(monster); },
    endDash(expected = dash) {
      if (expected !== dash) return;
      dash = null;
      contacts.clear();
    },
    clear,
    reset() { clear(); hits = 0; },
  });
}
