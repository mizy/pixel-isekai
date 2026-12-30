import { wildTurn } from './wild';
import { fieldBossTurn } from './fieldBoss';
import { wolfTurn } from './wolf';
import { eliteZone, wildKind, ELITE_STRIKE, type Monster, type Projectile } from '../../../data';
import { facing } from '../../appearance/facing';
import { offset, type Position, type Blocked } from '../../movement/step';
import { remaining } from '../../status/timers';
import { advance } from '../actions/travel';
import { eraserIntent, monsterIntent } from '../decisions/intent';
import { perceive, type PlayerSight } from '../perception/range';
import { attention } from '../scheduling/attention';

type Actor = Readonly<Pick<Monster, 'x' | 'y' | 'speed' | 'attackCd' | 'dead'>>;
type Wanderer = Actor & Partial<Pick<Monster,'name'>> & Readonly<Pick<Monster, 'kind' | 'dir' | 'castT' | 'aggroR' | 'idleT' | 'homeX' | 'homeY' | 'targetX' | 'targetY' | 'elite' | 'role' | 'eliteWindup' | 'attackT' | 'wolfKing' | 'secondPounce' | 'fieldBoss'>>;
type Samples = Readonly<{ behavior(): number }>;

export function monsterTurn(m: Wanderer, player: PlayerSight | null, dt: number, rng: Samples, blocked: Blocked) {
  return planTurn(m, player, dt, rng, blocked);
}

type Shot = Readonly<Pick<Projectile,'x'|'y'|'vx'|'vy'|'life'>>;
type PlannedTurn = NonNullable<ReturnType<typeof decide>> & {
  readonly pursuing?: true;
  readonly crashed?: true;
  readonly sidestep?: true;
  readonly shot?: Shot;
  readonly shots?: readonly Shot[];
};
export const planTurn: (...args: Parameters<typeof decide>) => PlannedTurn | null = decide;

function decide(m: Wanderer, player: PlayerSight | null, dt: number, rng: Samples, blocked: Blocked,
  candidate?: ReturnType<typeof monsterIntent>) {
  if (m.dead || !Number.isFinite(dt) || dt < 0) return null;
  const timers = { attackCd: remaining(m.attackCd, dt), idleT: m.idleT - dt };
  if (wildKind(m.kind)) {
    const turn = wildTurn(m.kind,m,player,dt,timers,blocked);
    if (turn) return turn;
  }
  if (m.fieldBoss) {
    const turn = fieldBossTurn(m.fieldBoss,m,player,dt,timers,blocked);
    if (turn) return turn;
  }
  if (m.kind === 'forest_wolf') {
    const turn = wolfTurn(m,player,dt,timers,blocked);
    if (turn) return turn;
  }
  const elite = !m.fieldBoss && m.elite === true && (m.role ?? 'normal') === 'normal';
  if (elite && (m.eliteWindup ?? 0) > 0) {
    const windup = remaining(m.eliteWindup!, dt);
    if(windup>0&&player&&m.name==='山贼头目'&&m.eliteWindup!>.48){
      const dx=player.x-m.x,dy=player.y-m.y,k=Math.min(1,24/Math.max(.01,Math.hypot(dx,dy)));
      return {state:{...timers,eliteWindup:windup,dir:facing(dx,dy),targetX:m.x+dx*k,targetY:m.y+dy*k},step:null,hit:false} as const;
    }
    if (windup > 0) return { state: { ...timers, eliteWindup: windup }, step: null, hit: false } as const;
    // Resolve once at the current, telegraphed center. Player protection and
    // damage still belong to the application combat settlement.
    const zone=eliteZone(m);
    const hit = !!player && offset(zone, player).distance <= zone.radius;
    return { state: { ...timers, eliteWindup: 0, attackCd: zone.cooldown,
      attackT: ELITE_STRIKE.animation }, step: null, hit } as const;
  }
  // A normal elite commits to its visible strike. Continue counting down the
  // existing cooldown, but do not slide/chase during the strike's recovery.
  // The roster owns attackT and advances it before this decision; the same
  // phase applies when the player avoids the attack or when it connects.
  if (elite && m.attackT > 0) {
    return { state: { ...timers, moving: false }, step: null, hit: false } as const;
  }
  const intent = candidate ?? monsterIntent(attention(perceive(m, player), m.aggroR), timers.attackCd);
  if (intent.kind === 'chase') {
    return { state: timers, step: advance(intent.target, m.speed, dt, 1.2), hit: false, pursuing: true } as const;
  }
  if (intent.kind === 'face') {
    const { target } = intent;
    const hit = !m.fieldBoss && !wildKind(m.kind) && intent.hit;
    if (elite && hit) {
      return { state: { ...timers, eliteWindup: ELITE_STRIKE.windup,
        ...(m.name==='残线守卫'||m.name==='山贼头目'?{targetX:m.x+target.dx,targetY:m.y+target.dy}:{}),dir: facing(target.dx, target.dy) },
        step: null, hit: false } as const;
    }
    const state = {
      ...timers,
      moving: false,
      dir: facing(target.dx, target.dy),
      ...(hit ? { attackT: 0.4, attackCd: 1.15 } : {}),
    };
    return { state, step: null, hit } as const;
  }
  let { targetX, targetY } = m;
  if (timers.idleT <= 0) {
    timers.idleT = 1.6 + rng.behavior() * 2.4;
    const angle = rng.behavior() * Math.PI * 2;
    const radius = rng.behavior() * 26;
    const x = m.homeX + Math.cos(angle) * radius;
    const y = m.homeY + Math.sin(angle) * radius;
    if (!blocked(x, y, 5)) {
      targetX = x;
      targetY = y;
    }
  }
  const home = offset(m, { x: targetX, y: targetY });
  const step = home.distance > 3 ? advance(home, m.speed, dt, 1, 0.4) : null;
  const state = { ...timers, targetX, targetY, ...(step ? {} : { moving: false }) };
  return { state, step, hit: false } as const;
}

// 擦碰伤害先结算，随后仍可移动或转向。两次攻击共享冷却。
export function eraserTurn(m: Actor, player: Position, anchor: Position | null, dt: number) {
  if (m.dead || !anchor || !Number.isFinite(dt) || dt < 0) return null;
  const target = offset(m, anchor);
  const attackCd = remaining(m.attackCd, dt);
  const { touch, chase, hitAnchor } = eraserIntent(target, offset(m, player), attackCd);
  const state = touch ? { attackT: 0.35, attackCd: 1.3 } : { attackCd };
  const step = chase ? advance(target, m.speed, dt, 1.4) : null;
  const stop = step ? null : {
    moving: false,
    dir: facing(target.dx, target.dy),
    ...(hitAnchor ? { attackT: 0.4, attackCd: 1.25 } : {}),
  };
  return { state, touch, step, stop, hitAnchor } as const;
}
