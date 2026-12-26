import { STRONGHOLDS, strongholdAnchorPos } from '../../../data';

export function nearestAnchor(
  x: number,
  y: number,
  onlyUncaptured: boolean,
  strongholds: Readonly<Record<string, Readonly<{ captured: boolean }>>>,
) {
  let best: Readonly<{ x: number; y: number; label: string }> | null = null;
  let bestD = Infinity;
  for (const def of STRONGHOLDS) {
    if (strongholds[def.id]!.captured === onlyUncaptured) continue;
    const pos = strongholdAnchorPos(def);
    const distance = Math.hypot(pos.x - x, pos.y - y);
    if (distance < bestD) {
      bestD = distance;
      best = { x: pos.x, y: pos.y, label: def.name };
    }
  }
  return best && Object.freeze(best);
}
