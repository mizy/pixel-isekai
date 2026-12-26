/**
 * Public typed fire-hit event contract for renderer subscribers.
 *
 * Ownership: the combat/simulation owner publishes events and owns the source.
 * The renderer is a subscriber only: it receives a read-only snapshot through
 * onFireHit and may only call the returned unsubscribe (or offFireHit).
 *
 * Allowed dependencies: none.
 */
export interface FireHitEvent {
  readonly element: 'fire' | 'ice';
  readonly position: Readonly<{ x: number; y: number }>;
  readonly id: number;
  readonly targetId: number;
  readonly damage: number;
  readonly tick: number;
}

/** Listener receives an immutable snapshot and must not mutate it. */
export type FireHitListener = (event: Readonly<FireHitEvent>) => void;

/**
 * Subscription-only source surface. It intentionally has no emit method so
 * consumers cannot publish on behalf of the owner.
 */
export interface FireHitSource {
  /** Register a listener and return the subscriber-owned cleanup function. */
  onFireHit(listener: FireHitListener): () => void;
  /** Compatibility unregister path; callers should prefer the returned cleanup. */
  offFireHit(listener: FireHitListener): void;
}

/** Resolves the source scoped to one scene id; called on scene switches. */
export type FireHitSourceProvider = (sceneId: string | undefined) => FireHitSource | null;
