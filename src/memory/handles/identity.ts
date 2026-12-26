// The token ties a slot to one pool and one arena generation.
export type Handle = Readonly<{ pool: symbol; slot: number; generation: number }>;

export function createHandle(pool: symbol, slot: number, generation: number): Handle {
  return Object.freeze({ pool, slot, generation });
}

export function matchesSlot(handle: Handle, pool: symbol, generations: Uint32Array) {
  return (
    handle.pool === pool &&
    Number.isInteger(handle.slot) &&
    handle.slot >= 0 &&
    handle.slot < generations.length &&
    generations[handle.slot] === handle.generation
  );
}
