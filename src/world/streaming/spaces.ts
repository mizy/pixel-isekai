import { createWorldSpace, type SpaceGate, type SpacePlan } from '../generation/spaces';

export type SpaceSource = Readonly<{ plan: SpacePlan; gates: readonly SpaceGate[] }>;
type Room = ReturnType<typeof createWorldSpace>;
type Point = Readonly<{ x: number; y: number }>;

// Compile the street convention once. Runtime gates can also join outdoor partitions.
export function compileDistrict(plans: readonly (SpacePlan & { returnTo?: readonly [number, number] })[]) {
  const ids = new Map(plans.map((p) => [p.id, p]));
  const street = ids.get('street');
  if (!street || ids.size !== plans.length) throw new Error('Invalid district');
  const gates: SpaceGate[] = [];
  const result: SpaceSource[] = [];
  const bound = new Set<string>();
  for (const house of street.placed) {
    if (!house.entry) continue;
    const room = ids.get(house.id);
    if (
      !room ||
      room === street ||
      bound.has(room.id) ||
      !room.returnTo ||
      room.returnTo[0] !== house.entry[0] ||
      room.returnTo[1] !== house.entry[1] ||
      room.rows[room.start[1]]?.[room.start[0]] !== 'D'
    )
      throw new Error('Invalid return ' + house.id);
    bound.add(room.id);
    gates.push({ at: house.entry, to: room.id, landing: room.start });
    result.push({ plan: room, gates: [{ at: room.start, to: street.id, landing: house.entry }] });
  }
  if (bound.size !== plans.length - 1) throw new Error('Unbound room');
  result.unshift({ plan: street, gates });
  for (const { plan, gates } of result) {
    const space = createWorldSpace(plan, gates);
    if (space.walkable !== plan.rows.join('').replaceAll('#', '').length)
      throw new Error('Disconnected ' + plan.id);
  }
  return result;
}

export function createSpaceStream(load: (id: string, signal: AbortSignal) => Promise<SpaceSource>, capacity = 4) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError('Invalid space capacity');
  const cache = new Map<string, Room>();
  let active: Room | undefined;
  let pending: AbortController | undefined;
  let closed = false;
  function cancel() {
    const previous = pending;
    pending = undefined;
    previous?.abort();
  }
  async function open(id: string, landing?: Point) {
    if (closed) return;
    const previous = pending;
    const request = new AbortController();
    pending = request;
    previous?.abort();
    if (request.signal.aborted) return;
    const saved = landing && { x: landing.x, y: landing.y };
    try {
      let space = cache.get(id);
      if (!space) {
        const data = await load(id, request.signal);
        if (request.signal.aborted) return;
        if (data.plan.id !== id) throw new Error('Wrong partition ' + id);
        space = createWorldSpace(data.plan, data.gates);
      }
      const point = saved ?? space.entry;
      if (space.circleBlocked(point.x, point.y, 5)) throw new Error('Blocked landing ' + id);
      if (request.signal.aborted) return;
      cache.delete(id);
      cache.set(id, space);
      if (cache.size > capacity) cache.delete(cache.keys().next().value!);
      // Reopening cached geometry must not renew an old traversal token.
      active = Object.freeze({ ...space });
      return Object.freeze({ space: active, point: Object.freeze({ x: point.x, y: point.y }) });
    } catch (error) {
      if (!request.signal.aborted) throw error;
      return;
    } finally {
      if (pending === request) pending = undefined;
    }
  }
  async function cross(from: Room, point: Point) {
    if (closed || active !== from || from.circleBlocked(point.x, point.y, 5)) return;
    const target = from.destination(point);
    if (target) return open(target.space, target);
  }
  function dispose() {
    closed = true;
    active = undefined;
    cache.clear();
    cancel();
  }
  return Object.freeze({
    open,
    cross,
    cancel,
    dispose,
    current: () => active,
    cached: () => Object.freeze([...cache.keys()]),
  });
}
