import { visitSweep } from '../../collision/broadphase/sweep';
import { contactTime, type Point } from '../../collision/narrowphase/contact';

type Circle = Point & Readonly<{ id: number; radius: number }>;

type Indexed = { id: number; x: number; y: number; radius: number; key: string; seen: number };

// A circle occupies its center cell only. Expand the sweep by the largest
// radius, so even a target across a cell boundary is visited exactly once.
export function createTargetGrid(cellSize = 64) {
  if (!(cellSize > 0 && Number.isFinite(cellSize))) throw new RangeError('Invalid cell size');
  const buckets = new Map<string, Indexed[]>(),
    spare: Indexed[][] = [];
  const entries = new Map<number, Indexed>();
  let epoch = 0;
  // Retain only references to grid-owned circles. Copy coordinates on demand.
  const visited = new Array<Circle | undefined>(64);
  let visitedCount = 0;
  let maxRadius = 0;
  const cell = (x: number) => Math.floor(x / cellSize);
  function clear() {
    for (const row of buckets.values()) {
      row.length = 0;
      spare.push(row);
    }
    buckets.clear();
    visited.fill(undefined);
    entries.clear();
    visitedCount = 0;
    maxRadius = 0;
  }
  function unlink(row: Indexed) {
    const bucket = buckets.get(row.key)!;
    bucket.splice(bucket.indexOf(row), 1);
    if (!bucket.length) {
      buckets.delete(row.key);
      spare.push(bucket);
    }
  }
  function begin() {
    epoch++;
    visitedCount = maxRadius = 0;
  }
  function update(id: number, x: number, y: number, radius: number) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) ||
        radius < 0 || !Number.isSafeInteger(id)) throw new RangeError('Invalid target');
    maxRadius = Math.max(maxRadius, radius);
    let row = entries.get(id);
    if (row) {
      row.seen = epoch;
      row.radius = radius;
      const moved = cell(x) !== cell(row.x) || cell(y) !== cell(row.y);
      row.x = x;
      row.y = y;
      if (!moved) return;
      unlink(row);
    } else {
      row = { id, x, y, radius, key: '', seen: epoch };
      entries.set(id, row);
    }
    row.key = cell(x) + ',' + cell(y);
    let bucket = buckets.get(row.key);
    if (!bucket) {
      bucket = spare.pop() ?? [];
      buckets.set(row.key, bucket);
    }
    bucket.push(row);
  }
  function add({ id, x, y, radius }: Circle) { update(id, x, y, radius); }
  function end() {
    for (const row of entries.values()) if (row.seen !== epoch) {
      unlink(row);
      entries.delete(row.id);
    }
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
  // Return a superset for custom narrow phases (3D, varying radii, motion).
  // Every centre lives in exactly one cell. The caller owns the scratch list.
  function candidates(start: Point, end: Point, extra: number, result: number[]) {
    result.length = 0;
    visitSweep(buckets, cell, maxRadius + extra, start, end, bucket => {
      if (bucket) for (const item of bucket) result.push(item.id);
    });
  }
  function collisionView() {
    const cells = Array.from(buckets.values(), (bucket) => {
      const x = cell(bucket[0].x) * cellSize;
      const y = cell(bucket[0].y) * cellSize;
      return Object.freeze({ x, y, count: bucket.length });
    });
    const candidates = Array.from({ length: visitedCount }, (_, i) => {
      const { x, y, id } = visited[i]!;
      return Object.freeze({ x, y, id });
    });
    return Object.freeze({ cellSize, cells: Object.freeze(cells), candidates: Object.freeze(candidates) });
  }
  return Object.freeze({ add, begin, update, end, first, candidates, clear, collisionView });
}
