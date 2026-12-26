/** Arrival order is the sequence within a tick. During simulation, new intents go to the next tick. */
export function createIntentQueue<T>() {
  let pending: T[] = [];
  let current: T[] = [];
  return Object.freeze({
    push(value: T) {
      pending.push(value);
    },
    clear() {
      pending.length = 0;
    },
    consume(tick: number, dt: number, simulate: (tick: number, dt: number, intents: readonly T[]) => void) {
      const spare = current;
      current = pending;
      pending = spare;
      try {
        simulate(tick, dt, current);
      } finally {
        current.length = 0;
      }
    },
  });
}
