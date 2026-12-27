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
      const before = active;
      for (const shot of shots) if (!Object.isFrozen(shot)) Object.freeze(shot);
      if (!closed && before === active) publish([...before, ...shots]);
    },
    retain(keep: (shot: Readonly<Projectile>) => boolean) {
      if (closed) return;
      const before = active;
      const kept = before.filter(keep);
      if (before === active && kept.length !== before.length) publish(kept);
    },
    finish(batch: readonly Projectile[], remaining: readonly Projectile[]) {
      if (closed || batch !== active) return false;
      const length = remaining.length;
      if (!Number.isSafeInteger(length) || length < 0 || length > batch.length) return false;
      const kept: Projectile[] | undefined = length === batch.length ? undefined : [];
      let cursor = 0;
      for (let i = 0; i < length; i++) {
        const shot = remaining[i];
        while (cursor < batch.length && batch[cursor] !== shot) cursor++;
        if (cursor++ === batch.length) return false;
        kept?.push(shot);
      }
      if (closed || batch !== active) return false;
      if (kept) publish(kept);
      return true;
    },
  });
}
