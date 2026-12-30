import { departure, sampleDeparture, type Departure, type ExitFrame } from '../../animation';
import { creatureSkin, type Assets } from '../../assets';
import { creatureId, type Monster } from '../../data';

// Only successful defeat commands enter this timeline. Suppression, streaming
// and arena teardown do not represent kills. Advance once per combat step.
export function createDepartures(sprites?: Assets['sprites']) {
  type Entry = Readonly<{ id: number; take: Departure; at: number }>;
  let clock = 0;
  let next = 1;
  const pending = new Set<Entry>();
  let paper: Entry | undefined;
  let cache: readonly (ExitFrame & { readonly id: number })[] | undefined;
  function capture(m: Readonly<Monster>) {
    const key = creatureId(m);
    const take = departure(m, key && sprites ? creatureSkin(sprites, key) : undefined);
    if (!take) return;
    const entry = { id: next++, at: clock, take };
    if (m.echo) paper = entry;
    else pending.add(entry);
    cache = undefined;
  }
  function advance(dt: number) {
    if (!(dt > 0 && Number.isFinite(dt))) return;
    clock += dt;
    if (!pending.size && !paper) return;
    for (const e of pending) if (clock - e.at + 1e-10 >= e.take.duration) pending.delete(e);
    if (paper && clock - paper.at + 1e-10 >= paper.take.duration) paper = undefined;
    cache = undefined;
  }
  function read() {
    if (!pending.size) return;
    if (!cache) {
      const result = [];
      for (const e of pending) {
        const pose = sampleDeparture(e.take, clock - e.at);
        if (pose) result.push(Object.freeze({ id: e.id, ...pose }));
      }
      cache = Object.freeze(result);
    }
    return cache;
  }
  function paperAt(offset = 0) {
    return paper && sampleDeparture(paper.take, clock - paper.at + offset);
  }
  function clear() {
    pending.clear();
    clock = 0;
    paper = cache = undefined;
  }
  return { capture, advance, time: () => clock, read, paperAt, clear };
}
