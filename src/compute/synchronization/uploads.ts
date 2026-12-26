import { createDirtyRanges } from '../../memory';

export function createUploadPlan(size: number, resident: boolean) {
  if (!Number.isSafeInteger(size) || size <= 0 || size % 4) throw new RangeError('Invalid upload size');
  const dirty = createDirtyRanges();
  if (!resident) dirty.mark(0, size);
  function mark(start: number, end: number) {
    if (resident || start % 4 || end % 4 || end > size) throw new RangeError('Invalid GPU upload');
    dirty.mark(start, end);
  }
  function flush(write: (start: number, count: number) => void) {
    const batch = dirty.snapshot();
    for (const range of batch.ranges) write(range.start, range.end - range.start);
    batch.acknowledge();
  }
  return Object.freeze({ mark, flush });
}
