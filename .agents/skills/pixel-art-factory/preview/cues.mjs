// Contact times in attack-local seconds, from the seeded two-hero drill.
// Verified against the simulator in factory-duels.test.mjs. The review clock
// has no world freeze, so sampleStrike applies the entire pose hold here.
export const drill = [
  { tick: 8, elapsed: 7 / 60, critical: false, freeze: 0 },
  { tick: 35, elapsed: 8 / 60, critical: false, freeze: 0 },
  { tick: 68, elapsed: 12 / 60, critical: false, freeze: 0 },
];
