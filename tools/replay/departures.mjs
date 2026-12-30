import { departure, sampleDeparture } from '../../src/animation/index.ts';
import { creatureId } from '../../src/data/index.ts';

// Index the pose at the recorded defeat, never the actor at the current seek
// position. Seeking backwards and switching files require no live timers.
export function exitTrack({ frames, events, hz, result }, reader, skinFor) {
  const at = (tick) => frames[tick].clock ?? tick;
  const byId = new Map();
  let finish = at(result.ticks);
  const cursor = reader.fork();
  for (const { tick, target, kind } of events) {
    if ((kind !== 'death' && kind !== 'dismiss') || byId.has(target)) continue;
    const m = cursor.unitAt(tick, target);
    if (!m || m.hp !== 0 || m.kind === 'human' || (kind === 'dismiss' && !m.echo)) continue;
    const id = creatureId(m);
    const take = id && departure(m, skinFor(id));
    if (!take) continue;
    byId.set(target, { tick, take });
    finish = Math.max(finish, at(tick) + hz * take.duration);
  }
  return {
    tail: finish - at(result.ticks),
    sample(tick, clock) {
      const poses = [];
      for (const e of byId.values()) {
        if (e.tick > tick) continue;
        const pose = sampleDeparture(e.take, (clock - at(e.tick)) / hz);
        if (pose) poses.push(pose);
      }
      return poses;
    },
  };
}
