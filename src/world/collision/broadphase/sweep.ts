import type { Point } from '../narrowphase/contact';

// 目标仅按中心入格，扫掠范围需外扩最大半径。超大范围直接遍历已占用格。
export function visitSweep<T>(
  buckets: ReadonlyMap<string, readonly T[]>,
  cell: (coordinate: number) => number,
  maxRadius: number,
  start: Point,
  end: Point,
  visit: (bucket?: readonly T[]) => void,
) {
  const left = cell(Math.min(start.x, end.x) - maxRadius),
    right = cell(Math.max(start.x, end.x) + maxRadius);
  const top = cell(Math.min(start.y, end.y) - maxRadius),
    bottom = cell(Math.max(start.y, end.y) + maxRadius);
  if (
    ![left, right, top, bottom].every(Number.isSafeInteger) ||
    (right - left + 1) * (bottom - top + 1) > buckets.size
  ) {
    for (const bucket of buckets.values()) visit(bucket);
  } else {
    for (let x = left; x <= right; x++) for (let y = top; y <= bottom; y++) visit(buckets.get(x + ',' + y));
  }
}
