import { facing } from '../appearance/facing';
import { DIR_VEC, type Dir } from '../../data';
import { createRowPool, type CpuArena } from '../../memory';
import type { WalkingModifiers } from '../attributes/speed';
import { playerStep, playerStride, type Position } from '../movement/step';
import { playerTimers, remaining } from '../status/timers';

const columns = [
  'x', 'y', 'animT', 'invulnT', 'barrierT', 'attackT', 'castT', 'recoverT', 'hurtT', 'flashT',
  'comboT', 'comboNext', 'starlightT', 'starlightCharges', 'attackStage', 'attackDur', 'attackHitAt',
  'attackElapsed', 'heading',
] as const;
type Column = typeof columns[number];
type Row = Record<Column, number> & { moving: boolean; dir: Dir; attackHitDone: boolean };
export type PlayerMotion = Readonly<Row>;
export const PLAYER_MOTION_FIELDS = Object.freeze([...columns, 'moving', 'dir', 'attackHitDone'] as const);

type Collision = {
  moveWithCollision(point: { x: number; y: number }, dx: number, dy: number, radius: number): void;
};
type Impact = Readonly<{ invulnT: number } & (
  { hurtT: number; flashT: number } | { barrierT: number } | { starlightT: number; starlightCharges: number }
)>;

const duration = (n: number) => Number.isFinite(n) && n >= 0;
const validDir = (value: unknown): value is Dir =>
  value === 'down' || value === 'up' || value === 'left' || value === 'right';

