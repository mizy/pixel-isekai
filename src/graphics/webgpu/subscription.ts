import type { FireHitListener, FireHitSource } from './events';

export type FireHitSubscription = ReturnType<typeof FireHitSubscription>;

/** Per-renderer subscription. Invalidate the listener before invoking external cleanup. */
export function FireHitSubscription(onHit: FireHitListener) {
  let disposed = false;
  let current: { source: FireHitSource; cleanup?: () => void } | null = null;

  function unbind() {
    const old = current;
    current = null;
    try {
      old?.cleanup?.();
    } catch {
      // A closed source may reject cleanup. Its old listener is already inert.
    }
  }

  function bind(source: FireHitSource | null) {
    if (disposed || source === current?.source) return;
    unbind();
    if (!source || disposed || current) return;
    const binding = { source };
    current = binding;
    const listener: FireHitListener = (event) => {
      if (current === binding && !disposed) onHit(event);
    };
    try {
      const release = source.onFireHit(listener);
      const cleanup = typeof release === 'function' ? release : () => source.offFireHit(listener);
      // A synchronous source can trigger disposal or replacement during registration.
      if (current === binding) current.cleanup = cleanup;
      else cleanup();
    } catch (error) {
      if (current === binding) current = null;
      throw error;
    }
  }

  function reset() {
    const source = current?.source;
    if (!source) return;
    unbind();
    if (!current) bind(source);
  }

  function dispose() {
    disposed = true;
    unbind();
  }

  return Object.freeze({ bind, reset, dispose });
}
