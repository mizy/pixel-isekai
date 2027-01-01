import { residentIntent, residentVisible, type ResidentMemory } from '../../characters';
import { townDisposition } from '../../data';
import type { EntityFrame, WorldEntity } from '../../world';

type Sight = (x: number, y: number, r: number) => boolean;
// First everyone observes. Then nearby witnesses can warn others, once, without relaying rumors.
export function decideResidents(
  frame: EntityFrame,
  space: string,
  blocked: Sight,
  dt: number,
  previous: (n: WorldEntity) => ResidentMemory | undefined,
  focus: (n: WorldEntity) => ReturnType<typeof residentIntent>['attention'] | undefined = () => undefined,
  destination?:(n:WorldEntity)=>WorldEntity|undefined,
) {
  const actors = frame.select({ resident: true }).filter((n) => n.space === space);
  const player = frame.select({ player: true }).find((p) => p.space === space);
  const results = new Map<string, ReturnType<typeof residentIntent>>();
  function choose(n: WorldEntity, report?: ResidentMemory) {
    const t = n.traits;
    const defaults = townDisposition(String(t.identity ?? n.id));
    const profile = {
      mobile: t.mobile === true,
      vigilant: t.vigilant === undefined ? defaults.vigilant : t.vigilant === true,
      caution: Number(t.caution ?? defaults.caution),
      sight: Number(t.sight ?? defaults.sight),
      reaction: Number(t.reaction ?? defaults.reaction),
      interest: Number(t.interest ?? defaults.interest),
    };
    const hazards = frame.nearby(n.id, profile.sight, { threat: true });
    const heading =
      typeof t.faceX === 'number' && typeof t.faceY === 'number' ? { x: t.faceX, y: t.faceY } : undefined;
    const neighbors = hazards.length
      ? frame
          .nearby(n.id, Math.min(64, profile.sight), { resident: true })
          .filter((p) => residentVisible(n, p, blocked, profile.sight))
          .map((p) => ({
            x: p.x,
            y: p.y,
            id: p.id,
            vigilant:
              p.traits.vigilant === undefined
                ? townDisposition(String(p.traits.identity ?? p.id)).vigilant
                : p.traits.vigilant === true,
          }))
      : [];
    return residentIntent(n, profile, player, hazards, blocked, previous(n), dt, report, {
      destination:destination?.(n),
      heading,
      neighbors,
      attention: focus(n),
    });
  }
  const direct = new Map<string, ResidentMemory>();
  for (const n of actors) {
    const result = choose(n);
    results.set(n.id, result);
    if (result.memory && result.witnessed) direct.set(n.id, result.memory);
  }
  if (direct.size)
    for (const n of actors) {
      if (results.get(n.id)?.memory) continue;
      for (const other of frame.nearby(n.id, 32, { resident: true })) {
        const witness = direct.get(other.id);
        if (!witness || !residentVisible(n, other, blocked, 32)) continue;
        const result = choose(n, { last: witness.last, seconds: dt + 1, source: other.id });
        if (result.memory) {
          results.set(n.id, result);
          break;
        }
      }
    }
  return (id: string) => results.get(id);
}
