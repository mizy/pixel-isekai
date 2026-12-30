import type { createScheduler, ComputeRange } from '../../compute';
import { createCpuArena } from '../../memory';
import type { Monster, Projectile } from '../../data';
import { projectileBody } from './sweep';
import { contactTime, type Point } from '../../world';


type Shot = Pick<Projectile, 'owner' | 'x' | 'y'>;

type Circle = { x: number; y: number; radius: number; id: number };
// Conservative initial gate near the largest measured benchmark. Never a correctness threshold.
const minPairs = 524288;
const stepMargin = 32;
const targetMargin = 12;
const bounded = (v: number) => Math.abs(v) < 65536;
const inside = (p: Point, x: number, y: number) =>
  Math.abs(p.x - x) <= stepMargin && Math.abs(p.y - y) <= stepMargin;

export type ProjectileCompute = (shots: number, actors: number) => Promise<Readonly<{
  // One bounded output lease per dispatch. Overflow never means an empty candidate set.
  run(pathAt: (index: number) => number, circleAt: (index: number) => number,
      activeShots: number, activeActors: number):
    Promise<ArrayLike<number> | 'overflow'>;
  dispose(): void;
}>>;

export type Scheduler = Pick<ReturnType<typeof createScheduler>, 'dispatch' | 'advance' | 'deviceLost' | 'cancelScope'>;

function range(view: ArrayBufferView, version: number): ComputeRange {
  return { resource: view.buffer, offset: view.byteOffset, size: view.byteLength, version };
}

type Counts = {
  submitted: number; completed: number; late: number; fallback: number;
  rejected: number; coalesced: number; invalidTargets: number;
};

