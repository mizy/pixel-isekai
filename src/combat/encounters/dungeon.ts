import { integratePlanar } from '../../world';
import { KING_TIMING, SIMULATION_HZ } from '../../data';
import type { SkillPoint } from '../skills/strikes';

type Opponent = SkillPoint & Readonly<{ speed: number; attackCd: number; dmg: number }>;
type Boss = Opponent & Readonly<{
  bossActive?: boolean; bossPhase?: number; hp: number; maxHp: number;
  bossActT?: number; bossTelegraph?: number; bossChargeT?: number;
  bossChargeX?: number; bossChargeY?: number; bossHitPlayer?: boolean;
}>;

function toward(enemy: SkillPoint, player: SkillPoint) {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  return { dx, dy, distance: Math.hypot(dx, dy) };
}

export function dungeonTurn(
  enemy: Opponent & { readonly aggroR: number }, player: SkillPoint & { readonly invulnT: number },
  dt: number, busy: boolean,
) {
  const attackCd = Math.max(0, enemy.attackCd - dt);
  const { dx, dy, distance } = toward(enemy, player);
  if (busy || distance >= enemy.aggroR || player.invulnT >= 1.5)
    return { kind: 'idle', attackCd } as const;
  if (distance > 17) return {
    kind: 'walk', attackCd, dx: (dx / distance) * enemy.speed * dt, dy: (dy / distance) * enemy.speed * dt,
  } as const;
  return {
    kind: 'melee', dx, dy, attackCd: attackCd <= 0 ? 1.15 : attackCd,
    attack: attackCd <= 0 ? { duration: 0.4, damage: enemy.dmg } : null,
  } as const;
}

export function nextBossPhase(phase: number, ratio: number) {
  if (phase === 1 && ratio <= 0.66) return 2;
  if (phase === 2 && ratio <= 0.33) return 3;
  return phase;
}

export function phaseReinforcements(living: number) {
  return Math.min(2, Math.max(0, 3 - living));
}

export function reinforcementPoint(spawn: SkillPoint, index: number, roll: number) {
  return { x: spawn.x - 60 + index * 20 + Math.floor(roll * 10), y: spawn.y - 76 + index * 140 };
}

export const PHASE_RESET = Object.freeze({ bossActT: 1, bossTelegraph: 0, bossMove: null });

// Phase changes interrupt a telegraph but leave an already running charge intact.
export function stepBoss(
  boss: Boss, player: SkillPoint, roomX: number, dt: number, busy: boolean,
) {
  const { distance } = toward(boss, player);
  if (!boss.bossActive && (busy || player.x <= roomX + 16 || distance >= 340)) return null;
  const previous = boss.bossPhase ?? 1;
  const phase = nextBossPhase(previous, boss.hp / boss.maxHp);
  const shifted = phase !== previous;
  const act = shifted ? PHASE_RESET.bossActT : (boss.bossActT ?? 0);
  const windup = shifted ? 0 : (boss.bossTelegraph ?? 0);
  const timers = {
    attackCd: Math.max(0, boss.attackCd - dt),
    bossActT: Math.max(0, act - dt),
  };
  const state = { activate: !boss.bossActive, shifted, phase, timers };
  if (windup > 0) {
    const remaining = Math.max(0, windup - dt);
    return { ...state, kind: 'telegraph', remaining, execute: remaining <= 0 } as const;
  }
  if ((boss.bossChargeT ?? 0) > 0) return { ...state, kind: 'charge' } as const;
  if (busy) return { ...state, kind: 'busy' } as const;
  return { ...state, kind: 'act', needsRoll: timers.bossActT <= 0 } as const;
}

const CHARGE_DURATION: number = KING_TIMING.charge;
export const CHARGE_RADIUS = 23;
type ChargeOrigin = Pick<Boss, 'x' | 'y' | 'bossChargeX' | 'bossChargeY'>;

function chargePosition(boss: ChargeOrigin & Pick<Boss, 'bossChargeT'>, width: number, height: number, dt: number) {
  const bossChargeT = (boss.bossChargeT ?? 0) - dt;
  const next=integratePlanar(boss,{vx:boss.bossChargeX??0,vy:boss.bossChargeY??0},dt);
  const x = Math.max(34, Math.min(width - 34, next.x));
  const y = Math.max(34, Math.min(height - 34, next.y));
  return { x, y, bossChargeT } as const;
}

