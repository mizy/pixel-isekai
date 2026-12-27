import {
  MAIN_QUEST as quest,
  PLACES,
  STRONGHOLD_BY_ID,
  TILE,
  strongholdAnchorPos,
  type StrongholdId,
  type Monster,
} from '../data';
import { dungeonSeal } from './progress';
import { ST } from '../story';

const { targets, gear, guide } = quest;

type Point = Readonly<{ x: number; y: number }>;
export type MainQuestTarget = Point & { readonly label: string };

type Facts = Readonly<{
  stage: number;
  rewriteUnlocked?: boolean;
  hasSword: boolean;
  hasOutfit: boolean;
  hasFireball: boolean;
  tidesDefended: number;
  activeTide: StrongholdId | null;
}>;

export type MainQuestProgress = Facts & Readonly<{
  capturedCount: number;
  kills: number;
  coin: number;
  ink: number;
  strongholdsLost: number;
}>;

export type MainQuestLocations = Facts & Readonly<{
  player: Point;
  npcs: readonly (Point & { readonly id: string })[];
  monsters: Iterable<Readonly<Pick<Monster, 'x' | 'y' | 'dead' | 'role' | 'name'>>>;
  captured: readonly Readonly<{ id: StrongholdId; lastTideAbs: number }>[];
  nearestAnchor: () => MainQuestTarget | null;
}>;

// 旧调用方未提供画术状态时，保留原据点路线。
function guideSeal(facts: Facts) {
  return facts.rewriteUnlocked === undefined ? null : dungeonSeal(facts.stage, facts.rewriteUnlocked);
}

function missingGear(facts: Facts) {
  const missing = [];
  if (!facts.hasSword) missing.push(gear.sword);
  if (!facts.hasOutfit) missing.push(gear.outfit);
  if (!facts.hasFireball) missing.push(gear.fireball);
  return missing;
}

function watchTarget(facts: MainQuestLocations, active: StrongholdId | null) {
  let oldest;
  if (!active) {
    for (const site of facts.captured) {
      if (!oldest || site.lastTideAbs < oldest.lastTideAbs) oldest = site;
    }
  }
  const id = active ?? oldest?.id;
  if (!id) return facts.nearestAnchor();
  return { ...strongholdAnchorPos(STRONGHOLD_BY_ID[id]), label: targets.watch };
}

export function mainQuestTarget(facts: MainQuestLocations): MainQuestTarget | null {
  const p = facts.player;
  const npcAt = ({ id, label }: Readonly<{ id: string; label: string }>): MainQuestTarget | null => {
    const n = facts.npcs.find((nn) => nn.id === id);
    return n ? { x: n.x, y: n.y, label } : null;
  };
  const seal = guideSeal(facts);
  if (seal === 'study') return npcAt(targets.awakened);
  if (seal === 'paint' || (seal === 'open' && facts.stage === ST.DUNGEON)) {
    return { x: PLACES.dungeonDoor.tx * TILE + 8, y: PLACES.dungeonDoor.tz * TILE + 8,
      label: seal === 'paint' ? quest.seal.title : targets.dungeon };
  }
  switch (facts.stage) {
    case ST.GEAR: {
      const next = missingGear(facts)[0];
      return npcAt(next ?? targets.guild);
    }
    case ST.WAKE:
    case ST.REPORT:
      return npcAt(targets.guild);
    case ST.CLEAR: {
      let best: MainQuestTarget | null = null;
      let bestD = Infinity;
      for (const m of facts.monsters) {
        if (m.dead || (m.role && m.role !== 'normal' && m.role !== 'guard')) continue;
        const d = Math.hypot(m.x - p.x, m.y - p.y);
        if (d < bestD) {
          bestD = d;
          best = { x: m.x, y: m.y, label: m.name };
        }
      }
      if (best) return best;
      return { x: PLACES.pondShore.tx * TILE, y: PLACES.pondShore.tz * TILE, label: targets.pond };
    }
    case ST.DUNGEON_DOOR:
      return {
        x: PLACES.dungeonDoor.tx * TILE + 8,
        y: PLACES.dungeonDoor.tz * TILE + 8,
        label: targets.entrance,
      };
    case ST.AILA:
      return npcAt(targets.awakened);
    case ST.ANCHORS:
      return facts.nearestAnchor();
    case ST.WATCH:
      return watchTarget(facts, facts.activeTide);
    case ST.DUNGEON: {
      if (facts.captured.length < quest.anchors) return facts.nearestAnchor();
      if (facts.tidesDefended < quest.watches) return watchTarget(facts, null);
      return {
        x: PLACES.dungeonDoor.tx * TILE + 8,
        y: PLACES.dungeonDoor.tz * TILE + 8,
        label: targets.dungeon,
      };
    }
    case ST.FINALE: {
      const west = { x: PLACES.edgeWest.tx * TILE, y: PLACES.edgeWest.tz * TILE };
      const north = { x: PLACES.edgeNorth.tx * TILE, y: PLACES.edgeNorth.tz * TILE };
      const pick =
        Math.hypot(west.x - p.x, west.y - p.y) <= Math.hypot(north.x - p.x, north.y - p.y) ? west : north;
      return { x: pick.x, y: pick.y, label: targets.edge };
    }
    default:
      return null;
  }
}

