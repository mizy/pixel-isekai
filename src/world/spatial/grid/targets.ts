import { contactTime, type Point } from '../../collision/narrowphase/contact';

type Circle = Point & Readonly<{ id: number; radius: number }>;

// A circle occupies its center cell only. Expand the sweep by the largest
// radius, so even a target across a cell boundary is visited exactly once.
export function createTargetGrid(cellSize = 64) {
  if (!(cellSize > 0 && Number.isFinite(cellSize))) throw new RangeError('Invalid cell size');
  const buckets = new Map<string, Circle[]>(),
    spare: Circle[][] = [];
  let maxRadius = 0;
  const cell = (x: number) => Math.floor(x / cellSize);
  function clear() {
    for (const row of buckets.values()) {
      row.length = 0;
      spare.push(row);
    }
    buckets.clear();
    maxRadius = 0;
  }
  function add(target: Circle) {
    const { id, x, y, radius } = target;
    if (![x, y, radius].every(Number.isFinite) || radius < 0 || !Number.isSafeInteger(id))
      throw new RangeError('Invalid target');
    maxRadius = Math.max(maxRadius, radius);
    const key = cell(x) + ',' + cell(y);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = spare.pop() ?? [];
      buckets.set(key, bucket);
    }
    bucket.push({ id, x, y, radius });
  }
  function first(start: Point, end: Point, valid: (id: number) => boolean) {
    let t = Infinity,
      id = Infinity;
    const left = cell(Math.min(start.x, end.x) - maxRadius),
      right = cell(Math.max(start.x, end.x) + maxRadius);
    const top = cell(Math.min(start.y, end.y) - maxRadius),
      bottom = cell(Math.max(start.y, end.y) + maxRadius);
    function visit(bucket?: readonly Circle[]) {
      if (!bucket) return;
      for (const target of bucket) {
        const time = contactTime(start, end, target, target.radius);
        if (time !== Infinity && (time < t || (time === t && target.id < id)) && valid(target.id)) {
          t = time;
          id = target.id;
        }
      }
    }
    if (
      ![left, right, top, bottom].every(Number.isSafeInteger) ||
      (right - left + 1) * (bottom - top + 1) > buckets.size
    ) {
      for (const bucket of buckets.values()) visit(bucket);
    } else {
      for (let x = left; x <= right; x++) for (let y = top; y <= bottom; y++) visit(buckets.get(x + ',' + y));
    }
    return t === Infinity ? null : { id, t };
  }
  return Object.freeze({ add, first, clear });
}
