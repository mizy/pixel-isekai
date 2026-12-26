import { createComputeConnection, createScheduler, type ComputeRange } from '../../compute';
import { createCpuArena } from '../../memory';
import type { Monster, Projectile } from '../../data';
import { contactTime, type Point } from '../../world';
import { createBatch } from './shaders/batch';
import { candidateLayout } from './shaders/candidates';

type Shot = Pick<Projectile, 'owner' | 'x' | 'y'>;

type Circle = { x: number; y: number; radius: number; id: number };
// Conservative initial gate near the largest measured benchmark. Never a correctness threshold.
const minPairs = 524288;
const stepMargin = 32;
const targetMargin = 12;
const bounded = (v: number) => Math.abs(v) < 65536;
const inside = (p: Point, x: number, y: number) =>
  Math.abs(p.x - x) <= stepMargin && Math.abs(p.y - y) <= stepMargin;

type Scheduler = Pick<ReturnType<typeof createScheduler>, 'dispatch' | 'advance' | 'deviceLost' | 'cancelScope'>;

function range(view: ArrayBufferView, version: number): ComputeRange {
  return { resource: view.buffer, offset: view.byteOffset, size: view.byteLength, version };
}

function page(device: GPUDevice, shots: number, actors: number, scheduler: Scheduler) {
  const { columns, words } = candidateLayout(shots, actors);
  const storage = createCpuArena((shots + actors) * 16 + words * 4);
  const paths = storage.column(Float32Array, shots * 4);
  const circles = storage.column(Float32Array, actors * 4);
  const masks = storage.column(Uint32Array, words);
  const rows = new Map<Shot, number>();
  const ids: number[] = [];
  let scope = Symbol('projectiles');
  let version = 0;
  let pending = false;
  let batch: Awaited<ReturnType<typeof createBatch>> | undefined;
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
    batch?.dispose();
  };
  void createBatch(device, shots, actors).then((value) => {
    if (closed) value.dispose();
    else batch = value;
  }, fail);
  function submit(tick: number, scene: number, projectiles: readonly Shot[], targets: readonly Circle[]) {
    if (!batch || closed || failed || busy) return;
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
    scheduler.dispatch<Uint32Array | undefined>({
      kernel: 'projectileCandidates',
      scope, tick, version: submitted, count: i,
      deadline: tick + 1,
      reads: [range(paths, submitted), range(circles, submitted)],
      writes: [range(masks, submitted)],
      // The sweep already indexes this step's actors. Undefined selects its exact CPU grid query.
      cpu: () => undefined,
      async gpu() {
        busy = true;
        try {
          await executor.run(paths, circles, masks);
          return masks;
        } catch (error) {
          fail();
          throw error;
        } finally {
          busy = false;
        }
      },
      commit(result) {
        ready = !closed && version === submitted && result === masks;
      },
      release() {
        pending = false;
      },
    });
    pending = true;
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
      if (targets[j].id !== ids[j] || !(delta + radius <= circles[j * 4 + 2])) return false;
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
  return {
    inFlight: () => (busy && !closed ? 1 : 0),
    submit,
    advance,
    accept,
    first,
    dispose() {
      closed = true;
      if (pending) scheduler.cancelScope(scope);
      rows.clear();
      batch?.dispose();
    },
  };
}

/** GPU only proposes candidates. Any unverified row returns undefined and uses the standard grid. */
export function createProjectileForecast(scheduler: Scheduler = createScheduler()) {
  const connection = createComputeConnection(
    (device) => page(device, 1024, 1024, scheduler),
    scheduler.deviceLost,
  );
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
    connection.current()?.advance(tick, scene);
    targets.length = 0;
    if (
      !connection.connected() ||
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
      const boss = actor.kind === 'goblin_king';
      const circle = (scratch[targets.length] ??= { id: 0, x: 0, y: 0, radius: 0 });
      circle.id = identify(actor);
      circle.x = actor.x;
      circle.y = actor.y - (boss ? 20 : 8);
      circle.radius = boss ? 24 : 14;
      targets.push(circle);
    }
    if (count * targets.length < minPairs) return;
    usable = connection.ensure()?.accept(tick, scene, targets) ?? false;
  }
  function first(shot: Shot, start: Point, end: Point, valid: (id: number) => boolean) {
    if (!usable) return undefined;
    const hit = connection.current()?.first(shot, start, end, targets, valid);
    if (hit !== undefined) accepted++;
    return hit;
  }
  function end(tick: number, scene: number, shots: readonly Shot[]) {
    usable = false;
    const active = connection.current();
    if (active && targets.length && shots.length * targets.length >= minPairs)
      active.submit(tick, scene, shots, targets);
    targets.length = 0;
  }
  return Object.freeze({
    begin,
    first,
    end,
    connect: connection.connect,
    inFlight: (): number => connection.current()?.inFlight() ?? 0,
    accepted: () => accepted,
    dispose() {
      connection.dispose();
      usable = false;
      scratch.length = targets.length = 0;
    },
  });
}
