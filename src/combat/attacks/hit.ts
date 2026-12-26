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
    const unsubscribe = source.onFireHit(listener);
    const off = () => {
      if (subscriptions.get(listener) !== off) return;
      subscriptions.delete(listener);
      unsubscribe();
    };
    subscriptions.set(listener, off);
    return off;
  }
  function offFireHit(listener: HitListener) {
    subscriptions.get(listener)?.();
  }
  function dispose() {
    disposed = true;
    for (const off of subscriptions.values()) off();
  }
  return Object.freeze({ onFireHit, offFireHit, dispose });
}
