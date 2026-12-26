import { contactTime, createTargetGrid, type Point } from '../../world';
import type { Monster } from '../../data';

// The index is valid for one simulation step. Damage is settled by the caller.
export function createProjectileSweep(identify: (target: Monster) => number) {
  const grid = createTargetGrid();
  function index(monsters: readonly Monster[]) {
    grid.clear();
    for (const m of monsters) {
      if (m.dead) continue;
      const boss = m.kind === 'goblin_king';
      grid.add({ id: identify(m), x: m.x, y: m.y - (boss ? 20 : 8), radius: boss ? 24 : 14 });
    }
  }
  function trace(
    start: Point,
    end: Point,
    player: Point | null,
    valid: (id: number) => boolean,
    solid: (x: number, y: number) => boolean,
    candidate?: Readonly<{ id: number; t: number }> | null,
  ) {
    const target = player
      ? { id: 0, t: contactTime(start, end, { x: player.x, y: player.y - 10 }, 13) }
      : candidate === undefined
        ? grid.first(start, end, valid)
        : candidate;
    const dx = end.x - start.x,
      dy = end.y - start.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
    const stop = target?.t ?? Infinity;
    for (let i = 0; i <= steps; i++) {
      const t = Math.min(i / steps, stop);
      const x = start.x + dx * t,
        y = start.y + dy * t;
      if (solid(x, y)) return { kind: 'terrain' as const, x, y };
      if (target && t === stop) return { kind: 'actor' as const, x, y, id: target.id };
    }
    return null;
  }
  return Object.freeze({ index, trace, collisionView: grid.collisionView });
}
