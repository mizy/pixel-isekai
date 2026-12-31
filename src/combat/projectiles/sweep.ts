import { contactTime, createTargetGrid, type Point } from '../../world';
import { airborneHeight, type Monster } from '../../data';

const bodies = Object.freeze({
  player: Object.freeze({ offset: 10, radius: 13 }),
  boss: Object.freeze({ offset: 20, radius: 24 }),
  monster: Object.freeze({ offset: 8, radius: 14 }),
});

export function projectileBody(kind: Monster['kind'] | 'human',launchT?:number) {
  const shape=kind === 'human' ? bodies.player : kind === 'goblin_king' ? bodies.boss : bodies.monster;
  return launchT ? {...shape,offset:shape.offset+airborneHeight({kind,launchT})} : shape;
}

// Keep stationary targets in their cells across batches. Refresh membership before tracing.
export function createProjectileSweep(identify: (target: Monster) => number) {
  const grid = createTargetGrid();
  function index(monsters: readonly Monster[]) {
    grid.begin();
    for (const m of monsters) {
      if (m.dead) continue;
      const {offset, radius} = projectileBody(m.kind,m.launchT);
      grid.update(identify(m), m.x, m.y - offset, radius);
    }
    grid.end();
  }
  function trace(
    start: Point,
    end: Point,
    player: Point | null,
    valid: (id: number) => boolean,
    solid: (x: number, y: number) => boolean,
    candidate?: Readonly<{ id: number; t: number }> | null,
    propTime=Infinity,
  ) {
    const target = player
      ? { id: 0, t: contactTime(start, end, { x: player.x, y: player.y - bodies.player.offset }, bodies.player.radius) }
      : candidate === undefined
        ? grid.first(start, end, valid)
        : candidate;
    const dx = end.x - start.x,
      dy = end.y - start.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
    const stop = Math.min(target?.t ?? Infinity,propTime);
    for (let i = 0; i <= steps; i++) {
      const t = Math.min(i / steps, stop);
      const x = start.x + dx * t,
        y = start.y + dy * t;
      if (solid(x, y)) return { kind: 'terrain' as const, x, y };
      if (t===propTime)return {kind:'prop' as const,x,y};
      if (target && t === stop) return { kind: 'actor' as const, x, y, id: target.id };
    }
    return null;
  }
  return Object.freeze({ index, trace, clear: grid.clear, collisionView: grid.collisionView });
}
