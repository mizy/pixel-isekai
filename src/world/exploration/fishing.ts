// A scoped cast owns only elapsed simulation seconds and the pull result.
// The session owns rewards, inventory, cooldown, scene transitions and persistence.
export const FISHING_WAIT = 1.4;
export const FISHING_WINDOW = 2;
export const FISHING_END = FISHING_WAIT + FISHING_WINDOW;

export type FishingPhase = 'waiting' | 'bite' | 'early' | 'late' | 'caught';

export function createFishingCast() {
  let elapsed = 0;
  let terminal: FishingPhase | null = null;
  const phase = (): FishingPhase => terminal ?? (elapsed < FISHING_WAIT ? 'waiting' : 'bite');
  function advance(dt: number): void {
    if (terminal || !Number.isFinite(dt) || dt <= 0) return;
    elapsed = Math.min(FISHING_END, elapsed + dt);
    if (elapsed >= FISHING_END) terminal = 'late';
  }
  function reel(): boolean {
    if (terminal) return false;
    const caught = phase() === 'bite';
    terminal = caught ? 'caught' : 'early';
    return caught;
  }
  return Object.freeze({
    advance, reel,
    read: () => Object.freeze({ phase: phase(), progress: elapsed / FISHING_END, biteAt: FISHING_WAIT / FISHING_END }),
  });
}
