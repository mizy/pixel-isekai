import type { FireHitEvent, FireHitListener, FireHitSource } from './events';

/**
 * Owns one renderer's fire-hit subscription lifecycle.
 *
 * Input: a subscription-only FireHitSource (or null to clear).
 * Output: none; bound hits are forwarded to the supplied callback.
 * Side effects: registers/unregisters exactly one listener on the source.
 * State ownership: this class owns the active source reference and unsubscribe.
 * Allowed dependencies: ./events only.
 */
export type FireHitSubscription = ReturnType<typeof FireHitSubscription>;
export function FireHitSubscription(onHit: (event: Readonly<FireHitEvent>) => void) {
  const self = {
    onHit,
    source: null as FireHitSource | null,
    unsubscribe: null as (() => void) | null,
    disposed: false,
    listener: onHit as FireHitListener,
    bind(source: FireHitSource | null): void {
      if (this.disposed || source === this.source) return;
      this.unbind();
      if (!source) return;
      this.source = source;
      try {
        const cleanup = source.onFireHit(this.listener);
        this.unsubscribe = typeof cleanup === 'function' ? cleanup : () => source.offFireHit(this.listener);
      } catch (error) {
        this.source = null;
        throw error;
      }
    },
    reset(): void {
      if (this.disposed) return;
      const source = this.source;
      if (!source) return;
      this.unbind();
      this.bind(source);
    },
    unbind(): void {
      const cleanup = this.unsubscribe;
      this.unsubscribe = null;
      this.source = null;
      if (!cleanup) return;
      try {
        cleanup();
      } catch {
        // Teardown is best-effort; a destroyed source may already be closed.
      }
    },
    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      this.unbind();
    },
  };

  return Object.freeze({
    bind: self.bind.bind(self),
    reset: self.reset.bind(self),
    dispose: self.dispose.bind(self),
  });
}
