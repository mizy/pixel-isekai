import { isPattern, ACTIVE_SKILL_IDS, ACTIVE_SKILL_BY_ID, type ActiveSkillId } from '../../data';
import { createRowPool, type CpuArena } from '../../memory';

export const REWRITE_CD = 6;

export function skillCooldownDuration(id: ActiveSkillId, rank: number) {
  const base = ACTIVE_SKILL_BY_ID[id].cooldown;
  if(isPattern(id))return base-rank*.2;
  switch (id) {
    case 'stone': return Math.max(1.4, (base * 10 - rank * 2) / 10);
    case 'dodge': return Math.max(1.2, (18 - 2 * rank) / 10);
    case 'rewrite': return Math.max(3, REWRITE_CD - rank * 0.6);
    case 'jump_slash': return Math.max(2.4, base - rank * 0.5);
    case 'starlight': return Math.max(7, base - rank);
    case 'gust': return Math.max(1.8, base - rank * 0.4);
    case 'crescent': return Math.max(3.2, base - rank * 0.5);
    default: return base;
  }
}

type Timer = ActiveSkillId | 'attack';
const timers: readonly Timer[] = Object.freeze(['attack' as const, ...ACTIVE_SKILL_IDS]);

export function createPlayerCooldowns(arena: CpuArena) {
  const pool = createRowPool<Timer, Record<Timer, number>>(arena, 1, timers);
  let disposed = false;
  function reset() {
    if (disposed) throw new Error('Expired cooldowns');
    pool.releaseAll();
    const row = pool.attach(Object.fromEntries(timers.map((id) => [id, 0])) as Record<Timer, number>);
    const active = () => pool.has(row);
    function remaining(id: Timer) {
      if (!active() || !timers.includes(id)) throw new Error('Invalid cooldown');
      return row[id];
    }
    function start(id: Timer, seconds: number) {
      if (!active() || !timers.includes(id) || !Number.isFinite(seconds) || seconds < 0) return false;
      row[id] = seconds;
      return true;
    }
    function advance(dt: number) {
      if (!active() || !Number.isFinite(dt) || dt < 0) return false;
      for (const id of timers) row[id] = Math.max(0, row[id] - dt);
      return true;
    }
    return Object.freeze({ active, remaining, start, advance });
  }
  function dispose() {
    disposed = true;
    pool.releaseAll();
  }
  return Object.freeze({ reset, dispose });
}
