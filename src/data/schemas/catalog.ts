/** Freeze every level of an authored JSON tree once, before publishing aliases. */
export function freezeData<T extends object>(value: T): Readonly<T> {
  for (const item of Object.values(value)) {
    if (item && typeof item === 'object') freezeData(item);
  }
  return Object.freeze(value);
}

export type Definition = Readonly<{ id: string; references?: readonly string[] }>;

export function createCatalog<T extends Definition>(rows: readonly T[]) {
  const records = new Map<string, T>();
  for (const row of rows) {
    if (!row.id.trim() || records.has(row.id)) throw new Error('Invalid or duplicate ID: ' + row.id);
    records.set(row.id, structuredClone(row));
  }
  const checked = new Set<string>();
  const visiting = new Set<string>();
  function visit(id: string) {
    if (checked.has(id)) return;
    const entry = records.get(id);
    if (!entry) throw new Error('Unknown content: ' + id);
    if (visiting.has(id)) throw new Error('Content dependency cycle: ' + id);
    visiting.add(id);
    entry.references?.forEach(visit);
    visiting.delete(id);
    checked.add(id);
  }
  for (const id of records.keys()) visit(id);
  return Object.freeze({
    has: (id: string) => records.has(id),
    get: (id: string) => structuredClone(records.get(id)),
  });
}
