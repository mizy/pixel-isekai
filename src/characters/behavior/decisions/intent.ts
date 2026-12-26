import type { offset } from '../../movement/step';

type Target = ReturnType<typeof offset>;

export function monsterIntent(target: Target | null, cooldown: number) {
  if (!target) return { kind: 'roam' } as const;
  if (target.distance > 17) return { kind: 'chase', target } as const;
  return { kind: 'face', target, hit: cooldown <= 0 } as const;
}

export function eraserIntent(anchor: Target, player: Target, cooldown: number) {
  const touch = player.distance < 15 && cooldown <= 0;
  const chase = anchor.distance > 22;
  return { touch, chase, hitAnchor: !chase && !touch && cooldown <= 0 } as const;
}
