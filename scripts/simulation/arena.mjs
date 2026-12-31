import { world } from './rules.mjs';
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const direction = (dx, dy) =>
  Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
export const maps = [
  'open',
  'large',
  'bridge',
  'pillars',
  'corridor',
  'world',
  'valley',
  'valley-broken',
  'dungeon',
  'studio-gallery',
  'studio-deep',
  'studio-finale',
];
export function createArena(name, region) {
  if (!maps.includes(name)) throw Error('Unknown map: ' + name);
  const room = name.startsWith('studio-') ? world.createAtelierRoom(name.slice(7)) : null;
  const query = room ?? (
    name === 'world'
      ? region
      : name === 'dungeon'
        ? world.createDungeonQuery()
        : name.startsWith('valley')
          ? world.createValleyQuery(name === 'valley')
          : null);
  const { width, height } =
    query ?? (name === 'large' ? { width: 1024, height: 640 } : { width: 512, height: 320 });
  const walls =
    {
      open: [],
      bridge: [
        [224, 0, 64, 136],
        [224, 184, 64, 136],
      ],
      pillars: [
        [174, 70, 36, 126],
        [302, 124, 36, 126],
      ],
      corridor: [
        [0, 0, 512, 128],
        [0, 192, 512, 128],
      ],
    }[name] ?? [];
  function blocked(x, y, r = 5) {
    if (x - r < 0 || y - r < 0 || x + r >= width || y + r >= height) return true;
    if (query) return query.circleBlocked(x, y, r);
    return walls.some(
      ([a, b, w, h]) => Math.hypot(Math.max(a - x, 0, x - a - w), Math.max(b - y, 0, y - b - h)) <= r,
    );
  }
  function clear(a, b, r = 0) {
    const n = Math.ceil(distance(a, b) / 3);
    for (let i = 1; i <= n; i++)
      if (blocked(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, r)) return false;
    return true;
  }
  function move(a, dx, dy, r = 5) {
    const n = Math.ceil(Math.hypot(dx, dy) / 3),
      x = a.x,
      y = a.y;
    if (room) room.moveWithCollision(a, dx, dy, r);
    else for (let i = 0; i < n; i++) {
      if (!blocked(a.x + dx / n, a.y, r)) a.x += dx / n;
      if (!blocked(a.x, a.y + dy / n, r)) a.y += dy / n;
    }
    const d = distance(a, { x, y });
    if (a.stats && d > 0.001) {
      a.moving = true;
      a.dir = direction(dx, dy);
      a.animT += d / 18;
      a.stats.distance += d;
    }
    return d;
  }
  // Local navigation for arena obstacles. No terrain edits, no global path cache.
  function waypoint(a, b, tick) {
    if (clear(a, b, 5)) return b;
    if (a.meta.route?.until > tick && distance(a, a.meta.route) > 2 && a.meta.route.id === b.id)
      return a.meta.route;
    const queue = [a],
      visited = new Set(),
      step = 12;
    let best = a;
    for (let i = 0; i < queue.length && i < 1800; i++) {
      const p = queue[i];
      if (distance(p, b) < distance(best, b)) best = p;
      if (distance(p, b) < 125 && clear(p, b, 5)) {
        best = p;
        break;
      }
      for (const [dx, dy] of [
        [step, 0],
        [-step, 0],
        [0, step],
        [0, -step],
      ]) {
        const q = { x: p.x + dx, y: p.y + dy, prev: p },
          k = Math.round(q.y) * width + Math.round(q.x);
        if (visited.has(k) || !clear(p, q, 5)) continue;
        visited.add(k);
        queue.push(q);
      }
    }
    while (best !== a && !clear(a, best, 5)) best = best.prev;
    a.meta.route = { id: b.id, x: best.x, y: best.y, until: tick + 40 };
    return a.meta.route;
  }
  function spot(x, y, actors, exact = false, placement) {
    const free = (x, y) =>
      !blocked(x, y, 6) && actors.every((a) => a.dead || (a.x - x) ** 2 + (a.y - y) ** 2 >= 144);
    if (free(x, y)) return { x, y };
    // During initial deployment the roster only grows. Earlier failed candidates stay occupied.
    const key = x + ',' + y;
    const cursor = placement?.get(key);
    if (!exact)
      for (let r = cursor?.r ?? 14; r < 420; r += 14)
        for (let i = cursor?.r === r ? cursor.i : 0; i < r / 2; i++) {
          const u = x + Math.round(r * Math.cos((4 * Math.PI * i) / r)),
            v = y + Math.round(r * Math.sin((4 * Math.PI * i) / r));
          if (free(u, v)) { placement?.set(key, {r,i:i+1}); return { x: u, y: v }; }
        }
    throw Error('Illegal spawn ' + x + ',' + y);
  }
  function snapshot() {
    const cells = [];
    if (query)
      for (let y = 8; y < height; y += 16) {
        let row = '';
        for (let x = 8; x < width; x += 16) row += blocked(x, y, 1) ? '#' : '.';
        cells.push(row);
      }
    return { name, width, height, walls, cells };
  }
  const origin = query?.entry ?? query?.bossSpawn ?? query?.playerSpawn ?? { x: width / 2, y: height / 2 };
  return { width, height, studio: room?.key, blocked, clear, move, waypoint, spot, snapshot, origin };
}
