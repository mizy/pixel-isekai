import { TIDE_DURATION, TIDE_HOURS, TIDE_WAVE_COUNT, type StrongholdId } from '../../data';

export interface TideState {
  readonly active: boolean;
  readonly strongholdId: StrongholdId | null;
  readonly timeLeft: number;
  readonly waveTotal: number;
  readonly waveLeft: number;
  readonly damaged: boolean;
}

type Anchor = Readonly<{ lastTideAbs: number; stability: number; anchorLevel: number }>;
const idle: TideState = Object.freeze({
  active: false,
  strongholdId: null,
  timeLeft: 0,
  waveTotal: 0,
  waveLeft: 0,
  damaged: false,
});

/** Projection of the failure settlement on the current stable/previously damaged anchor. */
export function tideExpiryImpact(stability: number, damaged: boolean) {
  const additionalLoss = damaged ? 0 : 1;
  return Object.freeze({ additionalLoss, lost: stability <= additionalLoss });
}

export function nextTideTime(day: number, now: number): number {
  const base = (day - 1) * 24;
  let best = Infinity;
  for (let d = 0; d < 3; d++) {
    for (const h of TIDE_HOURS) {
      const t = base + d * 24 + h;
      if (t > now + 0.001 && t < best) best = t;
    }
  }
  return best === Infinity ? now + 2 : best;
}

export function createNightTide() {
  let state = idle;
  function reset() {
    state = idle;
  }
  function restore(value: TideState) {
    if (!value.active || !value.strongholdId) return reset();
    state = Object.freeze({ ...value });
  }
  function start(
    ids: readonly StrongholdId[],
    anchors: Readonly<Record<StrongholdId, Anchor>>,
    pondFirst: boolean,
    canSpawn: (count: number) => boolean = () => true,
  ) {
    if (state.active || !ids.length) return null;
    const ordered = [...ids].sort((a, b) => {
      const d = anchors[a].lastTideAbs - anchors[b].lastTideAbs;
      if (Math.abs(d) > 0.01) return d;
      return anchors[a].stability - anchors[b].stability;
    });
    const id = pondFirst && ordered.includes('pond') ? 'pond' : ordered[0]!;
    const count = TIDE_WAVE_COUNT[anchors[id].anchorLevel >= 2 ? 2 : 1];
    if (!canSpawn(count)) return null;
    state = Object.freeze({
      active: true,
      strongholdId: id,
      timeLeft: TIDE_DURATION,
      waveTotal: count,
      waveLeft: count,
      damaged: false,
    });
    return Object.freeze({ id, count });
  }
  function damage(id: StrongholdId) {
    if (!state.active || state.strongholdId !== id || state.damaged) return false;
    state = Object.freeze({ ...state, damaged: true });
    return true;
  }
  function advance(dt: number, remaining: number) {
    if (!state.active || !Number.isFinite(dt) || dt < 0 || !Number.isSafeInteger(remaining) || remaining < 0)
      return null;
    state = Object.freeze({ ...state, timeLeft: Math.max(0, state.timeLeft - dt), waveLeft: remaining });
    // Clearing the last enemy at the deadline still counts as a successful defense.
    if (remaining === 0) return 'defended';
    return state.timeLeft === 0 ? 'expired' : 'active';
  }
  return Object.freeze({ read: () => state, reset, restore, start, advance, damage });
}
