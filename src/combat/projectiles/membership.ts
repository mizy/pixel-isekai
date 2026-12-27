import type { Projectile } from '../../data';

// Frozen membership is shared until a spawn, removal or scene change.
// Positions and lifetimes are advanced by the projectile registry.
export function createFlight() {
  let active: readonly Readonly<Projectile>[] = Object.freeze([]);
  function publish(next: Projectile[]) {
    active = Object.freeze(next);
  }
  let closed = false;
  return Object.freeze({
    dispose() { if (!closed) { closed = true; publish([]); } },
    read: () => active,
    clear() { if (!closed) publish([]); },
    append(...shots: Projectile[]) {
      if (closed || !shots.length) return;
      for (const shot of shots) if (!Object.isFrozen(shot)) Object.freeze(shot);
      publish(active.concat(shots));
    },
    retain(keep: (shot: Readonly<Projectile>) => boolean) {
      if (closed) return;
      const before = active;
      const kept = before.filter(keep);
      if (before === active && kept.length !== before.length) publish(kept);
    },
    finish(batch: readonly Projectile[], remaining: readonly Projectile[]) {
      if (closed || batch !== active || remaining.length > batch.length) return false;
      let cursor = 0;
      for (const shot of remaining) {
        while (cursor < batch.length && batch[cursor] !== shot) cursor++;
        if (cursor++ === batch.length) return false;
      }
      if (remaining.length !== batch.length) publish(remaining.slice());
      return true;
    },
  });
}
