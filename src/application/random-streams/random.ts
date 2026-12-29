import type { SaveData } from '../../saves';

type GearRolls = NonNullable<SaveData['gearRolls']>;

export function stream(seed: number) {
  return resettable(seed).sample;
}
function resettable(seed: number) {
  let state = seed | 0;
  function sample() {
    state = (state + 0x6d2b79f5) | 0;
    let z = Math.imul(state ^ (state >>> 15), 1 | state);
    z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  }
  return { sample, cursor: () => state >>> 0, reset(at = seed) { state = at | 0; } };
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
    gearRolls: (): GearRolls => Object.freeze({forge: forge.cursor(), hunt: hunt.cursor()}),
    // Legacy saves have no roll positions. Use stable play time, never the import time or destination slot.
    restoreGearRolls(rolls: GearRolls | undefined, playTime: number) {
      const legacy = seed ^ Math.floor(playTime * 60);
      forge.reset(rolls?.forge ?? (legacy ^ 0x2bcd));
      hunt.reset(rolls?.hunt ?? (legacy ^ 0x351c));
    },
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
