const secondsPerHour = 14;

/** One simulated clock per world. Pauses and offline intervals never enter advance. */
export function createWorldClock() {
  let day = 1;
  let hours = 20;
  function set(nextDay: number, nextHours: number) {
    if (!Number.isFinite(nextDay) || !Number.isFinite(nextHours)) throw new RangeError('Invalid world time');
    day = Math.max(1, Math.floor(nextDay));
    hours = nextHours >= 0 && nextHours < 24 ? nextHours : ((nextHours % 24) + 24) % 24;
  }
  function advance(dt: number) {
    if (!Number.isFinite(dt) || dt < 0) return 0;
    hours += dt / secondsPerHour;
    const elapsedDays = Math.floor(hours / 24);
    day += elapsedDays;
    hours -= elapsedDays * 24;
    return elapsedDays;
  }
  return Object.freeze({
    day: () => day,
    hours: () => hours,
    absolute: () => (day - 1) * 24 + hours,
    set,
    advance,
  });
}