/** Full locked windup. Only post-move centers are tested, including the final whole tick. */
export function bossChargePreview(boss: ChargeOrigin, width: number, height: number): Readonly<{
  radius: number;
  centers: readonly SkillPoint[];
  /** Symmetric half-size about the boss in world pixels, before stroke padding. */
  extent: number;
}> {
  const centers: SkillPoint[] = [];
  let extent = 0;
  const current = { x: boss.x, y: boss.y, bossChargeX: boss.bossChargeX,
    bossChargeY: boss.bossChargeY, bossChargeT: CHARGE_DURATION };
  while (current.bossChargeT > 0) {
    const { x, y, bossChargeT } = chargePosition(current, width, height, 1 / SIMULATION_HZ);
    centers.push({ x, y });
    extent = Math.max(extent, Math.abs(x - boss.x), Math.abs(y - boss.y));
    current.x = x;
    current.y = y;
    current.bossChargeT = bossChargeT;
  }
  return { radius: CHARGE_RADIUS, centers, extent: Math.ceil(extent + CHARGE_RADIUS) };
}

export function stepCharge(
  boss: Boss, player: SkillPoint, width: number, height: number, dt: number,
) {
  const position = chargePosition(boss, width, height, dt);
  const { x, y, bossChargeT } = position;
  return {
    position,
    damage: !boss.bossHitPlayer && Math.hypot(player.x - x, player.y - y) < CHARGE_RADIUS ? 14 : null,
    recovery: bossChargeT <= 0 ? { bossMove: null, bossActT: (boss.bossPhase ?? 1) >= 3 ? 0.7 : 1 } : null,
  } as const;
}

function windup(bossMove: 'slam' | 'volley' | 'charge', bossActT: number) {
  const bossTelegraph = KING_TIMING.windup[bossMove];
  return { bossMove, bossTelegraph, bossActT, moving: false } as const;
}

function chooseMove(phase: number, { dx, dy, distance }: ReturnType<typeof toward>, roll: number) {
  if (distance < 54) return windup('slam', 1.2);
  if (phase >= 2 && distance >= 46 && roll < 0.45) return windup('volley', 1.5);
  if (phase >= 3 && distance >= 64 && roll < 0.72) return {
    ...windup('charge', 1.6),
    bossChargeX: (dx / distance) * 190,
    bossChargeY: (dy / distance) * 190,
  };
  if (phase === 1 && distance < 92 && roll < 0.55) return windup('slam', 1.3);
  return null;
}

export function bossAction(boss: Boss, player: SkillPoint, dt: number, roll: number | null) {
  const delta = toward(boss, player);
  const phase = boss.bossPhase ?? 1;
  const move = roll === null ? null : chooseMove(phase, delta, roll);
  if (move) return { kind: 'windup', delta, move } as const;
  const { dx, dy, distance } = delta;
  if (distance > 30) {
    const speed = boss.speed + (phase >= 3 ? 12 : phase === 2 ? 5 : 0);
    return {
      kind: 'walk', delta, dx: (dx / distance) * speed * dt, dy: (dy / distance) * speed * dt,
    } as const;
  }
  return {
    kind: 'melee', delta,
    attack: boss.attackCd <= 0 ? { cooldown: 1.25, duration: KING_TIMING.melee, damage: boss.dmg } : null,
  } as const;
}

/** World pixels between centers. The boundary itself is safe. */
export function bossSlamHitRadius(phase: number) {
  return (phase >= 3 ? 50 : 44) + 4;
}

export function bossMoveEffect(
  move: 'slam' | 'volley' | 'charge' | 'summon' | null, phase: number, boss: SkillPoint, player: SkillPoint,
) {
  if (move === 'slam') {
    const hit = toward(boss, player).distance < bossSlamHitRadius(phase);
    return { kind: move, damage: hit ? (phase >= 3 ? 18 : 15) : null } as const;
  }
  if (move === 'volley') return { kind: move, count: phase >= 3 ? 12 : 8 } as const;
  if (move === 'charge') return { kind: move, duration: CHARGE_DURATION } as const;
  return null;
}

export function volleyOrb(origin: SkillPoint, index: number, count: number, roll: number) {
  const angle = (index / count) * Math.PI * 2 + roll * 0.2;
  return {
    x: origin.x + Math.cos(angle) * 16, y: origin.y - 16 + Math.sin(angle) * 16,
    vx: Math.cos(angle) * 98, vy: Math.sin(angle) * 98,
    life: 2.2, trail: 0, owner: 'enemy', kind: 'orb', dmg: 8,
  } as const;
}
