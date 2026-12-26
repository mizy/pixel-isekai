import type { Monster } from '../../data';
import { facing } from '../appearance/facing';
import { monsterStride, type MonsterStep } from '../behavior/actions/travel';
import type { eraserTurn, monsterTurn } from '../behavior/states/monster';
import { createBossActions, type BossState, type Collision } from './boss';

type WorldTurn = NonNullable<ReturnType<typeof monsterTurn>>;
type EraserTurn = NonNullable<ReturnType<typeof eraserTurn>>;
type DungeonTurn = Readonly<{ attackCd: number } & (
  | { kind: 'idle' }
  | { kind: 'walk'; dx: number; dy: number }
  | { kind: 'melee'; dx: number; dy: number; attack: Readonly<{ duration: number }> | null }
)>;
type Hit = Readonly<{ hurtT: number; flashT: number; crit: boolean }>;
type Offset = Readonly<{ dx: number; dy: number }>;
const duration = (n: number) => Number.isFinite(n) && n >= 0;

// Only the roster creates this scope, after verifying enrollment.
type ActionState = BossState & Readonly<Pick<Monster, 'kind' | 'role' | 'dead'>> &
  Pick<Monster, 'flashT' | 'hurtT' | 'idleT' | 'lastCrit' | 'stunT' | 'targetX' | 'targetY' | 'eliteWindup'>;

export function createMonsterActions(m: ActionState, current: () => boolean) {
  const live = () => current() && !m.dead;

  // Collision can synchronously retire or replace this enrollment, even with the same object.
  function resolve(collision: Collision, dx: number, dy: number, radius: number) {
    if (!live() || !Number.isFinite(dx) || !Number.isFinite(dy) || !duration(radius)) return null;
    const point = { x: m.x, y: m.y };
    collision.moveWithCollision(point, dx, dy, radius);
    const { x, y } = point;
    return live() && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  function walk(collision: Collision, step: MonsterStep) {
    if (!duration(step.animation)) return false;
    const point = resolve(collision, step.vx, step.vy, step.radius);
    if (!point) return false;
    const stride = monsterStride(step, Math.hypot(point.x - m.x, point.y - m.y), m.animT);
    if (stride.moving && !Number.isFinite(stride.animT)) return false;
    m.x = point.x;
    m.y = point.y;
    m.moving = stride.moving;
    if (stride.moving) {
      m.animT = stride.animT;
      m.dir = stride.dir;
    }
    return true;
  }

  function worldTurn({ state, step }: WorldTurn, collision: Collision) {
    if (!live() || !duration(state.attackCd) || !Number.isFinite(state.idleT)) return false;
    if ('targetX' in state && (!Number.isFinite(state.targetX) || !Number.isFinite(state.targetY))) return false;
    if ('attackT' in state && state.attackT !== undefined && !duration(state.attackT)) return false;
    if ('eliteWindup' in state && !duration(state.eliteWindup)) return false;
    m.attackCd = state.attackCd;
    m.idleT = state.idleT;
    if ('targetX' in state) {
      m.targetX = state.targetX;
      m.targetY = state.targetY;
    }
    if ('dir' in state) m.dir = state.dir;
    if ('attackT' in state && state.attackT !== undefined) m.attackT = state.attackT;
    if ('eliteWindup' in state) m.eliteWindup = state.eliteWindup;
    if (step) return walk(collision, step);
    m.moving = false;
    return true;
  }

  function beginEraser({ state }: EraserTurn) {
    if (!live() || m.role !== 'tide' || !duration(state.attackCd)) return false;
    if (state.attackT !== undefined && !duration(state.attackT)) return false;
    m.attackCd = state.attackCd;
    if (state.attackT !== undefined) m.attackT = state.attackT;
    return true;
  }

  function finishEraser({ step, stop }: EraserTurn, collision: Collision) {
    if (!live() || m.role !== 'tide') return false;
    if (step) return walk(collision, step);
    if (!stop) return false;
    if (stop.attackT !== undefined && stop.attackCd !== undefined) {
      if (!duration(stop.attackT) || !duration(stop.attackCd)) return false;
      m.attackT = stop.attackT;
      m.attackCd = stop.attackCd;
    }
    m.moving = false;
    m.dir = stop.dir;
    return true;
  }

  function dungeonTurn(turn: DungeonTurn, dt: number, collision: Collision) {
    if (!live() || !duration(dt) || !duration(turn.attackCd)) return false;
    if (turn.kind !== 'idle' && (!Number.isFinite(turn.dx) || !Number.isFinite(turn.dy))) return false;
    if (turn.kind === 'melee' && turn.attack && !duration(turn.attack.duration)) return false;
    m.attackCd = turn.attackCd;
    if (turn.kind === 'walk') {
      return walk(collision, { vx: turn.dx, vy: turn.dy, radius: 4.5, animation: dt * 1.2 });
    }
    m.moving = false;
    if (turn.kind === 'melee') {
      m.dir = facing(turn.dx, turn.dy);
      if (turn.attack) m.attackT = turn.attack.duration;
    }
    return true;
  }

  function receiveHit({ hurtT, flashT, crit }: Hit) {
    if (!live() || !duration(hurtT) || !duration(flashT)) return false;
    m.hurtT = hurtT;
    m.flashT = flashT;
    m.lastCrit = crit;
    return true;
  }

  function finishHit(displacement: Offset | null, stunT: number | null, collision: Collision | null) {
    if (!live() || (stunT !== null && !duration(stunT))) return false;
    if (displacement) {
      if (!collision) return false;
      const point = resolve(collision, displacement.dx, displacement.dy, 4.5);
      // Damage is already committed. Invalid terrain output cancels only knockback.
      if (point) {
        m.x = point.x;
        m.y = point.y;
      } else if (!live()) return false;
    }
    if (stunT !== null) {
      m.stunT = stunT;
      if (stunT > 0 && (m.eliteWindup ?? 0) > 0) m.eliteWindup = 0;
    }
    return true;
  }

  function rewrite(stun: number, interrupt: boolean) {
    if (!live() || !duration(stun)) return false;
    m.stunT = Math.max(m.stunT ?? 0, stun);
    if (stun > 0 && (m.eliteWindup ?? 0) > 0) m.eliteWindup = 0;
    if (interrupt) {
      m.bossTelegraph = 0;
      m.bossMove = null;
    }
    return true;
  }

  let boss: ReturnType<typeof createBossActions> | undefined;
  function bossActions() {
    if (!live() || (m.role !== 'boss' && m.kind !== 'goblin_king' && m.bossPhase === undefined)) return null;
    return boss ??= createBossActions(m, live, resolve);
  }
  return Object.freeze({ worldTurn, beginEraser, finishEraser, dungeonTurn, receiveHit, finishHit, rewrite, bossActions });
}

export type MonsterActions = ReturnType<typeof createMonsterActions>;
