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

// Shared stage timings and materials for the projectile skill. No runtime handles.
const charge = Object.freeze({
  anchor: 'cast', duration: 0.08, count: 6, lowCount: 3, radius: 14, light: 17, blend: 'alpha',
});
const flight = Object.freeze({
  anchor: 'projectile', duration: 1.15, spacing: PROJECTILE_TRAIL.sampleDistance,
  sound: 'fireball', radius: PROJECTILE_TRAIL.radius, strength: PROJECTILE_TRAIL.bloom,
});
const spells = [
  Object.freeze({ element: 'fire',
    charge,
    flight: Object.freeze({ ...flight, texture: 'fireball', glow: PROJECTILE_TRAIL.heroGlow,
      primary: '#ffb066', secondary: '#7fe7ff', core: PROJECTILE_TRAIL.core, tail: PROJECTILE_TRAIL.tail,
      tip: '#fff6d8', fork: '#ff9a4a' }),
    impact: Object.freeze({ sparks: true, frost: false, color: '#ffb066', arc: '#ff932e', burst: '#ffb066',
      sound: 'explode', blend: 'add', wave: Object.freeze({ radius: 48, thickness: 18, strength: 0.85, duration: 0.38 }) }),
  }),
  Object.freeze({ element: 'ice',
    charge,
    flight: Object.freeze({ ...flight, texture: 'icebolt', glow: '#62cfff',
      primary: '#f4ffff', secondary: '#88cdff', core: '#d2ffff', tail: '#63acff',
      tip: '#d2ffff', fork: '#63acff' }),
    impact: Object.freeze({ sparks: false, frost: true, color: '#9ceaff', arc: '#44bbff', burst: '#d2ffff',
      sound: 'explode', blend: 'alpha', wave: Object.freeze({ radius: 36, thickness: 10, strength: 0.6, duration: 0.5 }) }),
  }),
] as const;
export type SpellElement = typeof spells[number]['element'];
export const SPELL_EFFECTS = Object.freeze(Object.fromEntries(spells.map(s => [s.element, s])) as
  { [K in SpellElement]: Extract<typeof spells[number], { element: K }> });
