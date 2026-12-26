import type { perceive } from '../perception/range';

type Position = Readonly<{ x: number; y: number }>;

// Simulated time only. Never accumulate sleeping time into a movement jump.
export function createActivitySchedule() {
  const deferred = new WeakMap<Position, { steps: number; elapsed: number }>();
  return (actor: Position, player: Position, dt: number, urgent = false, range = 0) => {
    const distance = Math.max(Math.abs(actor.x - player.x), Math.abs(actor.y - player.y));
    if (urgent || distance <= Math.max(320, range + 32)) {
      deferred.delete(actor);
      return dt;
    }
    if (distance > 960) {
      deferred.delete(actor);
      return null;
    }
    let pending = deferred.get(actor);
    if (!pending) {
      pending = { steps: 0, elapsed: 0 };
      deferred.set(actor, pending);
    }
    pending.elapsed += dt;
    if (++pending.steps < 6) return null;
    const step = pending.elapsed;
    pending.steps = pending.elapsed = 0;
    return step;
  };
}

export function attention(sight: ReturnType<typeof perceive>, aggroR: number) {
  return sight?.vulnerable && sight.distance < aggroR ? sight : null;
}

export function npcAttention(distance: number, wanders: boolean) {
  return distance < (wanders ? 26 : 48);
}
