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
  return Object.freeze({
    dispose() { if (!closed) { closed = true; current = null; } },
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
      current = null;
      return true;
    },
    advance(dt: number) {
      if (!current || !Number.isFinite(dt) || dt < 0) return null;
      const timer = stepSkillTimer(remaining, dt);
      remaining = timer.remaining;
      if (!timer.due) return null;
      const ready = current;
      current = null;
      return ready;
    },
  });
}
