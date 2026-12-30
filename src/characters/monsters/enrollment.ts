import type { Monster } from '../../data';
import { createRowPool, type CpuArena } from '../../memory';

// A detached view can travel to a different roster. No global list holds actors,
// and reflecting the binding cannot reveal the private row or its owner.
const binding = Symbol('monster');
const access = Object.freeze({});
type Enrollment = { input: Monster; view: Monster; row: Monster; id: number; detached?: boolean };
type Bound = { [binding]?: WeakMap<object, Enrollment> };
function record(m: Monster) {
  const box = (m as Bound)[binding];
  if (!box) return;
  const entry: Enrollment | undefined = WeakMap.prototype.get.call(box, access);
  if (!entry || (entry.input !== m && entry.view !== m)) throw new TypeError('Invalid monster binding');
  return entry;
}

const dynamic = ['wildReaction','reactionAge','eliteCancelAge','thrustResult','launchT','eliteWindup', 'dead', 'moving', 'respawnT', 'dir', 'lastCrit', 'bossTelegraph', 'bossMove',
  'bossActive', 'bossPhase', 'bossActT', 'bossSlamT', 'bossChargeT', 'bossChargeX', 'bossChargeY', 'bossHitPlayer'] as const;

// Share accessors within one roster, without retaining the rows in their closures.
type Key = keyof Monster;
function descriptor(key: Key) {
  return {
    configurable: true,
    get(this: Monster) { return record(this)!.row[key]; },
    set(this: Monster, value: unknown) {
      const entry = record(this)!;
      if (entry.id) throw new TypeError('Enrolled monster is read-only');
      Reflect.set(entry.row, key, value);
    },
  };
}
function stage(input: Monster, fields: readonly Key[], accessors: Map<Key, PropertyDescriptor>) {
  if (!Object.isExtensible(input)) throw new TypeError('Monster is not extensible');
  const saved = Object.getOwnPropertyDescriptors(input);
  for (const d of Object.values(saved)) {
    if (!d.configurable || !('value' in d)) throw new TypeError('Invalid monster field');
  }
  const row = { ...input };
  const entry: Enrollment = { input, row, id: 0, view: new Proxy(input, {
    set: (target, key, value) => !entry.id && Reflect.set(target, key, value),
  }) };
  const keys = new Set([...Object.keys(input) as (keyof Monster)[], ...fields, ...dynamic]);
  function rollback() {
    Reflect.deleteProperty(input, binding);
    for (const key of keys) {
      if (Object.hasOwn(saved, key)) Object.defineProperty(input, key, saved[key]!);
      else Reflect.deleteProperty(input, key);
    }
  }
  try {
    for (const key of keys) {
      let d = accessors.get(key);
      if (!d) accessors.set(key, d = descriptor(key));
      d.enumerable = Object.hasOwn(saved, key) || fields.includes(key);
      Object.defineProperty(input, key, d);
    }
    Object.defineProperty(input, binding, { value: new WeakMap([[access, entry]]), configurable: true });
  } catch (error) {
    rollback();
    throw error;
  }
  return { entry, rollback };
}

/** Numeric monster columns owned by characters while a monster is enrolled. */
export const MONSTER_NUMERIC_FIELDS = Object.freeze([
  'x',
  'y',
  'hp',
  'attackCd',
  'attackT',
  'castT',
  'stunT',
  'idleT',
  'hurtT',
  'flashT',
  'animT',
  'targetX',
  'targetY',
] as const);

export type MonsterNumericField = (typeof MONSTER_NUMERIC_FIELDS)[number];

