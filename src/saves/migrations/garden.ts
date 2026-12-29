import type { GardenSave, GardenHistory, GardenFact, Gardener } from '../../data';
import { rec, num, int } from '../validation/fields';

export function normalizeGarden(value: unknown): GardenSave | undefined {
  const raw = rec(value);
  const clock = num(raw.clock, -1, 0, 1e9);
  if (clock < 0) return;
  const timers: Record<string, number> = {};
  for (const plot of ['herb_0', 'herb_1', 'herb_2']) {
    const timer = num(rec(raw.timers)[plot], 0, 0, 24);
    if (timer) timers[plot] = timer;
  }
  function history(id: Gardener): GardenHistory {
    const h = rec(raw[id]);
    const facts: GardenFact[] = [];
    for (const item of Array.isArray(h.facts) ? h.facts.slice(-6) : []) {
      const { plot, at, source } = rec(item);
      if (typeof plot !== 'string' || !/^herb_[012]$/.test(plot) ||
          typeof at !== 'number' || !(at >= 0 && at <= clock && clock - at < 60)) continue;
      if (source === 'witness' || source === 'empty' || ((source === 'nico' || source === 'vera') && source !== id))
        facts.push({ plot, at, source });
    }
    const { result, pending, settled } = h;
    const outcome = result === 'kept' || result === 'missed' || result === 'explained' || result === 'madeUp'
      ? result : undefined;
    return {
      facts, trust: outcome ? int(h.trust, 0, -4, 4) : 0,
      ...(outcome ? { result: outcome, settled: num(settled, 0, 0, clock) } : {}),
      ...(typeof pending === 'number' && pending >= 0 && pending <= clock && clock - pending <= 32
        ? { pending } : {}),
    };
  }
  return { clock, vera: history('vera'), nico: history('nico'), timers };
}
