// One frame is a value. Only the originating domains can apply simulation intents.
type Scalar = number | string | boolean;
type Traits = Readonly<Record<string, Scalar>>;
export type WorldEntity<T extends Traits = Traits> = Readonly<{
  id: string;
  space: string;
  x: number;
  y: number;
  traits: T;
  links?: Readonly<Record<string, string>>;
}>;
type Filter<T> = Readonly<Partial<T>>;
const cell = (value: number) => Math.floor(value / 64);
const compare = (a: WorldEntity, b: WorldEntity) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const valid = (id: unknown) => typeof id === 'string' && !!id.trim();
function matches<T extends Traits>(item: WorldEntity<T>, filter: Filter<T>) {
  return Object.keys(filter).every((k) => Object.hasOwn(item.traits, k) && item.traits[k] === filter[k]);
}

export function createEntityFrame<T extends Traits>(tick: number, input: readonly WorldEntity<T>[]) {
  if (!Number.isSafeInteger(tick) || tick < 0) throw new RangeError('Invalid tick');
  const index = new Map<string, WorldEntity<T>>();
  const buckets = new Map<string, WorldEntity<T>[]>();
  const key = (space: string, x: number, y: number) => space + '/' + x + '/' + y;
  for (const raw of input) {
    const { id, space, x, y } = raw;
    if (
      !valid(id) ||
      !valid(space) ||
      index.has(id) ||
      ![x, y].every((v) => Number.isFinite(v) && Number.isSafeInteger(cell(v)))
    )
      throw new RangeError('Invalid entity ' + id);
    if (!raw.traits || typeof raw.traits !== 'object' || Array.isArray(raw.traits))
      throw new TypeError('Invalid traits');
    const traits = Object.freeze({ ...raw.traits });
    for (const v of Object.values(traits)) {
      if (typeof v !== 'string' && typeof v !== 'boolean' && !Number.isFinite(v))
        throw new TypeError('Invalid component on ' + id);
    }
    const item = Object.freeze({ id, space, x, y, traits, links: Object.freeze({ ...raw.links }) });
    index.set(id, item);
    const k = key(space, cell(x), cell(y));
    const bucket = buckets.get(k) ?? [];
    bucket.push(item);
    buckets.set(k, bucket);
  }
  const rows = Object.freeze([...index.values()].sort(compare));
  for (const item of rows)
    for (const target of Object.values(item.links!))
      if (!index.has(target)) throw new RangeError('Missing entity ' + target);

  function select(filter: Filter<T>) {
    return Object.freeze(rows.filter((row) => matches(row, filter)));
  }
  function nearby(id: string, radius: number, filter: Filter<T>) {
    if (!Number.isFinite(radius) || radius < 0) throw new RangeError('Invalid radius');
    const origin = index.get(id);
    const result: WorldEntity<T>[] = [];
    if (!origin) return Object.freeze(result);
    const { space, x, y } = origin;
    function visit(items: readonly WorldEntity<T>[]) {
      for (const other of items)
        if (
          other.id !== id &&
          other.space === space &&
          Math.hypot(other.x - x, other.y - y) <= radius &&
          matches(other, filter)
        )
          result.push(other);
    }
    const left = cell(x - radius),
      right = cell(x + radius),
      top = cell(y - radius),
      bottom = cell(y + radius);
    if (
      (right - left + 1) * (bottom - top + 1) > rows.length ||
      ![left, right, top, bottom].every(Number.isSafeInteger)
    )
      visit(rows);
    else
      for (let i = left; i <= right; i++)
        for (let j = top; j <= bottom; j++) {
          const group = buckets.get(key(space, i, j));
          if (group) visit(group);
        }
    return Object.freeze(result.sort(compare));
  }
  function related(id: string, relation: string) {
    const links = index.get(id)?.links;
    return links && Object.hasOwn(links, relation) ? index.get(links[relation]) : undefined;
  }
  return Object.freeze({ tick, rows, get: (id: string) => index.get(id), related, select, nearby });
}
