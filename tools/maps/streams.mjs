import { terrainMask } from './runtime.mjs';
// Expand authored orthogonal runs. Only a two-cell straight road crossing gets a deck.
function expand(points, grid) {
  const h = grid.length,
    w = grid[0].length;
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    points.length > 128 ||
    !points.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every(Number.isInteger) &&
        p[0] >= 0 &&
        p[0] < w &&
        p[1] >= 0 &&
        p[1] < h,
    )
  )
    throw Error('河道坐标无效');
  let [x, y] = points[0];
  const cells = new Set(),
    route = [];
  const put = () => {
    if (cells.has(x + ',' + y)) throw Error('河道折返 ' + [x, y]);
    cells.add(x + ',' + y);
    route.push([x, y]);
  };
  put();
  for (const [a, b] of points.slice(1)) {
    if ((a === x) === (b === y)) throw Error('河道需要正交线段 ' + [a, b]);
    while (x !== a || y !== b) {
      x += Math.sign(a - x);
      y += Math.sign(b - y);
      put();
    }
  }
  return { route, cells };
}
export function reserveStream(points, grid, road) {
  const { route, cells } = expand(points, grid),
    h = grid.length;
  const has = (i, j) => cells.has(i + ',' + j);
  return route.map(([i, j], n) => {
    const mask = terrainMask(i, j, has);
    if (![1, 2, 4, 8, 3, 5, 6, 9, 10, 12].includes(mask)) throw Error('河道相邻分叉 ' + [i, j]);
    const bridge = j === road || j === road + 1;
    if (bridge && mask !== 5) throw Error('道路交叉处必须直穿 ' + [i, j]);
    if (!bridge) grid[j][i] = '#';
    return { x: i, y: j, mask: mask | (n === 0 ? 1 : 0) | (j === h - 1 ? 4 : 0), bridge };
  });
}

export function reservePaths(paths, grid, stream) {
  if (!Array.isArray(paths) || paths.length > 128) throw Error('无效道路');
  const water = new Set(stream?.map((p) => p.x + ',' + p.y));
  const network = new Set();
  for (const line of paths)
    for (const [x, y] of expand(line, grid).route) {
      if (water.has(x + ',' + y)) throw Error('支路不可覆盖水道');
      if (grid[y][x] !== '=') network.add(x + ',' + y);
      grid[y][x] = '=';
    }
  const reached = new Set();
  const queue = [];
  grid.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (ch === '=' && !network.has(x + ',' + y)) queue.push([x, y]);
    }),
  );
  for (const [x, y] of queue) {
    if (grid[y]?.[x] !== '=' || reached.has(x + ',' + y)) continue;
    reached.add(x + ',' + y);
    queue.push([x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]);
  }
  for (const cell of network) if (!reached.has(cell)) throw Error('支路未连接主路 ' + cell);
}

export function checkRanges(ranges, placed, assets) {
  if (!Array.isArray(ranges)) throw Error('山脉定义无效');
  const terrain = new Set(assets.filter((a) => a.use === 'terrain' && !a.walkable).map((a) => a.id));
  for (const chain of ranges) {
    if (!Array.isArray(chain) || chain.length < 2 || new Set(chain).size !== chain.length)
      throw Error('山脉定义无效');
    let a;
    for (const id of chain) {
      const b = placed.find((p) => p.id === id);
      if (!b || !terrain.has(b.asset)) throw Error('缺少山体 ' + id);
      if (a) {
        const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (!((dx === 0 && dy > 0) || (dy === 0 && dx > 0))) throw Error('山体断开 ' + id);
      }
      a = b;
    }
  }
}
