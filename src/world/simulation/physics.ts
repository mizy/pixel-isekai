import { MATERIALS, SIMULATION_HZ, type BodyTemplate, type Material } from '../../data';
import { contactTime, type Point } from '../collision/narrowphase/contact';
import { createTargetGrid } from '../spatial/grid/targets';
import {
  advanceBallistic,
  ballisticAt,
  clearBodyPath,
  type MovingSphere,
  type Position3,
  type Solid,
} from './ballistics';
import { createComponents, type BodyView, type EntityId } from './components';
import { contactFact, physicalImpact, type PhysicalHit } from './impact';
import { createSliding, type Ground } from './sliding';
import { createReactions, type Exposure, type Pulse, type Reaction } from './reactions';

export const STEP_SECONDS = 1 / SIMULATION_HZ;
export type BodyEvent = Readonly<{
  tick: number;
  kind: 'created' | 'impulse' | 'rest' | 'impact' | 'destroyed' | 'expired' | 'reaction';
  body: BodyView;
  hit?: PhysicalHit;
  effect?: Reaction;
}>;
type Listener = (event: BodyEvent) => void;
export type ActorShape<T> = MovingSphere & Readonly<{ target: T; part: 'head' | 'body' }>;
type Candidate<T> = ActorShape<T> | (MovingSphere & { ref: EntityId });
export type PhysicsHost<T, A> = Readonly<{
  actors: readonly ActorShape<T>[];
  eligible: (credit: A, target: T) => boolean;
  settle: (credit: A, target: T, hit: PhysicalHit, damage: number, kb: number) => void;
  area?: (pulses: readonly Pulse<A>[]) => void;
  blocked: Solid;
}>;
type SurfaceHit = Readonly<{
  ref: EntityId;
  t: number;
  normal: Position3;
  point: Position3;
  vx: number;
  vy: number;
  tick: number;
}>;
type Drive = Readonly<{ x: number; y: number; z: number }>;
export type SurfaceDrive = Readonly<{
  material: Material;
  mass: number;
  vx: number;
  vy: number;
  exposure?: Exposure;
}>;

