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
  let revision = 0;
  let closed = false;
  const listeners = new Map<(skill: PendingSkill) => void, symbol>();
  function end() {
    const ticket = revision;
    const ended = current;
    current = null;
    if (ended) for (const [fn, token] of [...listeners]) {
      if (listeners.get(fn) === token) {
        try { fn(ended); } catch (error) { console.error('Cast cleanup failed', error); }
      }
    }
    return !closed && revision === ticket ? ended : null;
  }
  return Object.freeze({
    onEnd(fn: (skill: PendingSkill) => void) {
      const token = listeners.get(fn) ?? Symbol();
      if (!closed) listeners.set(fn, token);
      return () => { if (listeners.get(fn) === token) listeners.delete(fn); };
    },
    offEnd(fn: (skill: PendingSkill) => void) { listeners.delete(fn); },
    dispose() { closed = true; current = null; listeners.clear(); },
    read: () => current,
    begin(skill: PendingSkill) {
      if (closed || current) return null;
      const before = revision;
      const duration = skill.t;
      const view: PendingSkill = Object.freeze({
        id: skill.id, windup: skill.windup, recover: skill.recover, target: skill.target,
        get t(): number { return current === view ? remaining : 0; },
      });
      if (closed || revision !== before || !Number.isFinite(duration) || duration < 0) return null;
      revision++;
      remaining = duration;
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
