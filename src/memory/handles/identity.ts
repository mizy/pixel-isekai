// The token ties a slot to one pool and one arena generation.
export type Handle = Readonly<{ pool: symbol; slot: number; generation: number }>;

export function createHandle(pool: symbol, slot: number, generation: number): Handle {
  return Object.freeze({ pool, slot, generation });
}

export function matchingSlot({ pool: owner, slot, generation }: Handle, pool: symbol, generations: Uint32Array) {
  return owner === pool && Number.isInteger(slot) && slot >= 0 &&
    slot < generations.length && generations[slot] === generation ? slot : -1;
}
