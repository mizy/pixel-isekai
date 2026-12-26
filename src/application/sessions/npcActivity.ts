import { sessionPort } from './ports';
import { createActivitySchedule } from '../../characters';
import { townRoutes, type Interactable } from '../../data';
import type { PlayState } from './state';

export const npcActivityPort = sessionPort(
  ['hours', 'world', 'player', 'npcs', 'residents', 'rng', 'interactables'],
  [],
);

export function createNpcActivity(
  session: ReturnType<typeof npcActivityPort>,
) {
  function findInteractable(): Interactable | null {
    const p = session.player;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of session.interactables) {
      if (it.kind === 'herb' && !it.herbActive) continue;
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      if (d <= it.r + 4 && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    return best;
  }

  const navigation = {
    routes: townRoutes,
    sample: () => session.rng.behavior(),
    blocked: (fromX: number, fromY: number, x: number, y: number, radius: number) =>
      session.world.circleBlocked(x, y, radius) || !session.world.navigation.reachable(fromX, fromY, x, y),
    move: (point: { x: number; y: number }, dx: number, dy: number, radius: number) =>
      session.world.moveWithCollision(point, dx, dy, radius),
  };

  const schedule = createActivitySchedule();
  function updateNpcs(elapsed: number): void {
    if (!Number.isFinite(elapsed) || elapsed < 0) return;
    for (const n of session.npcs) {
      const dt = schedule(n, session.player, elapsed);
      if (dt === null) continue;
      session.residents.advance(n, session.player, dt, session.hours, navigation);
    }
  }

  function pickNpcTarget(n: PlayState['npcs'][number]): void {
    session.residents.pick(n, session.hours, navigation);
  }
  return {
    findInteractable,
    updateNpcs,
    pickNpcTarget,
  };
}
