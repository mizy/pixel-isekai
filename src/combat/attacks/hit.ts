/** Typed, one-shot combat event; all fields are snapshots taken during the simulation step. */
export interface HitEvent {
  readonly element: 'fire' | 'ice';
  readonly position: Readonly<{ x: number; y: number }>;
  readonly id: number;
  readonly targetId: number;
  readonly damage: number;
  readonly tick: number;
}

export type HitListener = (event: Readonly<HitEvent>) => void;

/** Public subscription-only surface. Publishing stays inside the combat owner. */
export interface FireHitSource {
  onFireHit(listener: HitListener): () => void;
  offFireHit(listener: HitListener): void;
}

/**
 * Subscriber-owned scope for one presentation lifecycle. Duplicate registration of
 * the same listener reuses one subscription; dispose removes every subscription.
 */
export type FireHitScope = ReturnType<typeof FireHitScope>;
export function FireHitScope(source: FireHitSource) {
  const subscriptions = new Map<HitListener, () => void>();
  let disposed = false;
  function onFireHit(listener: HitListener) {
    if (disposed) return () => {};
    const existing = subscriptions.get(listener);
    if (existing) return existing;
    let unsubscribe: (() => void) | undefined;
    const active = () => !disposed && subscriptions.get(listener) === off;
    const guarded: HitListener = event => { if (active()) listener(event); };
    function detach() {
      try {
        unsubscribe?.();
      } catch (error) {
        try { source.offFireHit(guarded); }
        catch (fallback) { throw new AggregateError([error, fallback], 'Hit cleanup failed'); }
        throw error;
      }
    }
    function off() {
      if (subscriptions.get(listener) !== off) return;
      subscriptions.delete(listener);
      detach();
    }
    subscriptions.set(listener, off);
    try {
      unsubscribe = source.onFireHit(guarded);
    } catch (error) {
      if (active()) subscriptions.delete(listener);
      try { source.offFireHit(guarded); }
      catch (fallback) { throw new AggregateError([error, fallback], 'Hit registration failed'); }
      throw error;
    }
    if (!active()) detach();
    return off;
  }
  function offFireHit(listener: HitListener) {
    subscriptions.get(listener)?.();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    const errors: unknown[] = [];
    for (const off of subscriptions.values()) {
      try { off(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, 'Hit cleanup failed');
  }
  return Object.freeze({ onFireHit, offFireHit, dispose });
}
