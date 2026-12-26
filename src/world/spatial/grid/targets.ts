import { visitSweep } from '../../collision/broadphase/sweep';
import { contactTime, type Point } from '../../collision/narrowphase/contact';

type Circle = Point & Readonly<{ id: number; radius: number }>;

// A circle occupies its center cell only. Expand the sweep by the largest
// radius, so even a target across a cell boundary is visited exactly once.
export function createTargetGrid(cellSize = 64) {
  if (!(cellSize > 0 && Number.isFinite(cellSize))) throw new RangeError('Invalid cell size');
  const buckets = new Map<string, Circle[]>(),
    spare: Circle[][] = [];
  // Retain only references to grid-owned circles. Copy coordinates on demand.
  const visited = new Array<Circle>(64);
  let visitedCount = 0;
  let maxRadius = 0;
  const cell = (x: number) => Math.floor(x / cellSize);
  function clear() {
    for (const row of buckets.values()) {
      row.length = 0;
      spare.push(row);
    }
    buckets.clear();
    visitedCount = 0;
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
    visitedCount = 0;
    let t = Infinity,
      id = Infinity;
    function visit(bucket?: readonly Circle[]) {
      if (!bucket) return;
      for (const target of bucket) {
        if (visitedCount < visited.length) visited[visitedCount++] = target;
        const time = contactTime(start, end, target, target.radius);
        if (time !== Infinity && (time < t || (time === t && target.id < id)) && valid(target.id)) {
          t = time;
          id = target.id;
        }
      }
    }
    visitSweep(buckets, cell, maxRadius, start, end, visit);
    return t === Infinity ? null : { id, t };
  }
  function collisionView() {
    const cells = Array.from(buckets.values(), (bucket) => {
      const x = cell(bucket[0].x) * cellSize;
      const y = cell(bucket[0].y) * cellSize;
      return Object.freeze({ x, y, count: bucket.length });
    });
    const candidates = Array.from({ length: visitedCount }, (_, i) => {
      const { x, y, id } = visited[i];
      return Object.freeze({ x, y, id });
    });
    return Object.freeze({ cellSize, cells: Object.freeze(cells), candidates: Object.freeze(candidates) });
  }
  return Object.freeze({ add, first, clear, collisionView });
}
