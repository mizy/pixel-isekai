import {
  attentionSpan,
  noticed,
  approachSpeed,
  clearStride,
  shelterScore,
  coverPoint,
  type Surroundings,
} from './judgment';
import { offset, type Blocked, type Position } from '../movement/step';
import { npcAttention } from '../behavior/scheduling/attention';

type Threat = Position & Readonly<{ id: string }>;
export type ResidentMemory = Readonly<{
  last: Threat;
  seconds: number;
  source?: string;
  observed?: number;
  trend?: number;
  escaping?: boolean;
}>;
export type ResidentProfile = Readonly<{
  mobile: boolean;
  vigilant: boolean;
  sight: number;
  caution: number;
  reaction?: number;
  interest?: number;
}>;
type Action = 'routine' | 'attend' | 'evade' | 'watch' | 'wait' | 'cover';
type Choice = Readonly<{ action: Action; score: number; reason: string; target?: Position }>;

export function visible(from: Position, to: Position, solid: Blocked, range = 144) {
  const { dx, dy, distance } = offset(from, to);
  if (!Number.isFinite(distance) || distance > range) return false;
  for (let i = 4; i < distance; i += 4)
    if (solid(from.x + (dx * i) / distance, from.y + (dy * i) / distance, 1)) return false;
  return true;
}

export function bestAvailable<T extends { score: number; reason: string }>(options: readonly T[]) {
  let best: T | undefined;
  for (const o of options) if (!o.reason && (!best || o.score > best.score)) best = o;
  return best;
}

// Remember a point for a short time. No live target or remote knowledge crosses the sight boundary.
export function residentIntent(
  n: Position,
  profile: ResidentProfile,
  player: Position | undefined,
  threats: readonly Threat[],
  solid: Blocked,
  previous: ResidentMemory | undefined,
  elapsed: number,
  report?: ResidentMemory,
  context: Surroundings = {},
) {
  const { mobile, vigilant, sight, caution } = profile;
  if (
    ![sight, caution, elapsed, n.x, n.y].every(Number.isFinite) ||
    sight < 0 ||
    sight > 512 ||
    caution < 0 ||
    caution > 1 ||
    elapsed < 0
  )
    throw new RangeError('Invalid observation');
  const { heading, neighbors = [] } = context;
  const reaction = profile.reaction ?? 0.3;
  const interest = profile.interest ?? 1.5;
  if (![reaction, interest].every((v) => Number.isFinite(v) && v >= 0 && v < 10))
    throw new RangeError('Invalid attention');
  // While retreating, keep checking the last known direction, not the hidden actor position.
  const gaze = previous?.escaping ? offset(n, previous.last) : undefined;
  const facing = gaze && gaze.distance > 0 ? { x: gaze.dx / gaze.distance, y: gaze.dy / gaze.distance } : heading;
  const seen = threats
    .filter((t) => visible(n, t, solid, sight) && noticed(n, t, facing))
    .sort((a, b) => offset(n, a).distance - offset(n, b).distance || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const first = seen[0];
  let memory: ResidentMemory | undefined;
  if (first) {
    const tracking = previous?.last.id === first.id && !previous.source;
    const observed = Math.min(60, (tracking ? (previous.observed ?? 0) : 0) + elapsed);
    const trend = tracking ? approachSpeed(n, previous.last, first, elapsed) : 0;
    memory = Object.freeze({
      observed,
      trend,
      last: Object.freeze({ x: first.x, y: first.y, id: first.id }),
      seconds: 1 + caution * 2,
    });
  } else {
    const known = report ?? previous;
    if (
      known &&
      known.seconds > elapsed &&
      !(visible(n, known.last, solid, sight) && noticed(n, known.last, facing))
    )
      memory = Object.freeze({
        ...known,
        last: Object.freeze({ ...known.last }),
        seconds: known.seconds - elapsed,
      });
  }
  const last = memory?.last;
  const near =
    !!player &&
    npcAttention(offset(n, player).distance, mobile) &&
    visible(n, player, solid, sight) &&
    noticed(n, player, heading);
  const attention = attentionSpan(context.attention, near, elapsed);
  const engage = near && (!mobile || attention.glance <= interest);
  const danger = last && offset(last, n);
  const trend = first ? (memory?.trend ?? 0) : 0;
  const confirmed = !!first && ((memory?.observed ?? 0) >= reaction || (!!danger && danger.distance <= 24));
  const riskDistance =
    24 + 40 * caution + trend * 0.55 + (previous?.escaping && previous.last.id === last?.id ? 7 : 0);
  const urgent = !!danger && danger.distance < riskDistance && confirmed;
  const goal=context.destination;
  const inPath=first&&goal&&(first.x-n.x)*(goal.x-n.x)+(first.y-n.y)*(goal.y-n.y)>0
    &&offset(n,first).distance<offset(n,goal).distance;
  const routineSafe =
    !!danger &&
    !!first &&
    confirmed &&
    !urgent &&
    !(inPath&&caution>=.7) &&
    mobile &&
    (vigilant
      ? danger.distance > 64 && (memory?.observed ?? 0) > 3 && trend <= 1
      : trend < -3 || ((memory?.observed ?? 0) > 1.2 && trend <= 1));
  const candidates: Choice[] = [];
  function add(action: Action, score: number, reason = '', target?: Position) {
    candidates.push(
      Object.freeze({ action, score, reason, target: target && Object.freeze({ x: target.x, y: target.y }) }),
    );
  }
  add('routine', goal ? 55 : 20);
  add('attend', 50, !near ? '不在交谈视野' : !engage ? '已留意过路人' : '', engage ? player : undefined);
  add('wait', last && !routineSafe ? 60 : 5);
  add(
    'watch',
    vigilant ? 95 : 75,
    !last ? '无威胁' : routineSafe ? '危险未逼近' : urgent && mobile && !vigilant ? '优先脱险' : '',
    last,
  );
  if (vigilant && mobile && first && confirmed && !urgent && seen.length === 1) {
    const point = coverPoint(n, first, neighbors, solid);
    add('cover', 98, point ? '' : '无安全掩护位置', point);
  }
  if (mobile && last && danger && urgent) {
    const angle = Math.atan2(danger.dy, danger.dx);
    const hazards = seen.length ? seen : [last];
    const clearance = (p: Position) => Math.min(...hazards.map((t) => offset(t, p).distance));
    const before = clearance(n);
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = angle + (turn * Math.PI) / 4;
      const target = { x: n.x + Math.cos(a) * 12, y: n.y + Math.sin(a) * 12 };
      const gain = clearance(target) - before;
      const blocked = !clearStride(n, target, solid);
      const shelter = shelterScore(n, target, neighbors);
      add(
        'evade',
        100 + gain + shelter,
        blocked ? '路线受阻' : gain <= 0 ? '未远离危险' : shelter < -10 ? '会撞上旁人' : '',
        target,
      );
    }
  }
  const chosen = bestAvailable(candidates)!;
  if (memory) memory = Object.freeze({ ...memory, escaping: chosen.action === 'evade' });
  return Object.freeze({
    witnessed: !!first && confirmed,
    attention,
    memory,
    chosen,
    candidates: Object.freeze(candidates),
  });
}