function page(shots: number, actors: number, scheduler: Scheduler, counts: Counts) {
  const columns = Math.ceil(actors / 32), words = shots * columns;
  const storage = createCpuArena((shots + actors) * 16 + words * 4);
  const paths = storage.column(Float32Array, shots * 4);
  const circles = storage.column(Float32Array, actors * 4);
  const masks = storage.column(Uint32Array, words);
  const rows = new Map<Shot, number>();
  const ids: number[] = [];
  let scope = Symbol('projectiles');
  let version = 0;
  let pending = false;
  let batch: Awaited<ReturnType<ProjectileCompute>> | undefined;
  let closed = false,
    busy = false,
    ready = false,
    failed = false;
  let generation = -1,
    step = -1,
    actorCount = 0;
  const fail = () => {
    busy = false;
    failed = true;
    ready = false;
    const retiring = batch;
    batch = undefined;
    retiring?.dispose();
  };
  function initialize(open: ProjectileCompute, reject: () => void) {
    void open(shots, actors).then((value) => {
      if (closed) value.dispose();
      else batch = value;
    }, () => { if (!closed) reject(); })
      .catch(error => console.error('Late projectile cleanup failed', error));
  }
  function submit(tick: number, scene: number, projectiles: readonly Shot[], targets: readonly Circle[]) {
    if (!batch || closed || failed || busy) return;
    if (projectiles.length > shots || targets.length > actors) return;
    if (pending) scheduler.cancelScope(scope);
    ready = false;
    rows.clear();
    let i = 0;
    for (const shot of projectiles) {
      if (shot.owner !== 'player') continue;
      if (i >= shots || !bounded(shot.x) || !bounded(shot.y)) return;
      rows.set(shot, i);
      const base = i++ * 4;
      paths[base] = shot.x - stepMargin;
      paths[base + 1] = shot.y - stepMargin;
      paths[base + 2] = shot.x + stepMargin;
      paths[base + 3] = shot.y + stepMargin;
    }
    for (let j = 0; j < targets.length; j++) {
      const { x, y, radius } = targets[j];
      if (!bounded(x) || !bounded(y)) return;
      ids[j] = targets[j].id;
      circles[j * 4] = x;
      circles[j * 4 + 1] = y;
      circles[j * 4 + 2] = radius + targetMargin;
    }
    if (i * targets.length < minPairs) return;
    if (scene !== generation) scope = Symbol('projectiles');
    actorCount = targets.length;
    generation = scene;
    step = tick;
    const submitted = ++version;
    const executor = batch;
    pending = true;
    scheduler.dispatch<Uint32Array | undefined>({
      kernel: 'projectileCandidates',
      scope, tick, version: submitted, count: i,
      deadline: tick + 1,
      reads: [range(paths, submitted), range(circles, submitted)],
      writes: [range(masks, submitted)],
      // The sweep already indexes this step's actors. Undefined selects its exact CPU grid query.
      cpu: () => { counts.fallback++; return undefined; },
      async gpu() {
        counts.submitted++;
        busy = true;
        try {
          const read = (column: Float32Array, index: number, count: number) => {
            if (!busy || closed || version !== submitted) throw Error('Expired forecast input');
            return Number.isInteger(index) && index >= 0 && index < count * 4 ? column[index] : 0;
          };
          const result = await executor.run(
            index => read(paths, index, i), index => read(circles, index, actorCount), i, actorCount,
          );
          counts.completed++;
          if (closed || version !== submitted || !pending) { counts.late++; return undefined; }
          if (result === 'overflow' || result.length !== words) { counts.rejected++; return undefined; }
          masks.set(result);
          return masks;
        } catch (error) {
          counts.rejected++;
          if (version === submitted && !closed) fail();
          throw error;
        } finally {
          busy = false;
        }
      },
      commit(result) {
        ready = !closed && version === submitted && result === masks;
      },
      release() {
        if (busy) version++;
        pending = false;
      },
    });
  }
  function advance(tick: number, scene: number) {
    if (!pending) return;
    if (busy && scene !== generation) scheduler.cancelScope(scope);
    else scheduler.advance(tick, scope);
  }
  function accept(tick: number, scene: number, targets: readonly Circle[]) {
    if (!ready || closed || targets.length !== actorCount || scene !== generation || tick !== step + 1)
      return false;
    for (let j = 0; j < targets.length; j++) {
      const { x, y, radius } = targets[j];
      const delta = Math.max(Math.abs(x - circles[j * 4]), Math.abs(y - circles[j * 4 + 1]));
      if (targets[j].id !== ids[j] || !(delta + radius <= circles[j * 4 + 2])) {
        counts.invalidTargets++;
        return false;
      }
    }
    return true;
  }
  function first(
    shot: Shot,
    start: Point,
    end: Point,
    targets: readonly Circle[],
    valid: (id: number) => boolean,
  ) {
    const row = rows.get(shot);
    if (row === undefined) return undefined;
    const x = paths[row * 4] + stepMargin,
      y = paths[row * 4 + 1] + stepMargin;
    if (!inside(start, x, y) || !inside(end, x, y)) return undefined;
    let id = Infinity,
      t = Infinity;
    for (let c = 0; c < columns; c++) {
      let bits = masks[row * columns + c];
      while (bits) {
        const bit = 31 - Math.clz32(bits & -bits);
        bits &= bits - 1;
        const target = targets[c * 32 + bit];
        if (!target) continue;
        const hit = contactTime(start, end, target, target.radius);
        if (hit !== Infinity && (hit < t || (hit === t && target.id < id)) && valid(target.id)) {
          t = hit;
          id = target.id;
        }
      }
    }
    return t === Infinity ? null : { t, id };
  }
  function cancel() {
    if (pending) scheduler.cancelScope(scope);
    pending = false;
    ready = false;
    rows.clear();
  }
  return {
    cancel,
    initialize,
    opening: () => !batch && !failed && !closed,
    inFlight: () => (busy && !closed ? 1 : 0),
    available: () => !closed && !busy && !failed && !!batch,
    submit,
    advance,
    accept,
    first,
    dispose() {
      if (closed) return;
      closed = true;
      version++;
      const retiring = batch;
      batch = undefined;
      try { cancel(); } finally { retiring?.dispose(); }
    },
  };
}

