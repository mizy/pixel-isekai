import { hitTimers } from '../status/timers';
import type { residentIntent } from './intent';
import { facing } from '../appearance/facing';
import { createRowPool, type CpuArena } from '../../memory';
import { isGardener } from './garden';
import { TILE, type Npc } from '../../data';
import type { Position } from '../movement/step';
import { npcDestination, npcStride, npcTurn, type NpcRoute } from './routine';

type Spawn = Readonly<
  Pick<Npc, 'id' | 'name' | 'sprite' | 'portrait' | 'wander' | 'range' | 'speed'> & { tx: number; tz: number }
>;
type Random = Readonly<{ effects(): number; behavior(): number }>;
type Resident = Npc & {
  clipSeconds: number;
  motion?: Readonly<{ id: string; duration: number }>;
};
type Navigation = Readonly<{
  routes: Readonly<Record<string, NpcRoute | undefined>>;
  sample(): number;
  blocked(fromX: number, fromY: number, x: number, y: number, radius: number): boolean;
  move(point: { x: number; y: number }, dx: number, dy: number, radius: number): void;
}>;

function spawn(s: Spawn, rng: Random): Resident {
  const x = s.tx * TILE + 8;
  const y = s.tz * TILE + 8;
  return {
    id: s.id,
    name: s.name,
    sprite: s.sprite,
    portrait: s.portrait,
    clipSeconds: 0,
    x,
    y,
    homeX: x,
    homeY: y,
    targetX: x,
    targetY: y,
    dir: 'down',
    moving: false,
    animT: rng.effects() * 3,
    attackT: 0,
    castT: 0,
    hurtT: 0,
    flashT: 0,
    phase: rng.effects() * 4,
    waitT: rng.behavior() * 2.5,
    wander: s.wander,
    range: s.range,
    speed: s.speed,
  };
}

// Stable identity for dialogue and interaction getters. Only this module retains the writable record.
function viewOf(row: Resident): Readonly<Npc> {
  const { clipSeconds: _, motion: _motion, ...view } = row;
  const keys = Object.keys(view) as (keyof Npc)[];
  keys.push('routeIndex');
  Object.defineProperty(view, 'moveAngle', { get: () => row.moving ? row.moveAngle : undefined });
  for (const key of keys) {
    Object.defineProperty(view, key, { enumerable: true, get: () => row[key] });
  }
  Object.defineProperty(view, 'customClip', {
    get: () => row.motion && Object.freeze({ id: row.motion.id, seconds: row.clipSeconds }),
  });
  return Object.freeze(view);
}

const columns = [
  'x',
  'y',
  'homeX',
  'homeY',
  'targetX',
  'targetY',
  'waitT',
  'animT',
  'attackT',
  'castT',
  'hurtT',
  'flashT',
  'phase',
  'range',
  'speed',
  'clipSeconds',
] as const;

