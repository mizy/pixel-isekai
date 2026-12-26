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
  const self = {
    source,
    subscriptions: new Map<HitListener, () => void>(),
    disposed: false,
    onFireHit(listener: HitListener): () => void {
      if (this.disposed) return () => {};
      let unsubscribe = this.subscriptions.get(listener);
      if (!unsubscribe) {
        unsubscribe = this.source.onFireHit(listener);
        this.subscriptions.set(listener, unsubscribe);
      }
      return () => this.remove(listener);
    },
    offFireHit(listener: HitListener): void {
      this.remove(listener);
    },
    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      for (const unsubscribe of this.subscriptions.values()) unsubscribe();
      this.subscriptions.clear();
    },
    remove(listener: HitListener): void {
      const unsubscribe = this.subscriptions.get(listener);
      if (!unsubscribe) return;
      this.subscriptions.delete(listener);
      unsubscribe();
    },
  };

  return self;
}
