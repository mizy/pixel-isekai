import { sessionPort } from './ports';
import { createActivitySchedule } from '../../characters';
import { townWeather, townRoutes, type Interactable } from '../../data';
import type { PlayState } from './state';
import { protectsStarterBridge } from './pages';

export const npcActivityPort = sessionPort(
  ['day','pages','capturedStrongholds','hours','quest','flags', 'world', 'player', 'npcs', 'residents', 'rng', 'interactables'],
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
    // A close page object should not lose to any ordinary object merely because its source is different.
    // Preserve the old ordinary pick on exact ties and each owner's eligibility/radius.
    const page = session.pages.nearest(p, session.capturedStrongholds().length, session.day, session.hours,
      protectsStarterBridge(session.quest.stage, session.flags.firstKill));
    return page && Math.hypot(page.x - p.x, page.y - p.y) < bestD ? page : best;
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
    const { rain } = townWeather(session.hours);
    for (const n of session.npcs) {
      // A walker can choose a new destination and consume behavior RNG this tick.
      const dt = schedule(n, session.player, elapsed, !!(n.wander || n.customClip || n.animT || n.hurtT || n.flashT));
      if (dt === null) continue;
      session.residents.advance(n, session.player, dt, rain ? (n.id === "pip" ? 20 : 10) : session.hours, navigation);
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
