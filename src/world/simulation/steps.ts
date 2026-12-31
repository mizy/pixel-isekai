import { createEntityFrame, type WorldEntity } from './entities';

export type EntityFrame = ReturnType<typeof createEntityFrame>;
type Fields<T> = Readonly<Record<string, T | null>>;
export type EntityChange =
  | Readonly<{ spawn: WorldEntity }>
  | Readonly<{ remove: string }>
  | Readonly<{
      id: string;
      position?: Readonly<{ space: string; x: number; y: number }>;
      traits?: Fields<number | string | boolean>;
      links?: Fields<string>;
    }>;
export type EntitySystem = (frame: EntityFrame) => readonly EntityChange[];
export type EntitySnapshot = Readonly<{ tick: number; rows: readonly WorldEntity[] }>;

// Every writer observes the same input. Conflicting ownership rejects the entire tick.
function apply(frame: EntityFrame, changes: readonly EntityChange[]) {
  const next = new Map(frame.rows.map((e) => [e.id, e]));
  const writes = new Map<string, Set<string>>();
  function claim(id: string, key: string) {
    const keys = writes.get(id) ?? new Set<string>();
    if (keys.has(key) || keys.has('*') || (key === '*' && keys.size))
      throw Error('Conflicting writes ' + id + ' ' + key);
    keys.add(key);
    writes.set(id, keys);
  }
  function merge<T extends number | string | boolean>(
    id: string,
    kind: string,
    base: Readonly<Record<string, T>>,
    delta?: Fields<T>,
  ) {
    if (!delta) return base;
    const values = new Map(Object.entries(base));
    for (const [key, value] of Object.entries(delta)) {
      if (!key.trim()) throw Error('Invalid field');
      claim(id, kind + '/' + key);
      if (value === null) values.delete(key);
      else values.set(key, value);
    }
    return Object.fromEntries(values);
  }
  for (const change of changes) {
    if ('spawn' in change) {
      const { spawn } = change;
      if (frame.get(spawn.id)) throw Error('Duplicate entity ' + spawn.id);
      claim(spawn.id, '*');
      next.set(spawn.id, spawn);
      continue;
    }
    const id = 'remove' in change ? change.remove : change.id;
    const before = next.get(id);
    if (!before || !frame.get(id)) throw Error('Missing entity ' + id);
    if ('remove' in change) {
      claim(id, '*');
      next.delete(id);
      continue;
    }
    const { position, traits, links } = change;
    if (position) claim(id, 'position');
    const { space, x, y } = position ?? before;
    next.set(id, {
      id,
      space,
      x,
      y,
      traits: merge(id, 'traits', before.traits, traits),
      links: merge(id, 'links', before.links ?? {}, links),
    });
  }
  return createEntityFrame(frame.tick + 1, [...next.values()]);
}

// Simulation owns independent values. Live registry tokens never cross the boundary.
export function createEntitySimulation(initial: EntitySnapshot, systems: readonly EntitySystem[] = []) {
  let frame: EntityFrame | undefined = createEntityFrame(initial.tick, initial.rows);
  const rules = [...systems];
  let running = false;
  function read() {
    if (!frame) throw Error('Disposed simulation');
    return frame;
  }
  function snapshot(): EntitySnapshot {
    const { tick, rows } = read();
    return Object.freeze({ tick, rows });
  }
  function step(expected: EntityFrame, commands: readonly EntityChange[] = []) {
    const before = read();
    if (running || before !== expected) throw Error('Stale simulation step');
    running = true;
    try {
      const edits = [...commands];
      for (const rule of rules) {
        const changes = rule(before);
        if (!frame) throw Error('Disposed simulation');
        for (const change of changes) edits.push(change);
      }
      const after = apply(before, edits);
      if (frame !== before) throw Error('Cancelled simulation step');
      frame = after;
      return after;
    } finally {
      running = false;
    }
  }
  function dispose() {
    frame = undefined;
    rules.length = 0;
  }
  return Object.freeze({ read, snapshot, step, dispose });
}
