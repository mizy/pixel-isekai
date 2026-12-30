import { GROUND_DRAG, TILE, type TileKind } from '../../data';
import { contactTime, type Point } from '../collision/narrowphase/contact';
import { createTargetGrid } from '../spatial/grid/targets';
import { clearBodyPath, type BallisticBody, type Solid } from './ballistics';
import type { Components, EntityId } from './components';

export type Ground = (tileX: number, tileY: number) => TileKind;

// A tile boundary can run through a body's footprint. Sample the same centre
// and four supports used for solid terrain. Never turn blocked water into land.
function support(body: BallisticBody, ground?: Ground) {
  if (!ground) return { drag: GROUND_DRAG.dirt, water: false };
  const { x, y, radius: r } = body;
  const tile = (x: number, y: number) => ground(Math.floor(x / TILE), Math.floor(y / TILE));
  const samples = [tile(x, y), tile(x - r, y), tile(x + r, y), tile(x, y - r), tile(x, y + r)];
  return {
    drag: samples.reduce((sum, k) => sum + GROUND_DRAG[k], 0) / samples.length,
    water: samples.includes('water'),
  };
}

type Path = { from: BallisticBody; dx: number; dy: number };

// Cover stays grounded. It is never a portable stone and never acquires a
// character hit box, so sliding it cannot invent damage or change navigation.
export function createSliding<A>(
  c: Components<A>,
  dt: number,
  ground: Ground | undefined,
  publish: (ref: EntityId, event: 'rest' | 'impulse') => void,
  wet: (ref: EntityId) => void,
) {
  const paths = new Map<EntityId, Path>();
  const grid = createTargetGrid(32);
  const neighbors: number[] = [];

  function push(ref: EntityId, x: number, y: number) {
    const i = c.slot(ref);
    if (i < 0 || !c.template(i).slide || c.effects.get(i)?.frozen || !(x || y)) return false;
    const b = c.body(i);
    const vx = b.vx + x / b.mass;
    const vy = b.vy + y / b.mass;
    const speed = Math.hypot(vx, vy);
    if (!Number.isFinite(speed)) return false;
    // A single contact cannot tunnel through a tile in one tick.
    const scale = speed > 180 ? 180 / speed : 1;
    c.move(i, { ...b, vx: vx * scale, vy: vy * scale });
    if (speed > 0) c.sliding.add(i);
    else c.sliding.delete(i);
    publish(ref, speed > 0 ? 'impulse' : 'rest');
    return true;
  }

  function stop(i: number) {
    if (!c.sliding.delete(i)) return;
    c.move(i, { ...c.body(i), vx: 0, vy: 0 });
    publish(c.ref(i), 'rest');
  }

  function travel(i: number, from: BallisticBody, end: Point, blocked: Solid) {
    const { radius } = from;
    let limit = 1;
    grid.candidates(from, end, radius, neighbors);
    for (const j of neighbors) {
      if (j === i) continue;
      const b = c.body(j);
      // A contact can separate or slide tangentially without sticking.
      if ((end.x - from.x) * (b.x - from.x) + (end.y - from.y) * (b.y - from.y) <= 0) continue;
      limit = Math.min(limit, contactTime(from, end, b, radius + b.radius));
    }
    const point = (t: number) => ({ x: from.x + (end.x - from.x) * t, y: from.y + (end.y - from.y) * t });
    if (clearBodyPath(from, point(limit), blocked, radius)) return limit;
    let inside = 0;
    for (let k = 0; k < 12; k++) {
      const mid = (inside + limit) / 2;
      if (clearBodyPath(from, point(mid), blocked, radius)) inside = mid;
      else limit = mid;
    }
    return inside;
  }

  function step(blocked: Solid) {
    paths.clear();
    if (!c.sliding.size) return;
    const movers = Array.from(c.sliding, (i) => c.ref(i)).sort((a, b) => a.id - b.id);
    grid.begin();
    c.each((i) => {
      if (c.template(i).portable) return;
      const b = c.body(i);
      grid.update(i, b.x, b.y, b.radius);
    });
    grid.end();
    // Settle in stable entity order. Publish only after all positions are
    // committed: an observer can remove a body or tear down the whole scene.
    const landed: EntityId[] = [],
      splashes: EntityId[] = [];
    for (const ref of movers) {
      const i = c.slot(ref);
      const b = c.body(i);
      const floor = support(b, ground);
      const speed = Math.hypot(b.vx, b.vy);
      const drag = floor.drag * (c.effects.get(i)?.wet || floor.water ? 0.6 : 1);
      const elapsed = Math.min(dt, speed / drag);
      const duration = elapsed * (1 - (drag * elapsed) / (2 * speed));
      const end = { x: b.x + b.vx * duration, y: b.y + b.vy * duration };
      const t = travel(i, b, end, blocked);
      const dx = (end.x - b.x) * t,
        dy = (end.y - b.y) * t;
      const scale = t < 1 ? 0 : Math.max(0, 1 - (drag * dt) / speed);
      const next = { ...b, x: b.x + dx, y: b.y + dy, vx: scale ? b.vx * scale : 0, vy: scale ? b.vy * scale : 0 };
      c.move(i, next);
      grid.update(i, next.x, next.y, b.radius);
      paths.set(ref, { from: b, dx, dy });
      if (!c.effects.get(i)?.wet && (floor.water || support(next, ground).water)) splashes.push(ref);
      if (!scale) {
        c.sliding.delete(i);
        landed.push(ref);
      }
    }
    for (const ref of splashes) wet(ref);
    for (const ref of landed) {
      const i = c.slot(ref);
      if (i >= 0 && !c.sliding.has(i)) publish(ref, 'rest');
    }
  }
  function dispose() {
    grid.clear();
    paths.clear();
    neighbors.length = 0;
  }
  return { push, step, stop, path: (ref: EntityId) => paths.get(ref), dispose };
}
