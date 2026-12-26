import type { Pickup } from '../data';
import type { createInventory } from '../inventory';

type Drop = Readonly<Pickup>;
type Credit = ReturnType<typeof createInventory>['grant'];

export function createDrops() {
  let active: readonly Drop[] = Object.freeze([]);
  let claiming = false;
  function spawn(item: Drop) {
    const drop = Object.freeze({ ...item });
    active = Object.freeze([...active, drop]);
    return drop;
  }

  function advance(dt: number) {
    if (claiming || !active.length || !Number.isFinite(dt) || dt <= 0) return;
    const next: Drop[] = [];
    for (const item of active) {
      const life = item.life - dt;
      if (Number.isFinite(life) && life > 0) next.push(Object.freeze({ ...item, life, bob: item.bob + 4 * dt }));
    }
    active = Object.freeze(next);
  }

  function claim(item: Drop, credit: Credit) {
    if (claiming || !active.includes(item) || !Number.isFinite(item.life) || item.life <= 0 ||
        !Number.isSafeInteger(item.amount) || item.amount <= 0) return null;
    claiming = true;
    try {
      const receipt = credit({ [item.kind]: item.amount });
      const entry = receipt[0];
      const index = active.indexOf(item);
      if (index < 0 || !entry || entry.item !== item.kind || entry.received <= 0) return null;
      const next = active.slice();
      const amount = item.amount - entry.received;
      if (amount > 0) next[index] = Object.freeze({ ...item, amount });
      else next.splice(index, 1);
      active = Object.freeze(next);
      return receipt;
    } finally {
      claiming = false;
    }
  }
  return Object.freeze({
    read: () => active, spawn, advance, claim,
    clear() { active = Object.freeze([]); },
  });
}
