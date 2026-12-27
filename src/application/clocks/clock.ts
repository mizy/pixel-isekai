import { SIMULATION_HZ as rate } from '../../data';

export const step = 1 / rate;

export function createClock() {
  let pendingSteps = 0;
  let droppedSteps = 0;
  let tick = 0;
  let paused = false;
  function advance(seconds: number, simulate: (dt: number, tick: number, last: boolean) => void) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid elapsed time');
    if (paused) return;
    pendingSteps = Math.min(Number.MAX_SAFE_INTEGER, pendingSteps + seconds * rate);
    // 分帧换算可能让整步落在整数边界下方几个浮点单位。
    const nearest = Math.round(pendingSteps);
    if (Math.abs(pendingSteps - nearest) < 1e-12) pendingSteps = nearest;
    let steps = 0;
    while (!paused && pendingSteps >= 1 && steps < 5) {
      pendingSteps--;
      steps++;
      simulate(step, ++tick, steps === 5 || pendingSteps < 1);
    }
    const excess = Math.floor(pendingSteps);
    droppedSteps += excess;
    pendingSteps -= excess;
  }
  return Object.freeze({
    advance,
    tick: () => tick,
    droppedSteps: () => droppedSteps,
    pause(value: boolean) {
      paused = value;
      pendingSteps = 0;
    },
  });
}
