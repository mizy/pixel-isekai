import type { TargetPool, TargetSpec } from '../targets/pool';

export interface RenderPass<Frame, T> {
  readonly name: string;
  readonly reads: readonly string[];
  readonly writes: string;
  // Only sampled intermediate colors need explicit backing. Screen versions
  // represent ordered attachment loads, never a sample of the current output.
  readonly temporary?: TargetSpec;
  readonly draw: (frame: Frame, texture: (resource: string) => T) => void;
}

export function compileGraph<Frame, T extends object>(
  passes: readonly RenderPass<Frame, T>[],
  output: string,
  imports: readonly string[] = [],
) {
  const writers = new Map<string, RenderPass<Frame, T>>();
  for (const pass of passes) {
    if (writers.has(pass.writes) || imports.includes(pass.writes)) {
      throw new Error('Multiple writers for ' + pass.writes);
    }
    writers.set(pass.writes, pass);
  }

  const visiting = new Set<string>();
  const ordered = new Map<string, RenderPass<Frame, T>>();
  function visit(resource: string) {
    if (ordered.has(resource) || imports.includes(resource)) return;
    if (visiting.has(resource)) throw new Error('Render cycle at ' + resource);
    const pass = writers.get(resource);
    if (!pass) throw new Error('Missing writer for ' + resource);
    visiting.add(resource);
    pass.reads.forEach(visit);
    visiting.delete(resource);
    ordered.set(resource, pass);
  }
  visit(output);
  const live = [...ordered.values()];
  // Validate disconnected branches too, without scheduling them.
  for (const key of writers.keys()) visit(key);

  const last = new Map<string, number>();
  live.forEach((pass, index) => {
    last.set(pass.writes, index);
    for (const input of pass.reads) last.set(input, index);
  });
  const releases = live.map(() => new Set<string>());
  for (const [key, index] of last) {
    if (writers.get(key)?.temporary) releases[index].add(key);
  }

  function run(frame: Frame, pool: TargetPool<T>) {
    const active = new Map<string, ReturnType<typeof pool.acquire>>();
    try {
      for (const [index, pass] of live.entries()) {
        if (pass.temporary) active.set(pass.writes, pool.acquire(pass.temporary));
        pass.draw(frame, (key) => {
          const lease = active.get(key);
          if (!lease || (key !== pass.writes && !pass.reads.includes(key))) {
            throw new Error(pass.name + ' cannot access ' + key);
          }
          return lease.target;
        });
        for (const key of releases[index]) {
          active.get(key)!.release();
          active.delete(key);
        }
      }
    } finally {
      for (const lease of active.values()) lease.release();
    }
  }
  return { run };
}
