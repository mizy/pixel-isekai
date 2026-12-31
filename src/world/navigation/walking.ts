import { TILE } from '../../data';
type Point = Readonly<{ x: number; y: number }>;

// Reverse distance fields are shared by all walkers approaching the same doorway.
export function createWalkingRoutes(w: number, h: number, open: (x: number, y: number) => boolean) {
  const cache = new Map<number, Int32Array>();
  const index = (p: Point) => {
    const x = Math.floor(p.x / TILE),
      y = Math.floor(p.y / TILE);
    return open(x, y) ? y * w + x : -1;
  };
  function center(i: number) {
    return Object.freeze({ x: ((i % w) + 0.5) * TILE, y: (Math.floor(i / w) + 0.5) * TILE });
  }
  function routes(goal: number) {
    const found = cache.get(goal);
    if (found) return found;
    const path = new Int32Array(w * h).fill(-1);
    const queue = new Int32Array(w * h);
    let end = 1;
    queue[0] = goal;
    path[goal] = goal;
    function add(x: number, y: number, parent: number) {
      const next = y * w + x;
      if (open(x, y) && path[next] === -1) {
        path[next] = parent;
        queue[end++] = next;
      }
    }
    for (let k = 0; k < end; k++) {
      const i = queue[k],
        x = i % w,
        y = Math.floor(i / w);
      add(x - 1, y, i);
      add(x + 1, y, i);
      add(x, y - 1, i);
      add(x, y + 1, i);
    }
    if (cache.size >= Math.max(1, Math.min(16, Math.floor(1048576 / (w * h)))))
      cache.delete(cache.keys().next().value!);
    cache.set(goal, path);
    return path;
  }
  return (from: Point, to: Point) => {
    const a = index(from),
      b = index(to);
    if (a < 0 || b < 0) return;
    if (a === b) return Object.freeze({ x: to.x, y: to.y });
    const next = routes(b)[a];
    if (next < 0) return;
    const here = center(a),
      there = center(next);
    if ((here.x === there.x && from.x !== here.x) || (here.y === there.y && from.y !== here.y)) return here;
    return there;
  };
}
