import type { HitEvent, HitListener } from './hit';

type Position = Readonly<{ x: number; y: number }>;

// One owner per scene. Only the owner receives the settlement command.
// Presentations receive events, which has no command or publication surface.
export function createCombat<T>(rules: {
  tick: () => number;
  identify: (target: T) => number;
  accept?: (projectile: object, target: T) => boolean;
  damage: (target: T, amount: number, critical: boolean, element: HitEvent['element'], projectile: object) => number | null;
}) {
  const listeners = new Map<HitListener, symbol>();
  const resolved = new WeakSet<object>();
  let dispatching = false;
  let settling = false;
  let destroyed = false,
    sequence = 0,
    epoch = 0;

  function source(scene: number) {
    function onHit(listener: HitListener) {
      if (destroyed || scene !== epoch) return () => {};
      const token = listeners.get(listener) ?? Symbol();
      listeners.set(listener, token);
      return () => {
        if (listeners.get(listener) === token) listeners.delete(listener);
      };
    }
    function offHit(listener: HitListener) {
      if (!destroyed && scene === epoch) listeners.delete(listener);
    }
    return Object.freeze({ onHit, offHit, onFireHit: onHit, offFireHit: offHit });
  }
  let events = source(epoch);
  function resolver(scene: number) {
    return (projectile: object, target: T, position: Position, damage: number, critical = false,
      element: HitEvent['element'] = 'fire') => resolve(scene, projectile, target, position, damage, critical, element);
  }
  let resolveFire = resolver(epoch);
  function resolve(scene: number, projectile: object, target: T, position: Position, damage: number,
    critical: boolean, element: HitEvent['element']) {
    if (
      destroyed || dispatching || settling || scene !== epoch || (element !== 'fire' && element !== 'ice') ||
      resolved.has(projectile) ||
      !Number.isSafeInteger(damage) ||
      damage <= 0 || !projectile || typeof projectile !== 'object'
    ) return false;
    let targetId: number;
    let event: HitEvent;
    settling = true;
    try {
      const { x, y } = position;
      if (!Number.isFinite(x) || !Number.isFinite(y) || destroyed || scene !== epoch) return false;
      if (rules.accept?.(projectile, target) === false || destroyed || scene !== epoch) return false;
      targetId = rules.identify(target);
      if (destroyed || scene !== epoch || resolved.has(projectile)) return false;
      const applied = rules.damage(target, damage, critical, element, projectile);
      if (applied === null || !Number.isFinite(applied) || applied <= 0) return false;
      resolved.add(projectile);
      if (epoch !== scene || destroyed) return true;
      const tick = rules.tick();
      if (epoch !== scene || destroyed) return true;
      event = Object.freeze({
        element, position: Object.freeze({ x, y }), damage: applied, id: ++sequence, targetId, tick,
      });
    } finally {
      settling = false;
    }
    for (const [listener, token] of [...listeners]) {
      if (epoch !== scene || destroyed) break;
      if (listeners.get(listener) !== token) continue;
      try {
        dispatching = true;
        listener(event);
      } catch (error) {
        console.error('Hit listener failed', error);
      } finally {
        dispatching = false;
      }
    }
    return true;
  }
  function cancel(projectile: object) {
    resolved.add(projectile);
  }
  function enterScene() {
    resolveFire = resolver(++epoch);
    events = source(epoch);
    listeners.clear();
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    enterScene();
  }
  return Object.freeze({
    notifying: () => dispatching,
    listenerCount: () => listeners.size,
    sceneGeneration: () => epoch,
    get events() { return events; },
    get resolveFire() { return resolveFire; },
    cancel,
    enterScene,
    destroy,
  });
}
