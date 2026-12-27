import { createDeadlineResult } from '../cpu/deadline';
import { accessOf, conflicts, natural, type Access } from './ranges';

type Schedule = Readonly<{
  scope: symbol;
  tick: number;
  version: number;
  kernel: string;
  count: number;
}>;

export type Task<T> = Access & (Schedule | { [K in keyof Schedule]?: never }) & Readonly<{
  deadline: number;
  gpu?: () => Promise<T>;
  cpu: () => T;
  commit: (value: T) => void;
  release: () => void;
}>;
type Pending = {
  scope?: symbol;
  poll: (tick: number) => void;
  revoke: () => (() => void) | undefined;
  invalidate: () => void;
};

export function createScheduler() {
  const pending = new Set<Pending>();
  const leased = new Set<ReturnType<typeof accessOf>>();
  let disposed = false;
  function dispatch<T>(task: Task<T>) {
    if (disposed) throw new Error('Scheduler disposed');
    const { scope, tick, version, count, kernel, deadline, cpu, gpu, commit, release } = task;
    if (!natural(deadline)) throw new RangeError('Invalid deadline');
    if ([scope, tick, version, count, kernel].some((v) => v !== undefined) &&
        (typeof scope !== 'symbol' || tick === undefined || !natural(tick) || tick > deadline ||
         version === undefined || !natural(version) || count === undefined || !natural(count) ||
         !count || typeof kernel !== 'string' || !kernel.trim()))
      throw new RangeError('Invalid compute schedule');
    const ranges = accessOf(task);
    if (disposed) throw new Error('Scheduler disposed');
    for (const other of leased) {
      if (conflicts(other, ranges)) throw new Error('Pending compute range conflict');
    }
    const candidate = createDeadlineResult(cpu);
    if (tick === deadline) candidate.invalidate();
    let finishing = false;
    let running = false;
    function settled() {
      running = false;
      if (!pending.has(entry)) leased.delete(ranges);
    }
    function cleanup() {
      if (!running) leased.delete(ranges);
      release();
    }
    // A CPU producer can cancel itself. Revoke immediately, but keep its
    // ranges until it unwinds. No user code runs during batch revocation.
    function revoke() {
      if (!pending.delete(entry)) return;
      candidate.cancel();
      if (!finishing) return cleanup;
    }
    const entry: Pending = {
      scope, revoke,
      invalidate: candidate.invalidate,
      poll(now) {
        if (now < deadline || finishing || !pending.has(entry)) return;
        finishing = true;
        try {
          const result = candidate.take();
          if (pending.has(entry) && !disposed) commit(result);
        } finally {
          revoke();
          cleanup();
        }
      },
    };
    pending.add(entry);
    leased.add(ranges);
    // Claim the ranges before the executor can write anything. At the current
    // tick there is no time for a round trip, so leave the CPU path selected.
    if (gpu && tick !== deadline) {
      running = true;
      try {
        void gpu.call(task).then(
          (value) => {
            settled();
            candidate.resolve(value);
          },
          () => {
            settled();
            candidate.invalidate();
          },
        );
      } catch {
        settled();
        candidate.invalidate();
      }
    }
    return Object.freeze({ cancel: () => { revoke()?.(); }, resolve: candidate.resolve });
  }
  function cancelAll(scope?: symbol) {
    const releases: Array<() => void> = [];
    for (const task of pending) {
      if (scope !== undefined && task.scope !== scope) continue;
      const cleanup = task.revoke();
      if (cleanup) releases.push(cleanup);
    }
    consume(releases, cleanup => cleanup());
  }
  function consume<T>(batch: readonly T[], action: (task: T) => void) {
    if (!batch.length) return;
    const errors: unknown[] = [];
    for (const task of batch) {
      try {
        action(task);
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) throw new AggregateError(errors, 'Compute batch failed');
  }
  return Object.freeze({
    dispatch,
    advance(tick: number, scope?: symbol) {
      if (disposed) return;
      if (!natural(tick)) throw new RangeError('Invalid compute tick');
      if (!pending.size) return;
      consume([...pending], (task) => {
        if (scope === undefined || task.scope === scope) task.poll(tick);
      });
    },
    cancelScope(scope: symbol) {
      if (typeof scope !== 'symbol') throw new TypeError('Invalid compute scope');
      cancelAll(scope);
    },
    deviceLost() {
      for (const task of pending) task.invalidate();
    },
    dispose() {
      disposed = true;
      cancelAll();
    },
  });
}

type Stage = Access & Readonly<{ id: string; after: readonly string[]; submit: () => void }>;

export function submitBatch(tasks: readonly Stage[]) {
  const lookup = new Map(tasks.map((t) => [t.id, t]));
  if (lookup.size !== tasks.length) throw Error('Duplicate task');
  const visiting = new Set<string>();
  const ordered = new Map<string, {
    submit: () => void;
    ranges: ReturnType<typeof accessOf>;
    ancestors: Set<string>;
  }>();
  function visit(id: string): Set<string> {
    const done = ordered.get(id);
    if (done) return done.ancestors;
    const task = lookup.get(id);
    if (!task || visiting.has(id)) throw Error('Invalid dependency: ' + id);
    visiting.add(id);
    const ancestors = new Set(task.after);
    for (const parent of task.after) {
      for (const ancestor of visit(parent)) ancestors.add(ancestor);
    }
    visiting.delete(id);
    const ranges = accessOf(task);
    for (const [other, prior] of ordered) {
      if (!ancestors.has(other) && conflicts(prior.ranges, ranges))
        throw new Error('Unordered compute range conflict: ' + other + ' / ' + id);
    }
    ordered.set(id, { submit: task.submit, ranges, ancestors });
    return ancestors;
  }
  tasks.forEach((t) => visit(t.id));
  for (const { submit } of ordered.values()) submit();
}
