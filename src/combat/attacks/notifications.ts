import type { HitEvent, HitListener } from './hit';

type Position = Readonly<{ x: number; y: number }>;

// One owner per scene. Only the owner receives the settlement command.
// Presentations receive events, which has no command or publication surface.
export function createCombat<T>(rules: {
  tick: () => number;
  identify: (target: T) => number;
  damage: (target: T, amount: number, critical: boolean) => number | null;
}) {
  const listeners = new Map<HitListener, symbol>();
  const resolved = new WeakSet<object>();
  let destroyed = false,
    sequence = 0,
    epoch = 0;

  function onHit(listener: HitListener) {
    if (destroyed) return () => {};
    const token = listeners.get(listener) ?? Symbol();
    listeners.set(listener, token);
    return () => {
      if (listeners.get(listener) === token) listeners.delete(listener);
    };
  }
  function offHit(listener: HitListener) {
    listeners.delete(listener);
  }
  const events = Object.freeze({ onHit, offHit, onFireHit: onHit, offFireHit: offHit });
  function resolveFire(projectile: object, target: T, position: Position, damage: number, critical = false) {
    if (
      destroyed ||
      resolved.has(projectile) ||
      !Number.isFinite(position.x) ||
      !Number.isFinite(position.y) ||
      !Number.isSafeInteger(damage) ||
      damage <= 0
    )
      return false;
    const before = epoch;
    const targetId = rules.identify(target);
    resolved.add(projectile);
    const applied = rules.damage(target, damage, critical);
    if (applied === null || applied <= 0) return false;
    if (epoch !== before || destroyed) return true;
    const event: HitEvent = Object.freeze({
      element: 'fire',
      position: Object.freeze({ x: position.x, y: position.y }),
      damage: applied,
      id: ++sequence,
      targetId,
      tick: rules.tick(),
    });
    for (const [listener, token] of [...listeners]) {
      if (listeners.get(listener) !== token) continue;
      try {
        listener(event);
      } catch (error) {
        console.error('Hit listener failed', error);
      }
    }
    return true;
  }
  function cancel(projectile: object) {
    resolved.add(projectile);
  }
  function enterScene() {
    epoch++;
    listeners.clear();
  }
  function destroy() {
    destroyed = true;
    enterScene();
  }
  return Object.freeze({
    listenerCount: () => listeners.size,
    sceneGeneration: () => epoch,
    events,
    resolveFire,
    cancel,
    enterScene,
    destroy,
  });
}
