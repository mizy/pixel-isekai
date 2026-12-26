export function createDirtyRanges() {
  let pending: { start: number; end: number; version: number }[] = [];
  let version = 0;
  function mark(start: number, end: number) {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start)
      throw new RangeError('Invalid dirty range');
    pending.push({ start, end, version: ++version });
  }
  function snapshot() {
    const ranges: { start: number; end: number }[] = [];
    for (const { start, end } of pending.slice().sort((a, b) => a.start - b.start)) {
      const last = ranges.at(-1);
      if (last && last.end >= start) last.end = Math.max(last.end, end);
      else ranges.push({ start, end });
    }
    const until = version;
    return {
      ranges,
      acknowledge: () => {
        pending = pending.filter((r) => r.version > until);
      },
    };
  }
  return Object.freeze({ mark, snapshot });
}
