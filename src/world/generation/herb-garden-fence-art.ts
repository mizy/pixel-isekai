import type { EnvAssets } from '../../assets';
import { PLACES, TILE, type WorldProp } from '../../data';
import { drawProp } from './props';
import { tileToWorld } from './tiles';

// Render only: the original authored props remain in the world query and
// spawn exclusion. The 32px-wide fence art used to cover the two walkable
// cells at the southern gate, making an actual opening look closed.
export function herbGardenFenceJob(p: WorldProp, env: EnvAssets | null) {
  if (p.kind !== 'fence') return undefined;
  const { tx, tz } = PLACES.herbGarden;
  if (p.y !== tileToWorld(tz + 10)) return undefined;
  if (p.x === tileToWorld(tx + 5)) return null; // visual pseudo-gate, no collision
  const previous = p.x === tileToWorld(tx + 3);
  const left = p.x === tileToWorld(tx + 4);
  const right = p.x === tileToWorld(tx + 7);
  if (!previous && !left && !right) return undefined;
  const edge = (tx + (right ? 7 : 5)) * TILE;
  const x0 = previous ? edge - TILE * 2 : left ? edge - TILE : edge;
  const x1 = right ? edge + TILE * 2 : edge;
  const y = Math.round(p.y);
  return {
    x0, x1, y0: y - 22, y1: y + 5, y, radius: 7,
    draw(c: CanvasRenderingContext2D) {
      c.save();
      c.beginPath();
      c.rect(x0, y - 22, x1 - x0, 27);
      c.clip();
      drawProp(c, p, env);
      if (previous) { c.restore(); return; }
      const post = left ? edge - 5 : edge;
      c.fillStyle = '#483522';
      c.fillRect(post, y - 14, 5, 15);
      c.fillStyle = '#986d44';
      c.fillRect(post + 1, y - 13, 3, 12);
      c.fillStyle = '#bfa17a';
      c.fillRect(post + 1, y - 14, 3, 2);
      c.restore();
    },
  };
}
