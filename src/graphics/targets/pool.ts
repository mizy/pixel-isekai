export interface TargetSpec {
  readonly width: number;
  readonly height: number;
  readonly format: string;
  readonly usage: string;
}

export type TargetPool<T extends object> = ReturnType<typeof createTargetPool<T>>;

// One pool per device and viewport. Reset also invalidates outstanding leases.
export function createTargetPool<T extends object>(
  create: (spec: TargetSpec) => T,
  destroy: (target: T) => void,
) {
  const idle = new Map<string, T[]>();
  const owned = new Set<T>();
  let disposed = false;

  function acquire(spec: TargetSpec) {
    if (disposed) throw new Error('Target pool disposed');
    const { width, height, format, usage } = spec;
    const key = JSON.stringify([width, height, format, usage]);
    const bucket = idle.get(key) ?? [];
    idle.set(key, bucket);
    const target = bucket.pop() ?? create(spec);
    owned.add(target);
    let released = false;
    return {
      target,
      release() {
        if (!released && owned.has(target)) bucket.push(target);
        released = true;
      },
    };
  }

  function reset() {
    idle.clear();
    for (const target of owned) {
      owned.delete(target);
      try {
        destroy(target);
      } catch {
        // Device loss can invalidate a handle before the remaining targets are released.
      }
    }
  }

  return {
    acquire, reset,
    get size() { return owned.size; },
    dispose() {
      disposed = true;
      reset();
    },
  };
}
