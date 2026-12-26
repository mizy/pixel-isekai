import type { Interactable } from '../../data';
import { npcTurn, npcStride, npcDestination } from '../../characters';
import { townRoutes } from '../../data';
import type { PlayState } from './state';

export function createNpcActivity(
  session: Pick<PlayState, 'player' | 'interactables' | 'npcs' | 'rng' | 'pickNpcTarget' | 'world' | 'hours'>,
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

  const sample = () => session.rng.behavior();


  function updateNpcs(dt: number): void {
    for (const n of session.npcs) {
      const { state, step, choose } = npcTurn(n, session.player, dt, sample);
      Object.assign(n, state);
      if (choose) session.pickNpcTarget(n);
      if (!step) continue;
      const { x, y } = n;
      session.world.moveWithCollision(n, step.vx, step.vy, step.radius);
      const stride = npcStride(step, Math.hypot(n.x - x, n.y - y), n.animT, !!townRoutes[n.id]);
      if (stride.choose) session.pickNpcTarget(n);
      Object.assign(n, stride.state);
    }
  }

  function pickNpcTarget(n: PlayState['npcs'][number]): void {
    const blocked = (x: number, y: number, r: number) =>
      session.world.circleBlocked(x, y, r) || !session.world.navigation.reachable(n.x, n.y, x, y);
    Object.assign(n, npcDestination(n, townRoutes[n.id], session.hours, sample, blocked));
  }
  return {
    findInteractable,
    updateNpcs,
    pickNpcTarget,
  };
}