// Scene-local ECS. The caller supplies the fixed clock and actor collider
// snapshots. It owns actor life; only this factory may mutate world bodies.
export function createPhysicsScene<T, A>(capacity = 64, ground?: Ground) {
  const c = createComponents<A>(capacity);
  const listeners = new Map<Listener, symbol>();
  const traces = new WeakSet<SurfaceHit>();
  let tick = 0,
    disposed = false,
    advancing = false,
    pending = 0;
  let blocked: Solid = () => false;
  const grid = createTargetGrid(32);
  const nearby: number[] = [];
  let narrow = 0;
  const dynamics: Candidate<T>[] = [];
  const contacts: Candidate<T>[] = [];

  function publish(kind: BodyEvent['kind'], body: BodyView, extra: Pick<BodyEvent, 'hit' | 'effect'> = {}) {
    if (!listeners.size) return;
    const event = Object.freeze({ tick, kind, body, ...extra });
    for (const [listener, token] of [...listeners]) {
      if (listeners.get(listener) !== token) continue;
      try {
        listener(event);
      } catch (error) {
        console.error('World physics listener failed', error);
      }
    }
  }
  function retire(ref: EntityId, kind: 'destroyed' | 'expired' | 'impact', hit?: PhysicalHit) {
    const i = c.slot(ref);
    if (i < 0) return false;
    const before = c.view(i);
    if (!c.remove(ref)) return false;
    publish(kind, before, hit ? { hit } : {});
    return true;
  }
  const reactions = createReactions<A>(
    c,
    (ref, effect) => {
      const i = c.slot(ref);
      if (i < 0) return;
      if (effect === 'freeze') sliding.stop(i);
      if (c.slot(ref) === i) publish('reaction', c.view(i), { effect });
    },
    (ref) => retire(ref, 'destroyed'),
    (x, y) => blocked(x, y),
  );

  const sliding = createSliding(
    c,
    STEP_SECONDS,
    ground,
    (ref, kind) => {
      const i = c.slot(ref);
      if (i >= 0) publish(kind, c.view(i));
    },
    reactions.wet,
  );

  function surfaceImpact(ref: EntityId, hit: PhysicalHit, credit: A) {
    const i = c.slot(ref);
    if (i < 0) return;
    const slide = c.template(i).slide;
    reactions.impact(ref, hit, credit);
    if (slide && c.slot(ref) === i) {
      const momentum = hit.mass * hit.normalSpeed * slide;
      sliding.push(ref, momentum * hit.normal.x, momentum * hit.normal.y);
    }
  }
  function spawn(template: BodyTemplate, at: Point & { z?: number }) {
    if (disposed) return null;
    const ref = c.spawn(template, at);
    if (ref) publish('created', c.view(c.slot(ref)));
    return ref && c.slot(ref) >= 0 ? ref : null;
  }
  function impulse(ref: EntityId, force: Drive, credit: A, height?: number) {
    const i = c.slot(ref);
    if (i < 0 || c.effects.get(i)?.frozen) return false;
    if (c.template(i).slide) return force.z === 0 && height === undefined && sliding.push(ref, force.x, force.y);
    if (!c.template(i).portable) return false;
    const b = c.body(i);
    if (![force.x, force.y, force.z, height ?? b.z].every(Number.isFinite) || (height ?? b.z) < b.radius)
      return false;
    const next = {
      ...b,
      z: height ?? b.z,
      vx: b.vx + force.x / b.mass,
      vy: b.vy + force.y / b.mass,
      vz: b.vz + force.z / b.mass,
    };
    const speed = Math.hypot(next.vx, next.vy, next.vz);
    const dropping = (b.gravity ?? 0) > 0 && next.z > b.radius;
    if ((!speed && !dropping) || speed > 8192) return false;
    c.move(i, next);
    c.motion.set(i, credit);
    c.expires.delete(i);
    publish('impulse', c.view(i));
    return true;
  }
  function nearest(at: Point, limit: number, solid: Solid) {
    let best: EntityId | undefined;
    c.each((i) => {
      if (!c.template(i).portable || c.motion.has(i) || c.effects.get(i)?.frozen) return;
      const b = c.body(i);
      const distance = Math.hypot(b.x - at.x, b.y - at.y);
      if (
        distance <= limit &&
        (!best || distance < limit || c.ref(i).id < best.id) &&
        clearBodyPath(at, b, solid, b.radius)
      ) {
        limit = distance;
        best = c.ref(i);
      }
    });
    return best;
  }

  function buildGrid(actors: readonly ActorShape<T>[]) {
    dynamics.length = 0;
    function add(shape: Candidate<T>) {
      const { from, to, radius } = shape;
      const shift = Math.hypot(to.x - from.x, to.y - from.y);
      grid.update(dynamics.length, (from.x + to.x) / 2, (from.y + to.y) / 2, radius + shift / 2);
      dynamics.push(shape);
    }
    grid.begin();
    for (const shape of actors) add(shape);
    c.each((i) => {
      const ref = c.ref(i);
      const b = c.body(i);
      const from = sliding.path(ref)?.from ?? b;
      const flying = c.motion.has(i);
      add({
        ref,
        from,
        to: flying ? ballisticAt(b, STEP_SECONDS) : b,
        radius: b.radius,
        gravity: flying ? b.gravity : 0,
      });
    });
    grid.end();
  }
  function integrate(host: PhysicsHost<T, A>) {
    if (!c.motion.size) return;
    // Freeze every path before settlement. A preceding push must not change
    // another impact's inferred relative velocity during this same tick.
    buildGrid(host.actors);
    const batch = Array.from(c.motion.keys(), (i) => c.ref(i));
    for (const ref of batch) {
      const i = c.slot(ref);
      if (i < 0 || !c.motion.has(i)) continue;
      const credit = c.motion.get(i)!;
      const b = c.body(i),
        end = ballisticAt(b, STEP_SECONDS);
      grid.candidates(b, end, b.radius, nearby);
      nearby.sort((a, b) => a - b);
      contacts.length = 0;
      for (const index of nearby) {
        const candidate = dynamics[index];
        if ('ref' in candidate) {
          // Allow separation on spawn (e.g. cast while standing on a pebble).
          if (
            candidate.ref === ref ||
            c.slot(candidate.ref) < 0 ||
            Math.hypot(candidate.from.x - b.x, candidate.from.y - b.y, candidate.from.z - b.z) <
              candidate.radius + b.radius
          )
            continue;
        } else if (!host.eligible(credit, candidate.target)) continue;
        contacts.push(candidate);
      }
      narrow += contacts.length;
      const step = advanceBallistic(b, contacts, blocked, STEP_SECONDS);
      if (step.kind === 'flight' || step.kind === 'ground') {
        c.move(i, step.body);
        if (step.kind === 'ground') {
          c.motion.delete(i);
          c.expires.set(i, tick + 24 * SIMULATION_HZ);
          publish('rest', c.view(i));
        }
      } else if (step.kind === 'wall') {
        retire(ref, 'destroyed');
      } else {
        const target = step.target;
        const hit = contactFact(step.contact, 'ref' in target ? 'surface' : target.part);
        // Detach first. A receiver may synchronously leave the scene.
        retire(ref, 'impact', hit);
        if (disposed) return;
        const { damage, kb } = physicalImpact(hit);
        if ('ref' in target) {
          const j = c.slot(target.ref);
          if (j < 0) continue;
          if (c.motion.has(j)) retire(target.ref, 'impact', hit);
          else if (c.template(j).portable) {
            const push = hit.mass * hit.normalSpeed * 0.7;
            impulse(target.ref, { x: push * hit.normal.x, y: push * hit.normal.y, z: push * 0.45 }, credit);
          } else surfaceImpact(target.ref, hit, credit);
        } else if (damage > 0 && host.eligible(credit, target.target))
          host.settle(credit, target.target, hit, damage, kb);
      }
    }
    dynamics.length = contacts.length = 0;
  }

  function advance(dt: number, host: PhysicsHost<T, A>) {
    if (disposed || advancing) return;
    if (!Number.isFinite(dt) || dt < 0 || dt > 10) throw new RangeError('Invalid simulation duration');
    advancing = true;
    blocked = host.blocked;
    pending += dt * SIMULATION_HZ;
    try {
      while (!disposed && pending >= 1 - 1e-10) {
        pending = Math.max(0, pending - 1);
        tick++;
        for (const [i, until] of c.expires) if (until <= tick) retire(c.ref(i), 'expired');
        reactions.tick();
        sliding.step(blocked);
        integrate(host);
        if (reactions.pulses.length) {
          const wave = reactions.pulses.splice(0);
          host.area?.(wave);
        }
      }
    } finally {
      advancing = false;
    }
  }
  // Existing arrow/fireball owners retain their slots. The scene answers
  // the earliest prop contact, leaving wall and actor priority to their sweep.
  function surfaces(from: Point, to: Point, padding: number, ground: boolean, visit: (h: SurfaceHit) => void) {
    c.each((i) => {
      if (c.template(i).portable || c.motion.has(i)) return;
      const ref = c.ref(i);
      // Rush is evaluated before world movement, shots after it. Only a
      // shot traverses the same time interval as the last cover path.
      const path = ground ? undefined : sliding.path(ref);
      const b = path?.from ?? c.body(i);
      const dx = path?.dx ?? 0,
        dy = path?.dy ?? 0;
      const cy = b.y - (ground ? 0 : b.z);
      if (ground && Math.hypot(from.x - b.x, from.y - cy) < b.radius + padding) return;
      const end = { x: to.x - dx, y: to.y - dy };
      const t = contactTime(from, end, { x: b.x, y: cy }, b.radius + padding);
      if (t > 1 || (ground && t === 1)) return;
      const nx = b.x - (from.x + (end.x - from.x) * t);
      const ny = cy - (from.y + (end.y - from.y) * t);
      const d = Math.hypot(nx, ny) || 1;
      const normal = Object.freeze({ x: nx / d, y: ny / d, z: 0 });
      // Capture geometry and motion together. Rush commits immediately
      // before the ground step, so it sees the current velocity. Shots
      // sweep the already committed path, including any wall clamp.
      const point = Object.freeze({
        x: b.x + dx * t - normal.x * b.radius,
        y: b.y + dy * t - normal.y * b.radius,
        z: b.z,
      });
      visit(
        Object.freeze({
          ref,
          t,
          normal,
          point,
          tick,
          vx: ground ? b.vx : dx / STEP_SECONDS,
          vy: ground ? b.vy : dy / STEP_SECONDS,
        }),
      );
    });
  }
  function trace(from: Point, to: Point) {
    let first: SurfaceHit | undefined;
    surfaces(from, to, 0, false, (hit) => {
      if (!first || hit.t < first.t) first = hit;
    });
    if (first) traces.add(first);
    return first;
  }
  function strike(hit: SurfaceHit, drive: SurfaceDrive, credit: A) {
    if (
      !traces.delete(hit) ||
      hit.tick !== tick ||
      !Object.hasOwn(MATERIALS, drive.material) ||
      ![drive.mass, drive.vx, drive.vy].every(Number.isFinite) ||
      drive.mass <= 0
    )
      return false;
    const i = c.slot(hit.ref);
    if (i < 0) return false;
    if (drive.exposure) return reactions.expose(hit.ref, drive.exposure, credit);
    const { material, mass } = drive;
    const { normal, point } = hit;
    const vx = drive.vx - hit.vx,
      vy = drive.vy - hit.vy;
    const normalSpeed = vx * normal.x + vy * normal.y;
    if (!(normalSpeed > 0)) return false;
    surfaceImpact(
      hit.ref,
      contactFact({ mass, material, point, velocity: { x: vx, y: vy, z: 0 }, normalSpeed, normal }, 'surface'),
      credit,
    );
    return true;
  }
  // A rushing actor keeps moving through destructible props. Its real
  // displacement after map clamping can cross several contact edges at once.
  function rush(
    from: Point,
    to: Point,
    dt: number,
    surface: Pick<BodyTemplate, 'mass' | 'material' | 'radius'>,
    credit: A,
    solid: Solid,
  ) {
    if (disposed || !(dt > 0) || (from.x === to.x && from.y === to.y)) return false;
    const drive = {
      material: surface.material,
      mass: surface.mass,
      vx: (to.x - from.x) / dt,
      vy: (to.y - from.y) / dt,
    };
    const hits: SurfaceHit[] = [];
    surfaces(from, to, surface.radius, true, (h) => hits.push(h));
    let changed = false;
    blocked = solid;
    for (const h of hits.sort((a, b) => a.t - b.t || a.ref.id - b.ref.id)) {
      const i = c.slot(h.ref);
      if (i < 0 || !clearBodyPath(from, c.body(i), solid, 0)) continue;
      traces.add(h);
      if (strike(h, drive, credit)) changed = true;
    }
    return changed;
  }
  function exposeArea(point: Point, radius: number, element: Exposure, credit: A, solid: Solid) {
    if (disposed) return;
    blocked = solid;
    const refs: EntityId[] = [];
    c.each((i) => {
      const b = c.body(i);
      if (Math.hypot(b.x - point.x, b.y - point.y) < radius && clearBodyPath(point, b, solid, 0))
        refs.push(c.ref(i));
    });
    for (const ref of refs) reactions.expose(ref, element, credit);
  }
  function dispose() {
    disposed = true;
    listeners.clear();
    reactions.pulses.length = 0;
    dynamics.length = contacts.length = nearby.length = 0;
    grid.clear();
    sliding.dispose();
    c.dispose();
    blocked = () => false;
  }
  return Object.freeze({
    spawn,
    impulse,
    rush,
    exposeArea,
    nearest,
    advance,
    trace,
    strike,
    expose: reactions.expose,
    dispose,
    remove: (ref: EntityId) => retire(ref, 'expired'),
    get(ref: EntityId) {
      const i = c.slot(ref);
      return i < 0 ? null : Object.freeze({ ...c.view(i), ...c.body(i) });
    },
    read(): readonly BodyView[] {
      const values: BodyView[] = [];
      c.each((i) => values.push(c.view(i)));
      return Object.freeze(values);
    },
    on(listener: Listener) {
      const token = listeners.get(listener) ?? Symbol();
      if (!disposed) listeners.set(listener, token);
      return () => listeners.get(listener) === token && listeners.delete(listener);
    },
    off: (listener: Listener) => listeners.delete(listener),
    active: () => c.motion.size > 0 || c.sliding.size > 0,
    size: c.size,
    stats: () =>
      Object.freeze({ tick, narrow, bytes: c.bytes, live: c.size(), moving: c.motion.size + c.sliding.size }),
  });
}
