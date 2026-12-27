import { TILE, WORLD } from '../../data';
import type { World } from '../../world';

type Terrain = Pick<World, 'circleBlocked' | 'tileKindAt' | 'playerSpawn'> & {
  readonly navigation?: Partial<Pick<World['navigation'], 'reachable'>>;
};

// Only for a blocked first-page land save. Explore the footprint up to its first
// walkable edge, never stepping through a water tile or a second open area.
export function nearbySaveLanding(world: Terrain, px: number, py: number) {
  if (!world.navigation?.reachable) return;
  const tx = Math.floor(px / TILE), tz = Math.floor(py / TILE);
  const limit = 8;
  const queue = [{ tx, tz }];
  const seen = new Set<number>();
  let best: { x: number; y: number } | undefined;
  let distance = Infinity;
  const home = world.playerSpawn;
  for (let i = 0; i < queue.length; i++) {
    const { tx: a, tz: b } = queue[i]!;
    const x = (a + 0.5) * TILE, y = (b + 0.5) * TILE;
    if (x < 24 || x > WORLD - 24 || y < 24 || y > WORLD - 24) continue;
    if (Math.max(Math.abs(a - tx), Math.abs(b - tz)) > limit) continue;
    const key = b * (WORLD / TILE) + a;
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = world.tileKindAt(a, b);
    if (kind === 'water' || kind === 'void') continue;
    if (world.circleBlocked(x, y, 6)) {
      queue.push({ tx: a, tz: b - 1 }, { tx: a - 1, tz: b }, { tx: a + 1, tz: b }, { tx: a, tz: b + 1 });
      continue;
    }
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < distance && world.navigation.reachable(home.x, home.y, x, y)) {
      best = { x, y };
      distance = d;
    }
  }
  return best;
}
