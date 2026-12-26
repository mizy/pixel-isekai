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

export function beginPrologue() {
  return { mode: 'prologue', prologueSeen: false, prologueMode: 'none' } as const;
}

export function completePrologue(skipped: boolean) {
  return {
    mode: 'play',
    prologueSeen: true,
    prologueMode: skipped ? 'skipped' : 'watched',
    day: 1,
    hours: 20,
  } as const;
}

export type PrologueProgress = ReturnType<typeof beginPrologue | typeof completePrologue>;

export type EndingInput = Readonly<{
  toggle: boolean;
  confirm: boolean;
  cancel: boolean;
  clicked: 0 | 1 | null;
}>;

export type EndingDecision = Readonly<{
  selection: number;
  action: 'epilogue' | 'title' | null;
}>;

export function decideEnding(current: number, input: EndingInput): EndingDecision {
  const selection = input.toggle ? (current === 0 ? 1 : 0) : current;
  // 同一步先移动焦点再确认，取消覆盖确认，命中按钮的点击最终生效。
  const choice = input.clicked ?? (input.cancel ? 1 : input.confirm ? selection : null);
  return {
    selection,
    action: choice === 0 ? 'epilogue' : choice === 1 ? 'title' : null,
  };
}

export function advanceToEpilogue(stage: number) {
  if (!canEnterEpilogue(stage)) return null;
  return { stage: ST.EPILOGUE, epilogue: true, mode: 'play' } as const;
}
export * from './flags';
