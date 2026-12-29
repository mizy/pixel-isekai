import { KING_TIMING, type KingCue, type Monster } from '../../data';
import { facing } from '../appearance/facing';

export type Collision = {
  moveWithCollision(point: { x: number; y: number }, dx: number, dy: number, radius: number): void;
};

type Resolve = (collision: Collision, dx: number, dy: number, radius: number) => { x: number; y: number } | null;
type Timers = Readonly<{ attackCd: number; bossActT: number }>;
type Charge = Readonly<{ x: number; y: number; bossChargeT: number }>;
type Action = Readonly<{ delta: Readonly<{ dx: number; dy: number }> } & (
  | { kind: 'walk'; dx: number; dy: number }
  | { kind: 'melee'; attack: Readonly<{ cooldown: number; duration: number }> | null }
  | { kind: 'windup'; move: Readonly<{
      bossMove: 'charge' | 'slam' | 'volley'; bossTelegraph: number; bossActT: number;
      bossChargeX?: number; bossChargeY?: number;
    }> }
)>;

// Decisions, damage and reinforcement counts remain with combat and the encounter.
export type BossState = Pick<Monster,
  | 'x' | 'y' | 'dir' | 'animT' | 'attackCd' | 'attackT' | 'hp' | 'moving'
  | 'bossSlamT' | 'bossActT' | 'bossActive' | 'bossChargeT' | 'bossChargeX' | 'bossChargeY'
  | 'bossHitPlayer' | 'bossMove' | 'bossPhase' | 'bossTelegraph'
  | 'wildReaction' | 'reactionAge'
>;

export function createBossActions(m: BossState, live: () => boolean, resolve: Resolve, write: (key: 'x' | 'y' | 'animT' | 'attackCd' | 'attackT' | 'hp', value: number) => void) {
  function stop() {
    if (!live()) return false;
    m.moving = false;
    return true;
  }
  function activate() {
    if (!live()) return false;
    m.bossActive = true;
    return true;
  }
  function shift(phase: number) {
    if (!live() || (phase !== 2 && phase !== 3)) return false;
    m.bossPhase = phase;
    return true;
  }
  function cue(id?: KingCue) {
    m.wildReaction = id;
    m.reactionAge = id ? 0 : undefined;
  }
  function resetPhase(delay: number, joined = 0) {
    if (!live() || !Number.isFinite(delay) || !Number.isSafeInteger(joined) || joined < 0) return false;
    m.bossActT = delay;
    m.bossTelegraph = 0;
    m.bossMove = null;
    cue(joined ? 'summon' : 'phase_roar');
    return true;
  }
  function timers({ attackCd, bossActT }: Timers) {
    if (!live() || !Number.isFinite(attackCd) || !Number.isFinite(bossActT)) return false;
    write('attackCd', attackCd);
    m.bossActT = bossActT;
    return true;
  }
  function telegraph(remaining: number) {
    if (!live() || !Number.isFinite(remaining)) return false;
    m.bossTelegraph = remaining;
    m.moving = false;
    return true;
  }
  function charge({ x, y, bossChargeT }: Charge, hit: boolean) {
    if (!live() || !(m.bossChargeT && m.bossChargeT > 0)) return false;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(bossChargeT)) return false;
    write('x', x);
    write('y', y);
    m.bossChargeT = bossChargeT;
    if (bossChargeT <= 0) cue('charge_stop');
    if (hit) m.bossHitPlayer = true;
    return true;
  }
  function recover(delay: number) {
    if (!live() || !Number.isFinite(delay)) return false;
    m.bossMove = null;
    m.bossActT = delay;
    return true;
  }
  function act(action: Action, dt: number, collision: Collision) {
    const { dx, dy } = action.delta;
    if (!live() || !Number.isFinite(dt) || dt < 0 || !Number.isFinite(dx) || !Number.isFinite(dy)) return false;
    const dir = facing(dx, dy);
    if (action.kind === 'walk') {
      const point = resolve(collision, action.dx, action.dy, 14);
      if (!point) return false;
      const animT = m.animT + dt * 1.1;
      if (!Number.isFinite(animT)) return false;
      write('x', point.x);
      write('y', point.y);
      // The boss advances its animation even when blocked.
      m.moving = true;
      write('animT', animT);
    } else {
      if (action.kind === 'windup') {
        const { bossMove, bossTelegraph, bossActT } = action.move;
        if (!Number.isFinite(bossTelegraph) || !Number.isFinite(bossActT)) return false;
        if (bossMove === 'charge') {
          const { bossChargeX, bossChargeY } = action.move;
          if (!Number.isFinite(bossChargeX) || !Number.isFinite(bossChargeY)) return false;
          m.bossChargeX = bossChargeX;
          m.bossChargeY = bossChargeY;
        }
        m.bossMove = bossMove;
        cue();
        m.bossTelegraph = bossTelegraph;
        m.bossActT = bossActT;
      } else if (action.attack) {
        const { cooldown, duration } = action.attack;
        if (!Number.isFinite(cooldown) || !Number.isFinite(duration)) return false;
        write('attackCd', cooldown);
        write('attackT', duration);
        cue();
      }
      m.moving = false;
    }
    m.dir = dir;
    return true;
  }
  function startCharge(duration: number) {
    if (!live() || !Number.isFinite(duration) || duration < 0) return false;
    m.bossChargeT = duration;
    m.bossHitPlayer = false;
    return true;
  }
  function finishMove() {
    if (!live()) return false;
    if (m.bossMove === 'slam') m.bossSlamT = KING_TIMING.slam;
    if (m.bossMove === 'volley') cue('volley_attack');
    m.bossMove = null;
    m.bossTelegraph = 0;
    return true;
  }
  function debugHealth(hp: number) {
    if (!live() || !Number.isFinite(hp)) return false;
    write('hp', hp);
    return true;
  }
  return Object.freeze({
    stop, activate, shift, resetPhase, timers, telegraph, charge, recover, act, startCharge, finishMove, debugHealth,
  });
}
