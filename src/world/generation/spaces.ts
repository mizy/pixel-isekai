import { createWalkingRoutes } from '../navigation/walking';
import { TILE } from '../../data';
import { tileCollision } from '../collision/tiles';
import { connectedTiles } from '../navigation/reachability';
import { createEntityFrame, type WorldEntity } from '../simulation/entities';

type Cell = readonly [number, number];
type Point = Readonly<{ x: number; y: number }>;
type Placement = Readonly<{
  id: string;
  asset: string;
  x: number;
  y: number;
  w: number;
  h: number;
  entry?: Cell;
}>;
export type SpacePlan = Readonly<{
  id: string;
  w: number;
  h: number;
  rows: readonly string[];
  start: Cell;
  placed: readonly Placement[];
  residents?: readonly Readonly<{ id: string; home: string; work?: string }>[];
  stream?: readonly Readonly<{ x: number; y: number; mask: number; bridge: boolean }>[];
}>;
export type SpaceGate = Readonly<{ at: Cell; to: string; landing: Cell }>;
const center = ([x, y]: Cell) => Object.freeze({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });
const validId = (v: string) => typeof v === 'string' && !!v.trim() && !v.includes('/');
const sides = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

// NESW bits, including neighbors supplied by the adjacent partition.
export function terrainMask(x: number, y: number, joins: (x: number, y: number) => boolean) {
  return sides.reduce<number>((mask, [dx, dy], i) => mask | (joins(x + dx, y + dy) ? 1 << i : 0), 0);
}

