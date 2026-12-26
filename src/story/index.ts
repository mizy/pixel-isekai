/** 主线阶段（v1.2 · 11 阶段）：与 save.ts 的 STAGE_LABELS 一一对应 */
export const ST = {
  WAKE: 0,
  GEAR: 1,
  REPORT: 2,
  CLEAR: 3,
  DUNGEON_DOOR: 4,
  AILA: 5,
  ANCHORS: 6,
  WATCH: 7,
  DUNGEON: 8,
  FINALE: 9,
  EPILOGUE: 10,
} as const;

export function canEnterEpilogue(stage: number) {
  return stage === ST.FINALE || stage === ST.EPILOGUE;
}
