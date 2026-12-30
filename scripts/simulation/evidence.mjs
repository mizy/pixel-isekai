import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

// Includes local uncommitted rules. No need for a clean checkout or a git subprocess.
export function rulesDigest() {
  const hash = createHash('sha256');
  for (const file of globSync(['src/**/*.ts', 'scripts/simulation/*.mjs', 'scripts/balance/runtime.mjs']).sort()) {
    hash.update(file).update('\0').update(readFileSync(file)).update('\0');
  }
  return hash.digest('hex');
}
export function firstDifference(previous, current) {
  for (const field of ['version', 'hz', 'spec', 'map', 'roster', 'keys']) {
    if (!isDeepStrictEqual(previous[field], current[field])) return { field };
  }
  const n = Math.max(previous.frames.length, current.frames.length);
  let event = 0, body = 0;
  for (let tick = 0; tick < n; tick++) {
    if (!isDeepStrictEqual(previous.frames[tick], current.frames[tick])) return { field: 'frame', tick };
    while (previous.bodyEvents?.[body]?.frame === tick || current.bodyEvents?.[body]?.frame === tick) {
      if (!isDeepStrictEqual(previous.bodyEvents?.[body], current.bodyEvents?.[body]))
        return { field:'bodyEvent',tick,body };
      body++;
    }
    while (previous.events[event]?.tick === tick || current.events[event]?.tick === tick) {
      if (!isDeepStrictEqual(previous.events[event], current.events[event]))
        return { field: 'event', tick, event };
      event++;
    }
  }
  if (body !== (previous.bodyEvents?.length??0) || body !== (current.bodyEvents?.length??0)) return { field:'bodyEvents' };
  if (event !== previous.events.length || event !== current.events.length) return { field: 'events' };
  return isDeepStrictEqual(previous.result, current.result) ? null : { field: 'result' };
}
export function aggregate(results) {
  const stats = new Map();
  for (const r of results)
    for (const u of r.units) {
      if (!stats.has(u.team))
        stats.set(u.team, { damage: 0, taken: 0, healing: 0, kills: 0, distance: 0, hits: 0 });
      const totals = stats.get(u.team);
      for (const k of Object.keys(totals)) totals[k] += u[k];
    }
  return Object.fromEntries(stats);
}
