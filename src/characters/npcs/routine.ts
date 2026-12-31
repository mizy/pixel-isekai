import { TILE, type Npc } from '../../data';
import { facing } from '../appearance/facing';
import { travel } from '../behavior/actions/travel';
import { npcAttention } from '../behavior/scheduling/attention';
import { offset, type Blocked, type Position } from '../movement/step';
import { hitTimers } from '../status/timers';

export interface NpcRoute {
  readonly stops: readonly (readonly [number, number])[];
  readonly leave: number;
  readonly returnAt: number;
}

type Resident = Readonly<Pick<Npc, 'homeX' | 'homeY' | 'routeIndex' | 'range'>>;
type Walker = Readonly<Pick<Npc, 'x' | 'y' | 'hurtT' | 'flashT' | 'wander' | 'waitT' | 'targetX' | 'targetY' | 'speed'>>;

export function onDuty(hours:number,leave:number,returnAt:number) {
  return leave === returnAt ? Math.floor(hours) % 2 === 0
      : leave < returnAt ? hours >= leave && hours < returnAt : hours >= leave || hours < returnAt;
}

export function npcDestination(
  n: Resident, route: NpcRoute | undefined, hours: number, sample: () => number, blocked: Blocked,
) {
  if (route) {
    const { leave, returnAt, stops } = route;
    const goOut=onDuty(hours,leave,returnAt);
    const current = n.routeIndex ?? 0;
    const next = Math.max(0, Math.min(stops.length, current + (goOut ? 1 : -1)));
    return {
      routeIndex: next,
      targetX: next ? stops[next - 1][0] * TILE + TILE / 2 : n.homeX,
      targetY: next ? stops[next - 1][1] * TILE + TILE / 2 : n.homeY,
      waitT: next === current ? 1 : 0.15,
      moving: false,
    } as const;
  }
  for (let i = 0; i < 10; i++) {
    const angle = sample() * Math.PI * 2;
    const dist = 10 + sample() * n.range;
    const targetX = n.homeX + Math.cos(angle) * dist;
    const targetY = n.homeY + Math.sin(angle) * dist;
    if (!blocked(targetX, targetY, 5)) return { targetX, targetY } as const;
  }
  return { targetX: n.homeX, targetY: n.homeY } as const;
}

export function npcTurn(n: Walker, player: Position, dt: number, sample: () => number, attentive=true) {
  const timers = { attackT: 0, castT: 0, ...hitTimers(n, dt) };
  const look = offset(n, player);
  const near = attentive && npcAttention(look.distance, !!n.wander);
  if (!n.wander || near) {
    const state = { ...timers, moving: false, ...(!n.wander ? { animT: 0 } : {}),
      ...(near ? { dir: facing(look.dx, look.dy) } : {}) };
    return { state, step: null, choose: false } as const;
  }
  if (n.waitT > 0) {
    return { state: { ...timers, waitT: n.waitT - dt, moving: false }, step: null, choose: false } as const;
  }
  const goal = offset(n, { x: n.targetX, y: n.targetY });
  if (goal.distance < 3) {
    return { state: { ...timers, waitT: 1.2 + sample() * 2.6 }, step: null, choose: true } as const;
  }
  return { state: timers, step: { ...travel(goal, n.speed, dt), radius: 4 }, choose: false } as const;
}

export function npcStride(step: ReturnType<typeof travel>, distance: number, animT: number, routed: boolean) {
  if (distance < 0.01) {
    return routed ? { state: { moving: false, waitT: 0.2 }, choose: false } as const
      : { state: { waitT: 0.4 }, choose: true } as const;
  }
  const state = { moving: true, animT: animT + distance / 18, dir: facing(step.vx, step.vy) };
  return { state, choose: false } as const;
}
