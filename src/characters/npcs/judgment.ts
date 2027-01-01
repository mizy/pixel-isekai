import { offset, type Position, type Blocked } from '../movement/step';

export type LocalResident = Position & Readonly<{ vigilant: boolean; id: string }>;
export type Attention = Readonly<{ glance: number; away: number }>;
export type Surroundings = Readonly<{
  destination?: Position;
  heading?: Position;
  neighbors?: readonly LocalResident[];
  attention?: Attention;
}>;

export function attentionSpan(previous: Attention | undefined, near: boolean, elapsed: number) {
  const away = near ? 0 : Math.min(2, (previous?.away ?? 0) + elapsed);
  const glance = away >= 2 ? 0 : Math.min(10, (previous?.glance ?? 0) + (near ? elapsed : 0));
  return Object.freeze({ away, glance });
}

// Close threats can be heard. A distant threat behind the observer needs a cue.
export function noticed(from: Position, to: Position, heading?: Position) {
  if (!heading) return true;
  const { dx, dy, distance } = offset(from, to);
  return distance <= 24 || dx * heading.x + dy * heading.y >= -distance * 0.2 * Math.hypot(heading.x, heading.y);
}

export function approachSpeed(observer: Position, then: Position, now: Position, elapsed: number) {
  if (elapsed <= 0 || elapsed > 1) return 0;
  const change = offset(observer, then).distance - offset(observer, now).distance;
  return Math.max(-48, Math.min(48, change / elapsed));
}

export function clearStride(from: Position, to: Position, solid: Blocked) {
  const { dx, dy, distance } = offset(from, to);
  const steps = Math.max(1, Math.ceil(distance / 3));
  for (let i = 1; i <= steps; i++)
    if (solid(from.x + (dx * i) / steps, from.y + (dy * i) / steps, 4)) return false;
  return true;
}

function clearance(from: Position, to: Position, peer: Position) {
  const { dx, dy } = offset(from, to);
  const t = Math.min(1, Math.max(0, ((peer.x - from.x) * dx + (peer.y - from.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(from.x + dx * t - peer.x, from.y + dy * t - peer.y);
}

export function shelterScore(n: Position, target: Position, neighbors: readonly LocalResident[]) {
  let safety = 0,
    crowding = 0;
  for (const peer of neighbors) {
    const before = offset(n, peer).distance,
      after = offset(target, peer).distance;
    const gap = clearance(n, target, peer);
    if (gap < before - 0.01) crowding = Math.max(crowding, Math.max(0, 11 - gap) * 3);
    if (peer.vigilant && after >= 10) safety = Math.max(safety, (before - after) * 0.55);
  }
  return safety - crowding;
}

// A mobile guard may step between a visible civilian and danger, never pursue the foe.
export function coverPoint(n: Position, threat: Position, peers: readonly LocalResident[], solid: Blocked) {
  let best = Infinity,
    goal: Position | undefined;
  for (const peer of peers) {
    if (peer.vigilant) continue;
    const { distance, dx, dy } = offset(threat, peer);
    if (distance < 41 || distance > 60 || distance >= best) continue;
    const margin = Math.max(32, distance - 12);
    const point = { x: threat.x + (dx * margin) / distance, y: threat.y + (dy * margin) / distance };
    const path = offset(n, point);
    if (path.distance < 3 || path.distance > 52 || !clearStride(n, point, solid)) continue;
    if (clearance(n, point, threat) < Math.min(28, offset(n, threat).distance)) continue;
    if (peers.some((p) => clearance(n, point, p) < Math.min(8, offset(n, p).distance))) continue;
    if (
      peers.some(
        (p) =>
          p.vigilant &&
          (offset(p, point).distance < path.distance ||
            (offset(p, point).distance === path.distance && p.id < ('id' in n ? String(n.id) : ''))),
      )
    )
      continue;
    best = distance;
    goal = point;
  }
  return goal;
}