/** Only the current scene's verified proposals can replace the exact grid query. */
export function createForecast(scheduler: Scheduler, initial?: ProjectileCompute, canSubmit = () => true) {
  const counts: Counts = {
    submitted: 0, completed: 0, late: 0, fallback: 0, rejected: 0, coalesced: 0, invalidTargets: 0,
  };
  let open = initial;
  // One eligible result. Retired pages may still be mapped or executing.
  const pages: ReturnType<typeof page>[] = [];
  const capacity = 3;
  let active: ReturnType<typeof page> | undefined;
  let pressure = false;
  let peak = 0, skippedBusy = 0;
  function occupied() {
    let count = 0;
    for (const slot of pages) count += slot.inFlight();
    return count;
  }
  function addPage(factory: ProjectileCompute) {
    const slot = page(1024, 1024, scheduler, counts);
    // Publish the lease before invoking the backend. Opening can synchronously
    // cancel this scene, replace the device or dispose the entire session.
    pages.push(slot);
    active ??= slot;
    slot.initialize(factory, () => { if (pages.includes(slot)) setCompute(); });
  }
  let disposed = false;
  function retire(next?: ProjectileCompute) {
    cancel();
    const previous = pages.splice(0);
    active = undefined;
    open = next;
    const errors: unknown[] = [];
    for (const slot of previous) {
      try { slot.dispose(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, 'Projectile cleanup failed');
  }
  function setCompute(next?: ProjectileCompute) {
    if (!disposed && next !== open) retire(next);
  }
  function cancel() {
    for (let i = pages.length - 1; i >= 0; i--) {
      const slot = pages[i];
      if (slot.opening()) {
        pages.splice(i, 1);
        if (active === slot) active = undefined;
        slot.dispose();
      } else slot.cancel();
    }
    pressure = false;
    usable = false;
    targets.length = 0;
  }
  let usable = false;
  const targets: Circle[] = [];
  const scratch: Circle[] = [];
  let accepted = 0;
  function begin(
    tick: number,
    scene: number,
    shots: readonly Shot[],
    actors: readonly Monster[],
    identify: (actor: Monster) => number,
  ) {
    usable = false;
    active?.advance(tick, scene);
    targets.length = 0;
    if (
      !open ||
      shots.length * actors.length < minPairs ||
      actors.length > 1024 ||
      shots.length > 1024
    )
      return;
    let count = 0;
    for (const shot of shots) if (shot.owner === 'player') count++;
    if (count * actors.length < minPairs) return;
    for (const actor of actors) {
      if (actor.dead) continue;
      const body = projectileBody(actor.kind,actor.launchT);
      const circle = (scratch[targets.length] ??= { id: 0, x: 0, y: 0, radius: 0 });
      circle.id = identify(actor);
      circle.x = actor.x;
      circle.y = actor.y - body.offset;
      circle.radius = body.radius;
      targets.push(circle);
    }
    if (count * targets.length < minPairs) return;
    try {
      if (!active) addPage(open);
      // One missed step can be a single late callback. Grow only if the
      // backlog survived until the next eligible begin, never while waiting.
      else if (pressure && pages.length < capacity && occupied() === pages.length) addPage(open);
      pressure = false;
      usable = active?.accept(tick, scene, targets) ?? false;
    } catch {
      setCompute();
    }
  }
  function first(shot: Shot, start: Point, end: Point, valid: (id: number) => boolean) {
    if (!usable) return undefined;
    const hit = active?.first(shot, start, end, targets, valid);
    if (hit !== undefined) accepted++;
    return hit;
  }
  function end(tick: number, scene: number, shots: readonly Shot[]) {
    usable = false;
    if (active && targets.length && shots.length * targets.length >= minPairs)
      try {
        if (!canSubmit()) {
          counts.coalesced++;
          targets.length = 0;
          return;
        }
        const cursor = pages.indexOf(active);
        let selected: typeof active | undefined;
        for (let i = 1; i <= pages.length; i++) {
          const slot = pages[(cursor + i) % pages.length];
          if (slot.available()) {
            selected = slot;
            break;
          }
        }
        if (selected) {
          active = selected;
          active.submit(tick, scene, shots, targets);
          peak = Math.max(peak, occupied());
        } else if (occupied() === pages.length) {
          pressure = true;
          skippedBusy++;
        }
      } catch {
        cancel();
      }
    targets.length = 0;
  }
  return Object.freeze({
    begin,
    first,
    end,
    setCompute,
    cancel,
    inFlight: () => occupied() ? 1 : 0,
    usage: () => Object.freeze({ capacity, allocated: pages.length, occupied: occupied(), peak, skippedBusy }),
    accepted: () => accepted,
    statistics: () => Object.freeze({ ...counts, accepted }),
    dispose() {
      if (disposed) return;
      disposed = true;
      scratch.length = 0;
      retire();
    },
  });
}
