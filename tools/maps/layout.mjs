import { connectedTiles, compileDistrict } from './runtime.mjs';
import { reserveStream, reservePaths, checkRanges } from './streams.mjs';
// Coordinates are cell origins. Roads and entrances remain free throughout packing.
function requireValue(ok, msg) {
  if (!ok) throw Error(msg);
}
const int = Number.isInteger;
const point = (p) => Array.isArray(p) && p.length === 2 && p.every(int);
function fields(obj, names) {
  requireValue(obj && typeof obj === 'object' && !Array.isArray(obj), '需要对象');
  for (const key of Object.keys(obj)) requireValue(names.includes(key), '未知字段 ' + key);
}
export function layout(request, assets) {
  fields(request, [
    'schema',
    'seed',
    'width',
    'height',
    'road',
    'outside',
    'stream',
    'paths',
    'ranges',
    'residents',
  ]);
  const { width, height, road, seed, outside } = request;
  requireValue(
    request.schema === 1 && Number.isSafeInteger(seed) && int(road) && road > 0 && road < height - 1,
    '无效的版本、种子或道路',
  );
  let state = seed >>> 0;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const rooms = [];
  function space(id, size, items, inside) {
    const max = inside ? 32 : 96;
    requireValue(point(size) && size.every((v) => v >= 5 && v <= max), id + ' 尺寸越界');
    requireValue(Array.isArray(items) && items.length <= 128, id + ' 清单无效');
    const [w, h] = size,
      mid = Math.floor(w / 2);
    const grid = Array.from({ length: h }, (_, y) =>
      Array.from({ length: w }, (_, x) =>
        inside
          ? y === h - 1 && x === mid
            ? 'D'
            : x === 0 || x === w - 1 || y === 0 || y === h - 1
              ? '#'
              : '.'
          : y === road || y === road + 1
            ? '='
            : '.',
      ),
    );
    const stream = !inside && request.stream !== undefined ? reserveStream(request.stream, grid, road) : undefined;
    if (!inside && request.paths) reservePaths(request.paths, grid, stream);
    const start = inside ? [mid, h - 1] : [0, road];
    const adjacent = (x, y) => [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ];
    function reachable() {
      const groups = connectedTiles(
        Uint8Array.from(grid.flat(), (ch) => Number(ch === '#')),
        w,
      );
      const group = groups[start[1] * w + start[0]],
        seen = new Set();
      if (group)
        groups.forEach((v, i) => {
          if (v === group) seen.add(i);
        });
      return seen;
    }
    const placed = [],
      ids = new Set();
    const orders = items
      .map((raw, i) => {
        const item = typeof raw === 'string' ? { type: raw } : raw;
        fields(item, ['type', 'variant', 'at', 'id', 'near', 'room']);
        const { type, variant, at, near, room, id: key = 'item-' + i } = item;
        const choices = assets.filter((a) => a.type === type && (variant === undefined || variant === a.variant));
        requireValue(choices.length, '未知资产 ' + type);
        const asset = choices[Math.floor(random() * choices.length)];
        requireValue(
          typeof key === 'string' && /^[a-z][a-z0-9-]{0,35}$/.test(key) && !ids.has(key) && key !== 'street',
          '实例编号重复或非法 ' + key,
        );
        ids.add(key);
        requireValue(at === undefined || point(at), key + ' 坐标错误');
        requireValue(inside ? ['room', 'both'].includes(asset.use) : asset.use !== 'room', key + ' 场景用途不符');
        requireValue(
          asset.use === 'house' ? !!room : room === undefined,
          key + ' 建筑必须绑定独立房间，其他物件不可绑定',
        );
        return { asset, key, at, near, room, priority: (at ? 0 : 4) + (room ? 0 : near === undefined ? 1 : 2) };
      })
      .sort(
        (a, b) =>
          a.priority - b.priority ||
          (inside && !a.at && !a.near ? b.asset.w * b.asset.h - a.asset.w * a.asset.h : 0),
      );
    for (const { asset: a, key, at, near, room } of orders) {
      const target = placed.find((p) => p.id === near);
      requireValue(near === undefined || target, key + ' 找不到已放置目标 ' + near);
      function fits(x, y) {
        if (placed.some((p) => p.x < x + a.w && x < p.x + p.w && p.y < y + a.h && y < p.y + p.h)) return false;
        if (x < 0 || y < 0 || x + a.w > w || y + a.h > h) return false;
        for (let j = y; j < y + a.h; j++) for (let i = x; i < x + a.w; i++) if (grid[j][i] !== '.') return false;
        if (room) {
          const dx = x + a.door[0],
            dy = y + a.door[1];
          if (dy >= road) return false;
          for (let j = dy; j < road; j++) if (grid[j][dx] !== '.') return false;
        }
        return true;
      }
      function occupy(x, y, ch) {
        if (a.walkable) return;
        for (let j = y; j < y + a.h; j++) {
          if (a.passage) {
            grid[j].fill(ch, x, x + a.passage[0]);
            grid[j].fill(ch, x + a.passage[1], x + a.w);
          } else grid[j].fill(ch, x, x + a.w);
        }
      }
      let pos = at;
      const options = [];
      if (!at)
        for (let y = 0; y <= h - a.h; y++)
          for (let x = 0; x <= w - a.w; x++) {
            if (!fits(x, y)) continue;
            let score = random() * (target ? 0.4 : 1.8);
            if (target && !inside && target.y < road !== y < road) score += w + h;
            if (target)
              score +=
                Math.abs(target.x + target.w / 2 - x - a.w / 2) + Math.abs(target.y + target.h - y - a.h / 2);
            else if (room) score += road - y - a.h;
            else if (inside) score += Math.min(x - 1, y - 1, w - 1 - x - a.w, h - 1 - y - a.h);
            options.push({ score, x, y });
          }
      if (!at) {
        const remaining =
          reachable().size - (a.walkable ? 0 : (a.w - (a.passage ? a.passage[1] - a.passage[0] : 0)) * a.h);
        for (const { x, y } of options.sort((l, r) => l.score - r.score)) {
          occupy(x, y, '#');
          const ok = reachable().size === remaining;
          occupy(x, y, '.');
          if (ok) {
            pos = [x, y];
            break;
          }
        }
      }
      requireValue(pos && fits(...pos), id + '/' + key + ' 越界、重叠、堵路或无可用位置 ' + (at ?? ''));
      const [x, y] = pos;
      occupy(x, y, '#');
      const p = { id: key, asset: a.id, label: a.label, x, y, w: a.w, h: a.h };
      if (room) {
        fields(room, ['size', 'items']);
        const dx = x + a.door[0],
          dy = y + a.door[1];
        p.entry = [dx, dy];
        for (let j = dy; j < road; j++) grid[j][dx] = j === dy ? 'D' : '=';
        rooms.push({ ...space(key, room.size, room.items, true), label: a.label, returnTo: p.entry });
      }
      placed.push(p);
    }
    if (stream) {
      const spring = placed.find(
        (p) => p.asset === 'kit-cascade' && p.y + p.h === stream[0].y && p.x + Math.floor(p.w / 2) === stream[0].x,
      );
      if (!spring || stream.at(-1).y !== h - 1) throw Error('河道须连接瀑布中心与南侧出口');
    }
    const seen = reachable();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        requireValue(grid[y][x] === '#' || seen.has(y * w + x), id + ' 不可达 ' + [x, y]);
    if (inside)
      for (const p of placed) {
        let ok = false;
        for (let x = p.x; x < p.x + p.w; x++)
          for (let y = p.y; y < p.y + p.h; y++)
            if (adjacent(x, y).some(([i, j]) => seen.has(j * w + i))) ok = true;
        requireValue(ok, id + ' 家具无接近位置 ' + p.id);
      }
    return { id, w, h, start, placed, stream, walkable: seen.size, rows: grid.map((r) => r.join('')) };
  }
  const street = space('street', [width, height], outside, false);
  if (request.ranges) checkRanges(request.ranges, street.placed, assets);
  if (request.residents !== undefined) {
    requireValue(Array.isArray(request.residents), '无效居民清单');
    street.residents = request.residents.map((r) => {
      fields(r, ['id', 'home', 'work']);
      return { ...r };
    });
  }
  const plans = [street, ...rooms];
  compileDistrict(plans);
  return plans;
}
