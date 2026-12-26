export function stream(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let z = Math.imul(state ^ (state >>> 15), 1 | state);
    z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}
export function createRandomStreams(seed: number) {
  return Object.freeze({
    combat: stream(seed ^ 0x39d3),
    loot: stream(seed ^ 0x954a),
    behavior: stream(seed ^ 0xb073),
    effects: stream(seed ^ 0xe837),
  });
}
