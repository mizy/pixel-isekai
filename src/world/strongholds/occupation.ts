import { STRONGHOLDS, STABILITY_MAX, type StrongholdId, type StrongholdSave } from '../../data';

type Records = Record<StrongholdId, StrongholdSave>;
export function freshStrongholds(): Record<StrongholdId, StrongholdSave> {
  const out = {} as Record<StrongholdId, StrongholdSave>;
  for (const s of STRONGHOLDS) {
    out[s.id] = {
      captured: false,
      stability: 0,
      anchorLevel: 1,
      nextYieldAbs: 0,
      lastTideAbs: -999,
      supplyReadyAbs: 0,
    };
  }
  return out;
}

export function createOccupation() {
  let rows = freshStrongholds();
  let version = 0;
  const views = {} as Record<StrongholdId, Readonly<StrongholdSave>>;
  for (const { id } of STRONGHOLDS) {
    const view = {} as StrongholdSave;
    for (const key of Object.keys(rows[id]) as (keyof StrongholdSave)[]) {
      Object.defineProperty(view, key, { enumerable: true, get: () => rows[id][key] });
    }
    views[id] = Object.freeze(view);
  }
  function change(id: StrongholdId, fields: Partial<StrongholdSave>) {
    if (closed) return;
    Object.assign(rows[id], fields);
    version++;
  }
  let closed = false;
  return Object.freeze({
    dispose() { if (!closed) { closed = true; version++; } },
    view: Object.freeze(views),
    restore(data: Records = freshStrongholds()) {
      if (closed) return;
      const next = freshStrongholds();
      for (const { id } of STRONGHOLDS) next[id] = { ...data[id] };
      rows = next;
      version++;
    },
    capture(id: StrongholdId, nextYieldAbs: number) {
      change(id, { captured: true, stability: STABILITY_MAX[rows[id].anchorLevel as 1 | 2], nextYieldAbs, supplyReadyAbs: 0 });
    },
    lose(id: StrongholdId) { change(id, { captured: false, stability: 0, nextYieldAbs: 0 }); },
    fortify(id: StrongholdId) { change(id, { anchorLevel: 2, stability: STABILITY_MAX[2] }); },
    supply(id: StrongholdId, supplyReadyAbs: number) { change(id, { supplyReadyAbs }); },
    schedule(id: StrongholdId, nextYieldAbs: number) { change(id, { nextYieldAbs }); },
    tide(id: StrongholdId, lastTideAbs: number) { change(id, { lastTideAbs }); },
    adjust(id: StrongholdId, delta: 1 | -1) {
      const row = rows[id];
      change(id, { stability: Math.max(0, Math.min(STABILITY_MAX[row.anchorLevel as 1 | 2], row.stability + delta)) });
    },
    prepareRepair(id: StrongholdId, stability: number) {
      const before = rows[id].stability;
      const expected = version;
      let applied = false;
      const valid = () => !closed && expected === version && Number.isInteger(stability) &&
        stability >= before && stability <= STABILITY_MAX[rows[id].anchorLevel as 1 | 2];
      return {
        valid,
        apply() {
          if (!valid()) throw Error('Stale repair');
          change(id, { stability });
          applied = true;
        },
        rollback() {
          if (applied && version === expected + 1 && rows[id].stability === stability) change(id, { stability: before });
        },
      };
    },
  });
}