export function createPlayerMotion(arena: CpuArena) {
  const pool = createRowPool<Column, Row>(arena, 1, columns);
  let disposed = false;

  function reset({ x, y }: Position) {
    if (disposed || !Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Invalid motion reset');
    pool.releaseAll();
    const row = pool.attach({
      x, y, heading: Math.PI / 2, dir: 'down', moving: false, animT: 0, attackT: 0, castT: 0, hurtT: 0, flashT: 0,
      invulnT: 0, barrierT: 0, attackStage: 0, attackHitDone: true, attackDur: 0, attackHitAt: 0,
      attackElapsed: 0, comboNext: 0, comboT: 0, starlightT: 0, starlightCharges: 0, recoverT: 0,
    });
    const active = () => pool.has(row);
    function read<K extends keyof Row>(key: K): Row[K] {
      if (!active() || !PLAYER_MOTION_FIELDS.includes(key)) throw new Error('Expired motion or invalid field');
      return row[key];
    }
    function stop() {
      if (!active()) return false;
      row.moving = false;
      return true;
    }
    function face(input: Dir | Position) {
      if (!active()) return false;
      if (validDir(input)) {
        row.dir = input;
        row.heading = Math.atan2(DIR_VEC[input][1], DIR_VEC[input][0]);
      } else {
        if (!input || !Number.isFinite(input.x) || !Number.isFinite(input.y) || (!input.x && !input.y)) return false;
        row.dir = facing(input.x, input.y);
        row.heading = Math.atan2(input.y, input.x);
      }
      return true;
    }
    function relocate({ x, y }: Position) {
      if (!active() || !Number.isFinite(x) || !Number.isFinite(y)) return false;
      row.x = x;
      row.y = y;
      return true;
    }
    function teleport(to: Position) {
      return relocate(to) && stop();
    }
    function respawn(to: Position, dir: Dir = 'down') {
      if (!validDir(dir) || !teleport(to)) return false;
      face(dir);
      row.invulnT = 2;
      return true;
    }
    // Collision receives a scratch point only. Forced movement never advances the walk cycle.
    function resolveMove(collision: Collision, dx: number, dy: number, radius: number) {
      if (!active() || !Number.isFinite(dx) || !Number.isFinite(dy) || !duration(radius)) return null;
      const point = { x: row.x, y: row.y };
      collision.moveWithCollision(point, dx, dy, radius);
      return active() && Number.isFinite(point.x) && Number.isFinite(point.y) ? point : null;
    }
    function displace(collision: Collision, dx: number, dy: number, radius = 5) {
      const point = resolveMove(collision, dx, dy, radius);
      return point !== null && relocate(point);
    }
    function walk(collision: Collision, mx: number, my: number, mod: WalkingModifiers, dt: number) {
      if (!active() || !duration(dt) || !Number.isFinite(Math.hypot(mx, my))) return false;
      const step = playerStep(mx, my, mod, dt);
      if (!step) return stop();
      const point = resolveMove(collision, step.vx, step.vy, step.radius);
      if (!point) return false;
      const stride = playerStride(Math.hypot(point.x - row.x, point.y - row.y), row.animT, mod.sprint);
      if (!Number.isFinite(stride.animT) || !relocate(point)) return false;
      row.moving = stride.moving;
      row.animT = stride.animT;
      row.dir = step.dir;
      row.heading = Math.atan2(my, mx);
      return true;
    }
    function advanceProtection(dt: number) {
      if (!active() || !duration(dt)) return false;
      row.invulnT = remaining(row.invulnT, dt);
      return true;
    }
    function advanceTimers(dt: number) {
      if (!active()) return false;
      const next = playerTimers(row, dt);
      if (!next) return false;
      Object.assign(row, next);
      return true;
    }
    function receiveHit(hit: Impact) {
      if (!active() || !duration(hit.invulnT)) return false;
      if ('hurtT' in hit) {
        if (!duration(hit.hurtT) || !duration(hit.flashT)) return false;
        row.hurtT = hit.hurtT;
        row.flashT = hit.flashT;
      } else if ('barrierT' in hit) {
        if (!barrier(hit.barrierT)) return false;
      } else if (!starlight(hit.starlightT, hit.starlightCharges)) return false;
      row.invulnT = hit.invulnT;
      return true;
    }
    function protect(seconds: number) {
      if (!active() || !duration(seconds)) return false;
      row.invulnT = Math.max(row.invulnT, seconds);
      return true;
    }
    function starlight(seconds: number, charges: number) {
      if (!active() || !duration(seconds) || !Number.isSafeInteger(charges) || charges < 0) return false;
      row.starlightT = seconds;
      row.starlightCharges = charges;
      return true;
    }
    function barrier(seconds: number) {
      if (!active() || !duration(seconds)) return false;
      row.barrierT = seconds;
      return true;
    }
    function cast(seconds: number) {
      if (!active() || !duration(seconds)) return false;
      row.castT = seconds;
      return true;
    }
    function recover(seconds: number) {
      if (!active() || !duration(seconds)) return false;
      row.recoverT = seconds;
      return true;
    }
    function startSwing(stage: number, seconds: number, hitAt: number, window: number, heavy=false) {
      if (!active() || ![0, 1, 2].includes(stage) || ![seconds, hitAt, window].every(duration)) return false;
      row.attackStage = stage;
      row.attackDur = row.attackT = seconds;
      row.attackHitAt = hitAt;
      row.attackElapsed = 0;
      row.attackHitDone = false;
      row.comboNext = heavy?0:(stage + 1) % 3;
      row.comboT = window;
      row.recoverT = 0;
      return true;
    }
    function interrupt(invulnT?: number) {
      if (!active() || (invulnT !== undefined && !duration(invulnT))) return false;
      if (invulnT !== undefined) row.invulnT = invulnT;
      row.attackT = row.attackElapsed = 0;
      row.attackHitDone = true;
      return true;
    }
    function advanceSwing(dt: number) {
      if (!active() || !duration(dt) || !duration(row.attackElapsed + dt)) return false;
      row.attackElapsed += dt;
      return true;
    }
    function markHit() {
      if (!active()) return false;
      row.attackHitDone = true;
      return true;
    }
    function debugSet(key: keyof Row, value: Row[keyof Row]) {
      if (!active() || !PLAYER_MOTION_FIELDS.includes(key)) return false;
      if (key === 'dir') return validDir(value) && face(value);
      if (key === 'moving' || key === 'attackHitDone') {
        if (typeof value !== 'boolean') return false;
        row[key] = value;
      } else {
        if (typeof value !== 'number' || !Number.isFinite(value)) return false;
        row[key] = value;
      }
      return true;
    }
    return Object.freeze({
      active, read, stop, face, relocate, teleport, respawn, displace, walk, advanceProtection, advanceTimers,
      receiveHit, protect, starlight, barrier, cast, recover, startSwing, interrupt, advanceSwing, markHit, debugSet,
    });
  }
  function dispose() {
    disposed = true;
    pool.releaseAll();
  }
  return Object.freeze({ reset, dispose });
}
