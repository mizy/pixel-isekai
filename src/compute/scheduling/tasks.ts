export type Task<T> = Readonly<{
  deadline: number;
  cpu: () => T;
  commit: (value: T) => void;
  release: () => void;
}>;
type Pending = { poll: (tick: number) => void; cancel: () => void; invalidate: () => void };

export function createScheduler() {
  const pending = new Set<Pending>();
  let disposed = false;
  function dispatch<T>(task: Task<T>) {
    if (disposed) throw new Error('Scheduler disposed');
    if (!Number.isSafeInteger(task.deadline) || task.deadline < 0) throw new RangeError('Invalid deadline');
    let invalidated = false;
    let ready: { value: T; overflow: boolean } | undefined;
    function finish(produce?: () => T) {
      if (!pending.delete(entry)) return;
      try {
        if (produce) task.commit(produce());
      } finally {
        task.release();
      }
    }
    const entry: Pending = {
      cancel: () => finish(),
      invalidate() {
        invalidated = true;
        ready = undefined;
      },
      poll(tick) {
        if (tick < task.deadline) return;
        const available = ready;
        finish(available && !available.overflow ? () => available.value : task.cpu);
      },
    };
    pending.add(entry);
    return Object.freeze({
      cancel: entry.cancel,
      resolve(value: T, overflow = false) {
        if (invalidated || !pending.has(entry) || ready) return false;
        ready = { value, overflow };
        return true;
      },
    });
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
    advance(tick: number) {
      consume((task) => task.poll(tick));
    },
    deviceLost() {
      for (const task of [...pending]) task.invalidate();
    },
    dispose() {
      disposed = true;
      consume((task) => task.cancel());
    },
  });
}

export function submitBatch(tasks: readonly { id: string; after: readonly string[]; submit: () => void }[]) {
  const lookup = new Map(tasks.map((t) => [t.id, t]));
  if (lookup.size !== tasks.length) throw Error('Duplicate task');
  const visiting = new Set<string>(),
    done = new Set<string>();
  const ordered: (() => void)[] = [];
  function visit(id: string) {
    if (done.has(id)) return;
    const task = lookup.get(id);
    if (!task || visiting.has(id)) throw Error('Invalid dependency: ' + id);
    visiting.add(id);
    task.after.forEach(visit);
    visiting.delete(id);
    done.add(id);
    ordered.push(task.submit);
  }
  tasks.forEach((t) => visit(t.id));
  ordered.forEach((submit) => submit());
}
