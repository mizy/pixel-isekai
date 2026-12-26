export const step = 1 / 60;

export function createClock() {
  let elapsed = 0;
  let tick = 0;
  let paused = false;
  function advance(seconds: number, simulate: (dt: number, tick: number) => void) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid elapsed time');
    if (paused) return;
    elapsed += Math.min(seconds, 0.1);
    let steps = 0;
    while (!paused && elapsed >= step && steps < 5) {
      elapsed -= step;
      steps++;
      simulate(step, ++tick);
    }
    if (steps === 5) elapsed = 0;
  }
  return Object.freeze({
    advance,
    tick: () => tick,
    pause(value: boolean) {
      paused = value;
      elapsed = 0;
    },
  });
}
