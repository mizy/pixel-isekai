import type { ActiveSkillId, Monster } from '../../data';
import { stepSkillTimer } from './phases';

export interface PendingSkill {
  readonly id: ActiveSkillId;
  readonly t: number;
  readonly windup: number;
  readonly recover: number;
  readonly target: Monster | null;
}

export function createCasting() {
  let current: PendingSkill | null = null;
  let remaining = 0;
  let closed = false;
  const listeners = new Map<(skill: PendingSkill) => void, symbol>();
  function end() {
    const ended = current;
    current = null;
    if (ended) for (const [fn, token] of [...listeners]) {
      if (listeners.get(fn) === token) {
        try { fn(ended); } catch (error) { console.error('Cast cleanup failed', error); }
      }
    }
    return ended;
  }
  return Object.freeze({
    onEnd(fn: (skill: PendingSkill) => void) {
      const token = listeners.get(fn) ?? Symbol();
      if (!closed) listeners.set(fn, token);
      return () => { if (listeners.get(fn) === token) listeners.delete(fn); };
    },
    offEnd(fn: (skill: PendingSkill) => void) { listeners.delete(fn); },
    dispose() { if (!closed) { closed = true; end(); listeners.clear(); } },
    read: () => current,
    begin(skill: PendingSkill) {
      if (closed || current || !Number.isFinite(skill.t) || skill.t < 0) return null;
      remaining = skill.t;
      const view: PendingSkill = Object.freeze({
        ...skill,
        get t(): number { return current === view ? remaining : 0; },
      });
      current = view;
      return view;
    },
    cancel(expected = current) {
      if (!current || current !== expected) return false;
      end();
      return true;
    },
    advance(dt: number) {
      if (!current || !Number.isFinite(dt) || dt < 0) return null;
      const timer = stepSkillTimer(remaining, dt);
      remaining = timer.remaining;
      if (!timer.due) return null;
      return end();
    },
  });
}