function page(def: Readonly<{ title: string; lines: readonly string[]; progress: string }>) {
  return { ...def, lines: [...def.lines] };
}

export function mainQuestView(facts: MainQuestProgress) {
  const seal = guideSeal(facts);
  if (seal === 'study') return page(quest.relearn);
  if (seal === 'paint') return page(quest.seal);
  if (seal === 'open' && facts.stage === ST.DUNGEON) return page(quest.openDoor);
  const { capturedCount: caps, tidesDefended: tides } = facts;
  switch (facts.stage) {
    case ST.WAKE:
      return page(quest.wake);
    case ST.GEAR: {
      const missing = missingGear(facts).map((item) => item.hint);
      const { title, ready, progress } = quest.prepare;
      return {
        title,
        lines: missing.length ? [missing.slice(0, 2).join('\n'), missing[2] ?? ''] : [ready],
        progress: progress(facts.coin),
      };
    }
    case ST.REPORT:
      return page(quest.report);
    case ST.CLEAR:
      return page({ ...quest.clear, progress: quest.clear.progress(facts.kills) });
    case ST.DUNGEON_DOOR:
      return page(quest.door);
    case ST.AILA:
      return page(quest.aila);
    case ST.ANCHORS: {
      const { title, cost, goal, progress } = quest.capture;
      return { title, lines: [cost(facts.ink), goal(caps)], progress: progress(caps) };
    }
    case ST.WATCH: {
      const { schedule, defend, warning, progress } = quest.watch;
      const first = facts.activeTide ? defend(STRONGHOLD_BY_ID[facts.activeTide].name) : schedule;
      return { title: targets.watch, lines: [first, warning], progress: progress(caps, tides) };
    }
    case ST.DUNGEON: {
      const d = quest.dungeon;
      let lines;
      if (caps < quest.anchors) lines = [d.recapture, d.count(caps)];
      else if (tides < quest.watches) lines = [d.defend, d.defended(caps, tides)];
      else lines = [d.fight, d.unlocked(tides)];
      return { title: targets.dungeon, lines, progress: d.progress(caps) };
    }
    case ST.FINALE:
      return page(quest.finale);
    default:
      return page({
        ...quest.epilogue,
        progress: quest.epilogue.progress(caps, tides, facts.strongholdsLost),
      });
  }
}

export type MainQuestViewport = Readonly<{
  viewX: number;
  viewY: number;
  viewW: number;
  viewH: number;
  portrait: boolean;
}>;

export function mainQuestGuide(
  stage: number,
  player: Point,
  target: MainQuestTarget | null,
  view: MainQuestViewport,
) {
  if (!target) return null;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance < guide.minDistance) return null;
  const sx = target.x - view.viewX;
  const sy = target.y - view.viewY;
  const onScreen =
    sx >= guide.margin &&
    sx <= view.viewW - (view.portrait ? guide.margin : guide.landscapeRight) &&
    sy >= (view.portrait ? view.viewH * guide.portraitTopRatio : guide.landscapeTop) &&
    sy <= view.viewH - (view.portrait ? guide.portraitBottom : guide.landscapeBottom);
  // 米拉头顶已经有惊叹号，竖屏不再叠画第二枚箭头。
  if (view.portrait && onScreen && (stage === ST.WAKE || stage === ST.REPORT)) return null;
  return {
    sx,
    sy,
    angle: Math.atan2(dy, dx),
    distTiles: Math.max(1, Math.round(distance / TILE)),
    label: target.label,
    onScreen,
  };
}