export function createWorldSpace(plan: SpacePlan, gates: readonly SpaceGate[] = []) {
  const { id, w, h, start } = plan;
  if (
    !validId(id) ||
    ![w, h].every((v) => Number.isSafeInteger(v) && v > 0 && v <= 1024) ||
    plan.rows.length !== h ||
    plan.rows.some((r) => typeof r !== 'string' || r.length !== w || /[^.#=D]/.test(r))
  )
    throw new Error('Invalid space ' + id);
  const rows = Object.freeze([...plan.rows]);
  const placed = Object.freeze(
    plan.placed.map(({ id, asset, x, y, w, h, entry }) =>
      Object.freeze({
        id,
        asset,
        x,
        y,
        w,
        h,
        entry: entry && Object.freeze([entry[0], entry[1]] as const),
      }),
    ),
  );
  const inside = (x: number, y: number) =>
    Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < w && y < h;
  const width = w * TILE,
    height = h * TILE;
  const solid = Uint8Array.from(rows.join('').split(''), (ch) => Number(ch === '#'));
  const collision = tileCollision(solid, width, height);
  const entry = center(start);
  if (!inside(...start) || collision.circleBlocked(entry.x, entry.y, 5)) throw new Error('Blocked start ' + id);
  const groups = connectedTiles(solid, w);
  const group = groups[start[1] * w + start[0]];
  const reachable = (x: number, y: number) => inside(x, y) && groups[y * w + x] === group;
  const portals = new Map<number, Readonly<{ space: string; x: number; y: number }>>();
  for (const {
    at: [x, y],
    to,
    landing,
  } of gates) {
    if (
      !validId(to) ||
      !reachable(x, y) ||
      portals.has(y * w + x) ||
      landing.length !== 2 ||
      !landing.every((n) => Number.isSafeInteger(n) && n >= 0 && n < 1024)
    )
      throw new Error('Invalid portal ' + id);
    portals.set(y * w + x, Object.freeze({ space: to, ...center(landing) }));
  }
  function destination(p: Point) {
    const x = Math.floor(p.x / TILE),
      y = Math.floor(p.y / TILE);
    return inside(x, y) ? portals.get(y * w + x) : undefined;
  }
  const entities: WorldEntity[] = [];
  const footprints = new Set<number>();
  for (const p of placed) {
    if (
      !validId(p.id) ||
      !validId(p.asset) ||
      !inside(p.x, p.y) ||
      !inside(p.x + p.w - 1, p.y + p.h - 1) ||
      p.w < 1 ||
      p.h < 1
    )
      throw new Error('Invalid placement ' + p.id);
    for (let j = p.y; j < p.y + p.h; j++)
      for (let i = p.x; i < p.x + p.w; i++) {
        if (footprints.has(j * w + i)) throw new Error('Overlapping placement ' + p.id);
        footprints.add(j * w + i);
      }
    if (p.entry && (!reachable(...p.entry) || rows[p.entry[1]][p.entry[0]] !== 'D'))
      throw new Error('Blocked door ' + p.id);
    entities.push({
      space: id,
      id: id + '/' + p.id,
      x: (p.x + p.w / 2) * TILE,
      y: (p.y + p.h) * TILE,
      traits: {
        asset: p.asset,
        width: p.w * TILE,
        height: p.h * TILE,
        enterable: !!p.entry,
        ...(p.entry ? { doorX: center(p.entry).x, doorY: center(p.entry).y } : {}),
      },
    });
  }
  const houses = new Map(placed.filter((p) => p.entry).map((p) => [p.id, p.entry!]));
  for (const resident of plan.residents ?? []) {
    const { id: key, home, work } = resident;
    const door = houses.get(home);
    if (!validId(key) || !door || (work !== undefined && !houses.has(work)))
      throw new Error('Invalid resident ' + key);
    entities.push({
      id: id + '/resident/' + key,
      space: id,
      ...center(door),
      traits: { resident: true, mobile: true, identity: key },
      links: { home: id + '/' + home, ...(work === undefined ? {} : { work: id + '/' + work }) },
    });
  }
  const frame = createEntityFrame(0, entities);
  const layers = Object.freeze(frame.rows.filter((row) => row.traits.asset).sort((a, b) => a.y - b.y));
  function paintOrder(feetY: number) {
    if (!Number.isFinite(feetY)) throw new RangeError('Invalid feet');
    const split = layers.findIndex((entity) => entity.y > feetY);
    return Object.freeze({
      behind: split < 0 ? layers : Object.freeze(layers.slice(0, split)),
      front: Object.freeze(split < 0 ? [] : layers.slice(split)),
    });
  }
  const water = new Map<number, number>();
  for (const { x, y, mask, bridge } of plan.stream ?? []) {
    if (
      !inside(x, y) ||
      water.has(y * w + x) ||
      !Number.isInteger(mask) ||
      mask < 1 ||
      mask > 15 ||
      (bridge ? rows[y][x] !== '=' : rows[y][x] !== '#')
    )
      throw new Error('Invalid stream ' + id);
    water.set(y * w + x, mask);
  }
  for (const [i, mask] of water) {
    const x = i % w,
      y = Math.floor(i / w);
    for (const [bit, [dx, dy]] of sides.entries()) {
      const a = x + dx,
        b = y + dy;
      if (inside(a, b) && !footprints.has(b * w + a) && Boolean(mask & (1 << bit)) !== water.has(b * w + a))
        throw new Error('Broken stream ' + id);
    }
  }
  function terrain(x: number, y: number) {
    if (!inside(x, y)) return;
    const road = (i: number, j: number) => inside(i, j) && '=D'.includes(rows[j][i]);
    const ridge = (i: number, j: number) =>
      inside(i, j) && rows[j][i] === '#' && !water.has(j * w + i) && !footprints.has(j * w + i);
    return Object.freeze({
      road: road(x, y) ? terrainMask(x, y, road) : 0,
      water: water.get(y * w + x) ?? 0,
      ridge: ridge(x, y) ? terrainMask(x, y, ridge) : 0,
    });
  }
  function move(from: Point, dx: number, dy: number, radius = 5) {
    if (
      ![from.x, from.y, dx, dy, radius].every(Number.isFinite) ||
      radius <= 0 ||
      radius >= TILE / 2 ||
      collision.circleBlocked(from.x, from.y, radius) ||
      Math.max(Math.abs(dx), Math.abs(dy)) > Math.max(width, height)
    )
      throw new RangeError('Invalid movement');
    const point = { x: from.x, y: from.y };
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (TILE / 4));
    for (let i = 0; i < steps; i++) collision.moveWithCollision(point, dx / steps, dy / steps, radius);
    return Object.freeze(point);
  }
  return Object.freeze({
    id,
    w,
    h,
    rows,
    placed,
    width,
    height,
    entry,
    frame,
    paintOrder,
    reachable,
    waypoint: createWalkingRoutes(w, h, reachable),
    destination,
    terrain,
    move,
    circleBlocked: collision.circleBlocked,
    walkable: groups.reduce((n, g) => n + Number(g === group), 0),
  });
}
