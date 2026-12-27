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
  cancel: () => void;
  invalidate: () => void;
};

export function createScheduler() {
  const pending = new Set<Pending>();
  const leased = new Set<ReturnType<typeof accessOf>>();
  let disposed = false;
  function dispatch<T>(task: Task<T>) {
    if (disposed) throw new Error('Scheduler disposed');
    const { scope, tick, version, count, kernel, deadline, cpu, commit, release } = task;
    if (!natural(deadline)) throw new RangeError('Invalid deadline');
    if ([scope, tick, version, count, kernel].some((v) => v !== undefined) &&
        (typeof scope !== 'symbol' || tick === undefined || !natural(tick) || tick > deadline ||
         version === undefined || !natural(version) || count === undefined || !natural(count) ||
         !count || typeof kernel !== 'string' || !kernel.trim()))
      throw new RangeError('Invalid compute schedule');
    const ranges = accessOf(task);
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
    function finish(produce?: () => T) {
      if (finishing || !pending.has(entry)) return;
      finishing = true;
      try {
        if (produce && !disposed) {
          const result = produce();
          if (!disposed) commit(result);
        }
      } finally {
        candidate.cancel();
        pending.delete(entry);
        if (!running) leased.delete(ranges);
        release();
      }
    }
    const entry: Pending = {
      scope,
      cancel: () => finish(),
      invalidate: candidate.invalidate,
      poll(now) {
        if (now >= deadline) finish(candidate.take);
      },
    };
    pending.add(entry);
    leased.add(ranges);
    // Claim the ranges before the executor can write anything. At the current
    // tick there is no time for a round trip, so leave the CPU path selected.
    if (task.gpu && tick !== deadline) {
      running = true;
      try {
        void task.gpu().then(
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
    return Object.freeze({ cancel: entry.cancel, resolve: candidate.resolve });
  }
  function consume(action: (task: Pending) => void) {
    if (!pending.size) return;
    const errors: unknown[] = [];
    for (const task of [...pending]) {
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
      consume((task) => {
        if (scope === undefined || task.scope === scope) task.poll(tick);
      });
    },
    cancelScope(scope: symbol) {
      if (typeof scope !== 'symbol') throw new TypeError('Invalid compute scope');
      consume((task) => {
        if (task.scope === scope) task.cancel();
      });
    },
    deviceLost() {
      for (const task of pending) task.invalidate();
    },
    dispose() {
      disposed = true;
      consume((task) => task.cancel());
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