export function createEnrollments(arena: CpuArena, capacity: number) {
  const fields = MONSTER_NUMERIC_FIELDS;
  const accessors = new Map<Key, PropertyDescriptor>();
  const pool = createRowPool<MonsterNumericField, Monster>(arena, capacity, fields, 'readonly');
  const active = new Map<Monster, Enrollment>();
  let nextId = 1;
  const rows: Monster[] = [];
  function find(m: Monster) {
    const entry = active.get(m) ?? record(m);
    return entry && active.get(entry.row);
  }
  function enroll(entry: Enrollment) {
    const flags = entry.row.bossSummoned;
    if (flags && !Object.isFrozen(flags)) entry.row.bossSummoned = Object.freeze({ ...flags });
    entry.id = nextId++;
    active.set(entry.row, entry);
    if (entry.detached) {
      entry.detached = false;
      clearAction(entry.row);
    }
  }
  function attach(m: Monster): Readonly<Monster> {
    const prior = record(m);
    if (prior?.id && !active.has(prior.row)) throw new RangeError('Monster bound to another pool');
    if (prior?.id) {
      if (!pool.has(prior.row)) throw new RangeError('Expired monster enrollment');
      return prior.view;
    }
    if (pool.size() >= capacity) throw new RangeError('Session entity capacity exceeded');
    const prepared = prior ? undefined : stage(m, fields, accessors);
    const entry = prior ?? prepared!.entry;
    try {
      pool.attach(entry.row);
      if (prepared) Object.freeze(m);
    } catch (error) {
      pool.release(entry.row);
      prepared?.rollback();
      throw error;
    }
    enroll(entry);
    return entry.view;
  }
  function clearCues(m: Monster) {
    const entry = find(m);
    if (!entry) return;
    entry.row.wildReaction = undefined;
    entry.row.reactionAge = undefined;
    entry.row.eliteCancelAge = undefined;
    entry.row.thrustResult = undefined;
  }
  // Detached rows can be read as the last snapshot. Retire any pending
  // action on re-entry, when the new numeric row is bound and writable.
  function clearAction(m: Monster) {
    const row = find(m)!.row;
    clearCues(row);
    if (row.hurtT) pool.write(row, 'hurtT', 0);
    if (row.flashT) pool.write(row, 'flashT', 0);
    const locked = row.castT || row.attackT || row.eliteWindup || row.secondPounce ||
      row.bossTelegraph || row.bossChargeT || row.bossMove || row.bossSlamT;
    if (!locked) return;
    pool.write(row, 'attackT', 0);
    pool.write(row, 'castT', 0);
    if (row.eliteWindup) row.eliteWindup = 0;
    if (row.secondPounce) row.secondPounce = false;
    if (row.kind === 'goblin_king') {
      row.bossMove = null;
      row.bossTelegraph = row.bossChargeT = row.bossChargeX = row.bossChargeY = row.bossSlamT = 0;
    }
    pool.write(row, 'targetX', row.x);
    pool.write(row, 'targetY', row.y);
    row.moving = false;
  }
  function detach(entry: Enrollment) {
    clearCues(entry.row);
    entry.detached = true;
    active.delete(entry.row);
    entry.id = 0;
  }
  function release(m: Monster) {
    const entry = find(m);
    if (!entry || !pool.release(entry.row)) return false;
    detach(entry);
    return true;
  }
  function sync(world: readonly Monster[], dungeon?: readonly Monster[]) {
    let prepared: ReturnType<typeof stage>[] | undefined;
    let additions: Set<Enrollment> | undefined;
    try {
      for (let i = 0; i < world.length + (dungeon?.length ?? 0); ++i) {
        const m = i < world.length ? world[i] : dungeon![i - world.length];
        let entry = record(m);
        if (!entry) {
          const item = stage(m, fields, accessors);
          (prepared ??= []).push(item);
          entry = item.entry;
        }
        if (entry.id && !active.has(entry.row)) throw new RangeError('Monster bound to another pool');
        if (!entry.id) (additions ??= new Set()).add(entry);
        rows.push(entry.row);
      }
      pool.sync(rows);
    } catch (error) {
      prepared?.forEach(item => item.rollback());
      throw error;
    } finally {
      rows.length = 0;
    }
    if (active.size + (additions?.size ?? 0) !== pool.size()) {
      for (const entry of active.values()) if (!pool.has(entry.row)) detach(entry);
    }
    prepared?.forEach(({ entry }) => Object.freeze(entry.input));
    additions?.forEach(enroll);
  }
  return {
    attach, sync, release, clearCues, clearAction, size: pool.size,
    resetIds() { if (!active.size) nextId = 1; },
    id(m: Monster) {
      const entry = find(m);
      return entry && pool.has(entry.row) ? entry.id : 0;
    },
    has(m: Monster) {
      const entry = find(m);
      return !!entry && pool.has(entry.row);
    },
    row: (m: Monster) => find(m)!.row,
    read: (m: Monster, k: MonsterNumericField) => pool.read(find(m)!.row, k),
    write: (m: Monster, k: MonsterNumericField, value: number) => pool.write(find(m)!.row, k, value),
    releaseAll() {
      pool.releaseAll();
      for (const entry of active.values()) detach(entry);
    },
  };
}
