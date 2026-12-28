export function stream(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let z = Math.imul(state ^ (state >>> 15), 1 | state);
    z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}
function resettable(seed: number) {
  let draw = stream(seed);
  return { sample: () => draw(), reset: () => { draw = stream(seed); } };
}

export function createRandomStreams(seed: number, forgeSeed = seed) {
  const combat = resettable(seed ^ 0x39d3);
  const forge = resettable(forgeSeed ^ 0x2bcd);
  const hunt = resettable(forgeSeed ^ 0x351c);
  const loot = resettable(seed ^ 0x954a);
  const behavior = resettable(seed ^ 0xb073);
  const dropPhase = resettable(seed ^ 0xa15c);
  const effects = resettable(seed ^ 0xe837);
  return Object.freeze({
    // Independent repeatable drop audit, never consumes a live stream.
    dropProbe: () => stream(4242),
    combat: combat.sample,
    forge: forge.sample,
    hunt: hunt.sample,
    loot: loot.sample,
    dropPhase: dropPhase.sample,
    behavior: behavior.sample,
    effects: effects.sample,
    reset() {
      combat.reset();
      forge.reset();
      hunt.reset();
      loot.reset();
      dropPhase.reset();
      behavior.reset();
      effects.reset();
    },
  });
}
