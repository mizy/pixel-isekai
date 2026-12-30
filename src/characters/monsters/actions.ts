import { FIELD_BOSSES, MONSTER_STRIKE, wildRecovery, isKingCue, wildKind } from '../../data';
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
type Hit = Readonly<{ hurtT: number; flashT: number; crit: boolean; guarded?: boolean }>;
type Offset = Readonly<{ dx: number; dy: number }>;
const duration = (n: number) => Number.isFinite(n) && n >= 0;
export const isKnightHit = (cue: Monster['wildReaction']) => cue === 'front_guard' || cue === 'rear_hit';

// Only the roster creates this scope, after verifying enrollment.
type ActionState = BossState & Readonly<Pick<Monster, 'kind' | 'role' | 'dead' | 'maxHp' | 'fieldBoss' | 'castT' | 'elite' | 'wolfKing'>> &
  Pick<Monster, 'flashT' | 'hurtT' | 'idleT' | 'lastCrit' | 'stunT' | 'targetX' | 'targetY' | 'eliteWindup' | 'secondPounce' | 'thrustResult' | 'wildReaction' | 'reactionAge' | 'eliteCancelAge'>;

export function createMonsterActions(m: ActionState, current: () => boolean, write: (key: 'x' | 'y' | 'animT' | 'attackCd' | 'hp' | 'idleT' | 'attackT' | 'castT' | 'stunT' | 'hurtT' | 'flashT' | 'targetX' | 'targetY', value: number) => void) {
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
    write('x', point.x);
    write('y', point.y);
    m.moving = stride.moving;
    if (stride.moving) {
      write('animT', stride.animT);
      if (m.kind !== 'paper_crane' || !m.attackT) m.dir = stride.dir;
    }
    return true;
  }

  // Outside perception range, an idle actor still consumes the same fixed
  // ticks. Leave the decision tick and any movement to the regular planner.
  function advanceIdle(dt: number) {
    if (wildKind(m.kind) || m.fieldBoss || !live() || !duration(dt) || !(m.idleT > dt) ||
        Math.hypot(m.targetX - m.x, m.targetY - m.y) > 3) return false;
    if (m.wildReaction === 'pursuit') react(undefined);
    write('idleT', m.idleT - dt);
    if (m.attackCd !== 0) write('attackCd', Math.max(0, m.attackCd - dt));
    m.moving = false;
    return true;
  }

  function react(cue: Monster['wildReaction']) {
    m.wildReaction=cue;
    m.reactionAge=cue?0:undefined;
  }
  function pursue(chase: boolean) {
    if (m.fieldBoss || (m.kind !== 'forest_wolf' && m.kind !== 'goblin')) return;
    if (chase && m.moving && !m.attackT && !m.hurtT && !m.castT && !m.eliteWindup) {
      if (m.wildReaction !== 'pursuit') react('pursuit');
    } else if (m.wildReaction === 'pursuit') react(undefined);
  }
  // Only a successful pool reservation and launch may arm the projectile
  // follow-through. If the arena is full, no "empty lamp" is shown.
  function emitted() {
    if (!live() || m.attackT !== MONSTER_STRIKE.contact || m.wildReaction !== 'held_shot' ||
        wildRecovery(m.kind)?.after !== 'emitted') return false;
    react('emitted');
    return true;
  }
  function worldTurn({ state, step, hit, crashed, sidestep, pursuing, shots }: WorldTurn, collision: Collision) {
    if (!live() || !duration(state.attackCd) || !Number.isFinite(state.idleT)) return false;
    if ('targetX' in state && (!Number.isFinite(state.targetX) || !Number.isFinite(state.targetY))) return false;
    if ('attackT' in state && state.attackT !== undefined && !duration(state.attackT)) return false;
    const cast = 'castT' in state ? state.castT : undefined;
    if (cast !== undefined && (typeof cast !== 'number' || !duration(cast))) return false;
    if ('eliteWindup' in state && !duration(state.eliteWindup)) return false;
    if ('secondPounce' in state && typeof state.secondPounce !== 'boolean') return false;
    const previous=m.moving?m.dir:undefined;
    if (step && !walk(collision, step)) return false;
    pursue(!!pursuing && !!step);
    // Arm only on a committed transition. A spawn cooldown, a blocked
    // path, or a newly locked second pounce must not look like recovery.
    if (cast || ('eliteWindup' in state && state.eliteWindup)) {
      m.eliteCancelAge = undefined;
      if (m.wildReaction === 'settle') react(undefined);
    }
    if (shots?.length && 'attackT' in state && state.attackT === MONSTER_STRIKE.contact)
      react('held_shot');
    if (m.attackT > 0 && 'attackT' in state && !cast) {
      const condition = wildRecovery(m.kind)?.after;
      if (condition === 'missed' && m.attackT > MONSTER_STRIKE.contact &&
          state.attackT === MONSTER_STRIKE.contact && !hit) react('missed');
      if (state.attackT === 0 && m.attackT <= MONSTER_STRIKE.contact && !('eliteWindup' in state && state.eliteWindup)) {
        const eligible = condition ? condition === 'landed' || condition === m.wildReaction
          : m.kind === 'forest_wolf' || (m.fieldBoss && m.fieldBoss !== 'broken_thread_knight');
        if (eligible) react(m.wolfKing && !m.secondPounce ? 'first_landing' : 'settle');
        else if (m.wildReaction === 'held_shot') react(undefined);
      }
    }
    if (crashed && m.kind==='bristle_boar') react('crash_stop');
    if (m.kind==='marsh_crab'){
      const lateral=sidestep && m.moving;
      if (!lateral && m.wildReaction) react(undefined);
      if (lateral && previous && ((previous==='left' && m.dir==='right') || (previous==='right' && m.dir==='left') ||
        (previous==='up' && m.dir==='down') || (previous==='down' && m.dir==='up'))) react('side_return');
    }
    if (cast === 0 && (m.wildReaction === 'guard_tremble' || isKnightHit(m.wildReaction)))
      react(undefined);
    write('attackCd', state.attackCd);
    write('idleT', state.idleT);
    if(m.fieldBoss==='broken_thread_knight'){
      if(cast||(!state.attackCd&&!m.attackT))m.thrustResult=undefined;
      if('attackT' in state && m.attackT > MONSTER_STRIKE.contact && state.attackT === MONSTER_STRIKE.contact && !hit)m.thrustResult='miss';
    }
    if(cast && !m.castT && (m.fieldBoss==='unfinished_self'||m.fieldBoss==='chroma_devourer'))
      m.bossPhase=m.hp*2<=m.maxHp?2:1;
    if ('targetX' in state && state.targetX!==undefined && state.targetY!==undefined) {
      write('targetX', state.targetX);
      write('targetY', state.targetY);
    }
    if ('dir' in state && (!step || !m.moving)) m.dir = state.dir;
    if ('attackT' in state && state.attackT !== undefined) write('attackT', state.attackT);
    if (cast !== undefined) write('castT',cast);
    if ('secondPounce' in state) m.secondPounce = state.secondPounce === true;
    if (!step) m.moving = false;
    if ('eliteWindup' in state) {
      // Only a committed turn can resolve the warning. A miss still has a
      // follow-through, including the claw wolf whose attackT stays at zero.
      if ((m.eliteWindup ?? 0) > 0 && state.eliteWindup === 0 &&
          m.elite && (m.role ?? 'normal') === 'normal' && !m.wolfKing && !m.fieldBoss) {
        react('elite_attack');
      }
      m.eliteWindup = state.eliteWindup;
    }
    return true;
  }

  function beginEraser({ state }: EraserTurn) {
    if (!live() || m.role !== 'tide' || !duration(state.attackCd)) return false;
    if (state.attackT !== undefined && !duration(state.attackT)) return false;
    write('attackCd', state.attackCd);
    if (state.attackT !== undefined) write('attackT', state.attackT);
    return true;
  }

  function finishEraser({ step, stop }: EraserTurn, collision: Collision) {
    if (!live() || m.role !== 'tide') return false;
    if (step) return walk(collision, step);
    if (!stop) return false;
    if (stop.attackT !== undefined && stop.attackCd !== undefined) {
      if (!duration(stop.attackT) || !duration(stop.attackCd)) return false;
      if (m.kind === 'eraser') react('anchor_hit');
      write('attackT', stop.attackT);
      write('attackCd', stop.attackCd);
    }
    m.moving = false;
    m.dir = stop.dir;
    return true;
  }

  function dungeonTurn(turn: DungeonTurn, dt: number, collision: Collision) {
    if (!live() || !duration(dt) || !duration(turn.attackCd)) return false;
    if (turn.kind !== 'idle' && (!Number.isFinite(turn.dx) || !Number.isFinite(turn.dy))) return false;
    if (turn.kind === 'melee' && turn.attack && !duration(turn.attack.duration)) return false;
    if (turn.kind === 'walk' &&
        !walk(collision, { vx: turn.dx, vy: turn.dy, radius: 4.5, animation: dt * 1.2 })) return false;
    write('attackCd', turn.attackCd);
    pursue(turn.kind === 'walk');
    if (turn.kind === 'walk') return true;
    m.moving = false;
    if (turn.kind === 'melee') {
      m.dir = facing(turn.dx, turn.dy);
      if (turn.attack) write('attackT', turn.attack.duration);
    }
    return true;
  }

  function receiveHit({ hurtT, flashT, crit, guarded }: Hit) {
    if (!live() || !duration(hurtT) || !duration(flashT)) return false;
    write('hurtT', hurtT);
    write('flashT', flashT);
    if(m.kind==='shell_beetle') react(guarded && m.castT>0?'guard_tremble':undefined);
    else if (m.fieldBoss === 'broken_thread_knight' && m.castT > 0 && guarded !== undefined)
      react(guarded ? 'front_guard' : 'rear_hit');
    else if(m.wildReaction && m.wildReaction !== 'elite_attack' && m.wildReaction !== 'stagger' &&
      m.wildReaction !== 'held_shot' && m.wildReaction !== 'emitted' &&
      !isKingCue(m.wildReaction)) react(undefined);
    m.lastCrit = crit;
    return true;
  }

  function finishHit(displacement: Offset | null, stunT: number | null, collision: Collision | null, expectedHp?: number) {
    if (!live() || (stunT !== null && !duration(stunT))) return false;
    if (displacement && !((wildKind(m.kind) || m.fieldBoss) && (m.castT > 0 || m.attackT > 0))) {
      if (!collision) return false;
      const point = resolve(collision, displacement.dx, displacement.dy, 4.5);
      // Invalid terrain cancels knockback alone. A changed enrollment or HP rejects the hit.
      if (!live() || (expectedHp !== undefined && m.hp !== expectedHp)) return false;
      if (point) {
        write('x', point.x);
        write('y', point.y);
      }
    }
    if (stunT !== null) {
      write('stunT', stunT);
      if (stunT > 0) interruptStrike();
    }
    return true;
  }

  function parried(){
    if(live()&&m.fieldBoss==='broken_thread_knight'&&m.attackT === MONSTER_STRIKE.contact)m.thrustResult='parried';
  }

  function interruptStrike() {
    if (m.kind === 'goblin_king') {
      // Interrupt the pending move and the live dash in one command. A
      // phase change uses resetPhase instead and keeps a committed dash.
      m.bossTelegraph = 0;
      m.bossMove = null;
      m.bossChargeT = 0;
      m.bossChargeX = 0;
      m.bossChargeY = 0;
      m.bossSlamT = 0;
      m.moving = false;
      write('attackT', 0);
    }
    const eliteCancelled = (m.eliteWindup ?? 0) > 0 && !!m.elite && !m.fieldBoss && !m.wolfKing;
    m.eliteCancelAge = eliteCancelled && m.stunT ? 0 : undefined;
    if (m.elite && m.kind === 'goblin' && !m.fieldBoss && m.attackT > 0) write('attackT', 0);
    react(m.fieldBoss === 'chroma_devourer' && m.stunT ? 'stagger' : undefined);
    if ((m.eliteWindup ?? 0) > 0) m.eliteWindup = 0;
    if (m.kind !== 'forest_wolf' && !m.fieldBoss && !wildKind(m.kind)) return;
    if (m.fieldBoss==='broken_thread_knight' && (m.castT>0||m.attackT>0))
      write('attackCd',FIELD_BOSSES.broken_thread_knight.recovery);
    if (m.secondPounce) m.secondPounce = false;
    write('castT',0);
    write('attackT',0);
    write('idleT',0);
    write('targetX',m.x);
    write('targetY',m.y);
  }

  function rewrite(stun: number, interrupt: boolean) {
    if (!live() || !duration(stun)) return false;
    write('stunT', Math.max(m.stunT ?? 0, stun));
    if (stun > 0 || interrupt) interruptStrike();
    return true;
  }

  let boss: ReturnType<typeof createBossActions> | undefined;
  function bossActions() {
    if (!live() || (m.role !== 'boss' && m.kind !== 'goblin_king' && m.bossPhase === undefined)) return null;
    return boss ??= createBossActions(m, live, resolve, write);
  }
  // Caller supplies actual lost HP after shields, defense and immunity.
  function drain(lost:number){
    if(!live()||m.kind!=='chroma_leech'||!Number.isFinite(lost)||lost<=0||m.hp<=0)return 0;
    if (m.attackT === MONSTER_STRIKE.contact) react('drained');
    return heal(Math.min(4,lost));
  }
  function heal(amount:number){
    if(!live()||m.hp<=0||!Number.isFinite(amount))return 0;
    const n=Math.max(0,Math.min(amount,m.maxHp-m.hp));
    if(n)write('hp',m.hp+n);
    return n;
  }
  return Object.freeze({ emitted, parried, heal, drain, advanceIdle, worldTurn, beginEraser, finishEraser, dungeonTurn, receiveHit, finishHit, rewrite, bossActions });
}

export type MonsterActions = ReturnType<typeof createMonsterActions>;
