export const FIREFLIES = Object.freeze({
  threshold: 0.12, count: 34, finalizedCount: 44,
  speed: 0.3, speedGroups: 5, speedStep: 0.09,
  xPhase: 17.3, yPhase: 9.7, yRate: 0.8,
  alpha: 0.3, pulse: 0.45, frequency: 2, pulsePhase: 1.7,
  largeEvery: 4, goldEvery: 3,
  gold: Object.freeze([255, 240, 160]),
  mint: Object.freeze([150, 245, 215]),
});

export const IMPACT_SPARKS = Object.freeze({
  cpu: Object.freeze({
    normal: Object.freeze({ live: 140, distant: 12, spark: 56, trail: 48 }),
    low: Object.freeze({ live: 70, distant: 4, spark: 20, trail: 24 }),
    feedback: 4,
    priority: Object.freeze({ distant: 0, spark: 1, trail: 2, impact: 3, warning: 4 }),
  }),
  perImpact: 64, angle: 2.399963, minSpeed: 20, speedSpread: 75,
  speedSeed: 0.618, gravity: 60, fadeRate: 2, fadeSeed: 0.17,
});

export const PROJECTILE_TRAIL = Object.freeze({
  sampleDistance: 7,
  radius: 21, bloom: 0.62, segments: 7, opacity: 0.8,
  width: 7, taper: 0.7, spacing: 3, frequency: 25, amplitude: 0.34,
  enemyGlow: '#ad69ff', enemyTrail: '#b287ff',
  heroGlow: '#ff8d28', core: '#ffdb64', tail: '#ff6e35', coreLength: 3,
});