export function createResidents(arena: CpuArena, capacity: number, preview = false) {
  const generation = arena.generation();
  const pool = createRowPool<(typeof columns)[number], Resident>(arena, capacity, columns);
  const current = () => !disposed && arena.generation() === generation;
  let rows = new Map<Readonly<Npc>, Resident>();
  let disposed = false;

  function reset(spawns: readonly Spawn[], rng: Random) {
    if (!current()) throw new Error('Residents disposed');
    if (spawns.length > capacity) throw new RangeError('Resident capacity exceeded');
    const previous = rows;
    const next = new Map<Readonly<Npc>, Resident>();
    for (const s of spawns) {
      const row = spawn(s, rng);
      next.set(viewOf(row), row);
    }
    if (!current() || previous !== rows) throw new Error('Residents replaced during reset');
    pool.sync([...next.values()]);
    for (const old of previous.values()) old.motion = undefined;
    rows = next;
    return Object.freeze([...rows.keys()]);
  }

  // The cancellation handle belongs to exactly this invocation, even for
  // two successive gestures bearing the same name. No gesture changes AI.
  function playMotion(n: Readonly<Npc>, id: string, durationSeconds?: number) {
    const row = rows.get(n);
    if (!current() || !row || typeof id !== 'string' || !/^[\p{L}\p{N}_-]+$/u.test(id)) return;
    if (durationSeconds !== undefined && (!Number.isFinite(durationSeconds) || durationSeconds <= 0)) return;
    const motion = { id, duration: durationSeconds ?? Infinity };
    row.motion = motion;
    row.clipSeconds = 0;
    return () => {
      if (!current() || rows.get(n) !== row || row.motion !== motion) return false;
      row.motion = undefined;
      return true;
    };
  }

  function destination(n: Readonly<Npc>, hours: number, nav: Navigation, from: Position = n) {
    // Stop retries immediately if a navigation callback replaced this run.
    return npcDestination(
      n,
      nav.routes[n.id],
      hours,
      nav.sample,
      (x, y, r) => nav.blocked(from.x, from.y, x, y, r) && rows.has(n),
    );
  }

  function pick(n: Readonly<Npc>, hours: number, nav: Navigation) {
    const row = rows.get(n);
    if (!current() || !row) return false;
    const target = destination(n, hours, nav);
    if (!current() || !rows.has(n)) return false;
    Object.assign(row, target);
    return true;
  }

  function advance(n: Readonly<Npc>, player: Position, dt: number, hours: number, nav: Navigation,
    intent?:ReturnType<typeof residentIntent>['chosen']) {
    const row = rows.get(n);
    if (!current() || !row || !Number.isFinite(dt) || dt < 0) return false;
    const active = row.motion;
    if (intent && intent.action!=='routine' && intent.action!=='attend') {
      const goal=intent.target;
      const dx=(goal?.x??row.x)-row.x,dy=(goal?.y??row.y)-row.y;
      const point={x:row.x,y:row.y};
      const distance=Math.hypot(dx,dy);
      if((intent.action==='evade'||intent.action==='cover') && distance>0 && row.wander) {
        const scale=Math.min(1,dt*row.speed/distance);
        nav.move(point,dx*scale,dy*scale,4);
      }
      if(!current()||!rows.has(n)||![point.x,point.y].every(Number.isFinite)) return false;
      const moved=Math.hypot(point.x-row.x,point.y-row.y);
      row.moveAngle=Math.atan2(point.y-row.y,point.x-row.x);
      Object.assign(row,{x:point.x,y:point.y,moving:moved>0,animT:row.animT+moved/18,
        ...hitTimers(row,dt),attackT:0,castT:0});
      if(distance>0) row.dir=facing(dx,dy);
      if(active && row.motion===active) advanceMotion(row,dt);
      return true;
    }
    const { state, step, choose } = npcTurn(row, player, dt, nav.sample,!intent||intent.action==='attend');
    if (!current() || !rows.has(n)) return false;
    if (step) {
      const point = { x: row.x, y: row.y };
      nav.move(point, step.vx, step.vy, step.radius);
      const { x, y } = point;
      if (!current() || !rows.has(n) || !Number.isFinite(x) || !Number.isFinite(y)) return false;
      const stride = npcStride(step, Math.hypot(x - row.x, y - row.y), row.animT, !!nav.routes[row.id]);
      const target = stride.choose ? destination(n, hours, nav, { x, y }) : undefined;
      if (!current() || !rows.has(n)) return false;
      row.moveAngle=Math.atan2(y-row.y,x-row.x);
      Object.assign(row, state, { x, y }, target, stride.state);
    } else {
      const target = choose ? destination(n, hours, nav) : undefined;
      if (!current() || !rows.has(n)) return false;
      Object.assign(row, state, target);
    }
    if (active && row.motion === active) advanceMotion(row, dt);
    return true;
  }

  function gardenWalk(n:Readonly<Npc>, goal:Position, dt:number, move:Navigation['move']) {
    const row=rows.get(n);
    if(!current() || !row || !isGardener(n.id) || !Number.isFinite(dt) || dt<=0) return false;
    const dx=goal.x-row.x, dy=goal.y-row.y;
    const d=Math.hypot(dx,dy);
    if(!Number.isFinite(d)) return false;
    advanceMotion(row,dt);
    if(d<1) { row.moving=false; return false; }
    const point={x:row.x,y:row.y};
    const scale=Math.min(1,dt*(n.id==='vera'?30:34)/d);
    const step={vx:dx*scale,vy:dy*scale};
    move(point,step.vx,step.vy,4);
    if(!current() || !rows.has(n) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    const stride=npcStride(step,Math.hypot(point.x-row.x,point.y-row.y),row.animT,true);
    row.moveAngle=Math.atan2(point.y-row.y,point.x-row.x);
    Object.assign(row,point,stride.state,{targetX:goal.x,targetY:goal.y});
    return row.moving;
  }

  function advanceMotion(row: Resident, dt: number) {
    if (!row.motion) return;
    row.clipSeconds += dt;
    if (row.clipSeconds >= row.motion.duration) row.motion = undefined;
  }

  function advanceMotions(dt: number) {
    if (!current() || !Number.isFinite(dt) || dt < 0) return false;
    for (const row of rows.values()) advanceMotion(row, dt);
    return true;
  }

  function clearMotions() {
    if (!current()) return false;
    for (const row of rows.values()) row.motion = undefined;
    return true;
  }

  function dispose() {
    disposed = true;
    for (const row of rows.values()) row.motion = undefined;
    pool.releaseAll();
    rows.clear();
  }

  // Local art and walk-cycle captures still use the same live roster.
  function stage(view: Readonly<Npc>, x: number, y: number) {
    const row = rows.get(view);
    if (!current() || !row || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    row.x = x;
    row.y = y;
    return true;
  }
  function direct(view: Readonly<Npc>, x: number, y: number, restart = false) {
    const row = rows.get(view);
    if (!current() || !row || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    row.targetX = x;
    row.targetY = y;
    row.waitT = 0;
    if (restart) row.animT = 0;
    return true;
  }
  const capture = preview ? Object.freeze({ stage, direct }) : undefined;
  return Object.freeze({ reset, pick, advance, gardenWalk, playMotion, advanceMotions, clearMotions, dispose, capture });
}
