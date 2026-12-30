import { createSimulator } from './engine.mjs';
import { maps } from './arena.mjs';
import { combatSave } from './saved.mjs';
import { integer } from './units.mjs';

export function sweep(config, save, emit = () => {}) {
  const {
    maps: fields = maps,
    seeds = [99173],
    seconds = 30,
    team = 'hero',
    units = [
      { type: 'hero', team, ai: 'human', ...(save ? { fromSave: true } : {}) },
      { type: 'wolf_king', team: 'enemy' },
    ],
  } = config;
  if (Object.keys(config).some((k) => !['maps', 'seeds', 'seconds', 'team', 'units'].includes(k)))
    throw Error('Unknown sweep option');
  integer(seconds, 1, 600, 'seconds');
  for (const list of [fields, seeds, units])
    if (!Array.isArray(list) || !list.length) throw Error('Empty sweep');
  for (const list of [fields, seeds]) if (new Set(list).size !== list.length) throw Error('Duplicate trial');
  if (fields.some((m) => !maps.includes(m))) throw Error('Unknown map');
  for (const seed of seeds) integer(seed, 0, 4294967295, 'seed');
  if (!units.some((u) => u.team === team)) throw Error('Missing evaluation team');
  if (!!save !== units.some((u) => u.fromSave === true)) throw Error('Pair a save file with fromSave:true');
  const roster = units.map(({ fromSave, ...u }) => {
    if (fromSave !== undefined && fromSave !== true) throw Error('Invalid fromSave');
    return fromSave ? { ...u, saved: combatSave(save) } : u;
  });
  const sim = createSimulator(),
    rows = [];
  for (const map of fields)
    for (const seed of seeds) {
      const spec = { map, seed, seconds, units: roster };
      const { result, replay, diagnosis } = sim.run(spec, { replay: true, diagnose: true });
      const status = result.winner ? (result.winner === team ? 'won' : 'defeated') : diagnosis.cause;
      const row = { map, seed, seconds, status, diagnosis, result };
      emit(row, replay);
      rows.push(row);
    }
  return {
    team,
    rows,
    counts: Object.fromEntries(
      Object.entries(Object.groupBy(rows, (r) => r.status)).map(([key, list]) => [key, list.length]),
    ),
  };
}
