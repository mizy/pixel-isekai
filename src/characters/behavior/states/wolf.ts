import { ELITE_STRIKE, WOLF_POUNCE as P, type Monster } from '../../../data';
import { facing } from '../../appearance/facing';
import { offset, type Blocked, type Position } from '../../movement/step';
import { remaining } from '../../status/timers';
import type { PlayerSight } from '../perception/range';

type Wolf = Readonly<Pick<Monster, 'x' | 'y' | 'castT' | 'attackT' | 'targetX' | 'targetY' | 'aggroR' | 'elite' | 'eliteWindup' | 'wolfKing' | 'secondPounce'>>;

function clear(from: Position, to: Position, blocked: Blocked, radius: number) {
  const { dx, dy, distance } = offset(from, to);
  const steps = Math.max(1, Math.ceil(distance / 2));
  for (let i = 1; i <= steps; i++) {
    if (blocked(from.x + (dx * i) / steps, from.y + (dy * i) / steps, radius)) return false;
  }
  return true;
}

// targetX/Y belong to the pounce until recovery ends. A miss never retargets.
export function wolfTurn(
  m: Wolf,
  player: PlayerSight | null,
  dt: number,
  timers: { attackCd: number; idleT: number },
  blocked: Blocked,
) {
  const cooldownAfter = m.wolfKing ? P.kingCooldown : P.cooldown;
  const rest = (cooldown: number) => ({
    state: { ...(m.wolfKing ? { secondPounce: false } : {}), attackCd: cooldown, idleT: 0, castT: 0, attackT: 0, targetX: m.x, targetY: m.y },
    step: null,
    hit: false,
  });
  function followUp(eliteWindup: number, hit = false) {
    const turn = rest(eliteWindup ? 0 : P.cooldown);
    return { ...turn, state: { ...turn.state, eliteWindup }, hit };
  }
  if (m.elite && m.eliteWindup && m.eliteWindup > 0) {
    const left = remaining(m.eliteWindup, dt);
    return followUp(left, !left && !!player && offset(m, player).distance <= ELITE_STRIKE.radius
      && clear(m, player, blocked, 0));
  }
  const target = { x: m.targetX, y: m.targetY };
  if (m.castT > 0) {
    const castT = remaining(m.castT, dt);
    return { state: { ...timers, castT, attackT: castT > 0 ? 0 : P.animation }, step: null, hit: false };
  }
  if (m.attackT > 0) {
    const attackT = remaining(m.attackT, dt);
    if (m.attackT <= P.landing) {
      // A follow-up samples a fresh target only once, after the first landing frame.
      if (!attackT && m.wolfKing) {
        if (!m.secondPounce && player && player.invulnT < 1.5) {
          const delta = offset(m, player);
          if (delta.distance <= P.reach && clear(m, player, blocked, 4.5)) {
            const state = { ...timers, secondPounce: true, dir: facing(delta.dx, delta.dy),
              castT: P.windup, attackT: 0, targetX: player.x, targetY: player.y };
            return { state, step: null, hit: false };
          }
        }
        return rest(cooldownAfter);
      }
      if (!attackT) return m.elite ? followUp(ELITE_STRIKE.windup) : rest(P.cooldown);
      return { state: { ...timers, attackT }, step: null, hit: false };
    }
    const ratio = Math.min(1, dt / (m.attackT - P.landing));
    const vx = (target.x - m.x) * ratio,
      vy = (target.y - m.y) * ratio;
    if (!clear(m, { x: m.x + vx, y: m.y + vy }, blocked, 4.5)) return rest(cooldownAfter);
    const hit =
      attackT <= P.landing &&
      !!player &&
      offset(target, player).distance <= P.radius &&
      clear(target, player, blocked, 0);
    return {
      state: { ...timers, attackT, attackCd: attackT ? 0 : P.cooldown },
      step: { vx, vy, radius: 4.5 as const, animation: 0 },
      hit,
    };
  }
  if (timers.attackCd > P.cooldown - P.recovery) return rest(timers.attackCd);
  if (!player || player.invulnT >= 1.5) return null;
  const delta = offset(m, player);
  if (delta.distance >= m.aggroR || delta.distance > P.reach) return null;
  const dir = facing(delta.dx, delta.dy);
  if (timers.attackCd > 0 || !clear(m, player, blocked, 4.5))
    return { state: { ...timers, dir }, step: null, hit: false };
  return {
    state: { ...timers, dir, castT: P.windup, targetX: player.x, targetY: player.y },
    step: null,
    hit: false,
  };
}
