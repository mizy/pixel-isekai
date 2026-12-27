import {
  COLOR, H, PLACES, POIS, STRONGHOLDS, STRONGHOLD_BY_ID, TILE, W, strongholdAnchorPos, type StrongholdId,
} from '../../data';
import type { UiMarker } from '../hud/status';

type Point = Readonly<{ x: number; y: number }>;

export type MapFacts = Readonly<{
  portal: Point;
  cam: Point;
  attack: StrongholdId | null;
  strongholds: Readonly<Record<StrongholdId, Readonly<{
    captured: boolean;
    stability: number;
    anchorLevel: number;
    lastTideAbs: number;
  }>>>;
  poiFound: Readonly<Record<string, Readonly<{ found: boolean; opened: boolean }> | undefined>>;
  side: string;
  sideTarget: Point | null;
  target: Point | null;
  patrolTarget?: Point | null;
}>;

export function playerMarkers(facts: MapFacts, highlightPortal = false) {
  const { target } = facts;
  const markers: UiMarker[] = [
    { x: facts.portal.x, y: facts.portal.y, color: '#7fe7ff', size: highlightPortal ? 4 : 2, blink: true },
    { x: PLACES.dungeonDoor.tx * TILE + 8, y: PLACES.dungeonDoor.tz * TILE + 8, color: '#a06bff', size: 3 },
  ];
  for (const def of STRONGHOLDS) {
    const pos = strongholdAnchorPos(def);
    const st = facts.strongholds[def.id]!;
    markers.push({
      x: pos.x,
      y: pos.y,
      color: st.captured ? '#7fe7ff' : '#8a7fd0',
      size: st.captured ? 3 : 2,
    });
  }
  let defending = false;
  if (facts.attack) {
    const pos = strongholdAnchorPos(STRONGHOLD_BY_ID[facts.attack]);
    defending =
      pos.x >= facts.cam.x &&
      pos.x < facts.cam.x + W &&
      pos.y >= facts.cam.y &&
      pos.y < facts.cam.y + H;
    markers.push({ x: pos.x, y: pos.y, color: '#ff5a6e', size: 4, blink: true });
  }
  // Gold = known and unfinished; green = visited repeatable; grey = completed once.
  for (const def of POIS) {
    const st = facts.poiFound[def.id];
    if (!st?.found) continue;
    const color = !st.opened ? '#ffd45a' : (def.cooldownHours ?? 0) > 0 ? '#a7e888' : '#8a86a0';
    markers.push({
      x: (def.tx + 0.5) * TILE,
      y: (def.tz + 0.5) * TILE,
      color,
      size: 2,
    });
  }
  const sharedTarget = (facts.side === 'light' || facts.side === 'stone') && !!target && !!facts.sideTarget
    && target.x === facts.sideTarget.x && target.y === facts.sideTarget.y;
  if (facts.sideTarget && !sharedTarget) {
    markers.push({ ...facts.sideTarget, color: COLOR.sideQuest, size: 3, blink: true });
  }
  if (facts.patrolTarget) markers.push({ x: facts.patrolTarget.x, y: facts.patrolTarget.y, color: '#a7e888', size: 4, blink: true });
  if (target) markers.push({
    x: target.x, y: target.y, color: '#ffd45a', size: 4, blink: true,
    ...(sharedTarget ? { outline: COLOR.sideQuest } : {}),
  });
  return { markers, defending, sharedTarget };
}
