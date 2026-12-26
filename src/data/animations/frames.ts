// 主角普攻侧面在装束图第 4 行，正背面在技能图前两行。
export const ACTOR_ATLAS = Object.freeze({
  cell: 96, foot: 94, chest: Object.freeze({ x: 48, y: 59 }),
  columns: 4, walkColumns: 8,
  heroWidth: 45, npcWidth: 42, zoomFactor: 0.85,
  strikeStart: Object.freeze([0, 4, 12]),
  castStart: 8, jumpStart: 12, dash: 14,
});

export const ACTION_SAMPLING = Object.freeze({
  walk: Object.freeze([0, 1, 1, 2, 0, 3, 3, 2]),
  windupCut: -0.53, recoveryCut: 0.52,
  castWindup: 0.7, castRelease: 0.3, releaseSeconds: 0.26,
  ringSteps: 64, ringWidth: 48, ringHeight: 24,
});

export const MONSTER_FRAMES = Object.freeze({
  eraser: Object.freeze({ width: 44, height: 32, anchorX: 30, anchorY: 28, steps: 8, rate: 5 }),
  king: Object.freeze({ width: 56, height: 76, anchorX: 28, anchorY: 66 }),
  kingTiming: Object.freeze({
    attackDuration: 0.45, castDuration: 0.45, hurtDuration: 0.24, walkRate: 8,
  }),
});
