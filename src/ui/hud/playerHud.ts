import {
  ACTIVE_SKILL_BY_ID, EXPLORE_GRID, POIS, POI_TOTAL, SKILL_SLOT_LABELS,
  STRONGHOLDS, TILE, WORLD, type ActiveSkillId, type StrongholdId,
} from '../../data';
import { playerMarkers, type MapFacts } from '../map/playerMarkers';
import type { HudData, HudSkillSlot } from './status';

export type PlayerHudFacts = MapFacts & Readonly<{
  player: Readonly<Pick<HudData, 'hp' | 'maxHp' | 'mp' | 'maxMp' | 'level' | 'exp' | 'expNext'> & {
    x: number;
    y: number;
    heading?: number;
    attackT: number;
    attackStage: number;
    comboT: number;
    comboNext: number;
    skillCd: Readonly<Partial<Record<ActiveSkillId, number>>>;
  }>;
  quest: Readonly<{ title: string; lines: readonly string[]; progress: string }>;
  playing: boolean;
  navigation?: boolean;
  trackTarget?: boolean;
  combatAlpha?: number;
  /** Only the finalized first page may surface optional known unfinished POIs. */
  epilogue?: boolean;
  valleyPending?: boolean;
  touch: boolean;
  hintBarT: number;
  bannerT: number;
  currentPrompt: () => HudData['prompt'];
  buildGuide: () => HudData['guide'];
  sideGoal: () => string;
  captured: readonly StrongholdId[];
  clockLabel: string;
  regionName: string;
  portraitIndex?: number;
  herb: number;
  potions: number;
  ink: number;
  minimap: HudData['minimap'];
  exploredRows: readonly number[];
  found: number;
  seen: number;
  regionTotal: number;
  skillSlots: readonly ActiveSkillId[];
  skillCooldown: (id: ActiveSkillId) => number;
  activeSkillUnlocked: (id: ActiveSkillId) => boolean;
  weaponName?: string;
  lockTarget: Readonly<{ dead: boolean; name: string }> | null;
}>;

function directionDistance(player: MapFacts['portal'], target: NonNullable<MapFacts['sideTarget']>) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const distance = Math.round(Math.hypot(dx, dy) / TILE);
  if (distance <= 1) return '附近';
  const directions = ['东', '东南', '南', '西南', '西', '西北', '北', '东北'] as const;
  const index = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
  return `${directions[index]} ${distance} 格`;
}

function knownPendingPoi(facts: PlayerHudFacts): HudData['knownPoi'] {
  if (!facts.epilogue || !facts.playing || facts.target || facts.patrolTarget) return null;
  let best: { name: string; x: number; y: number; distance: number } | null = null;
  let count = 0;
  for (const def of POIS) {
    const state = facts.poiFound[def.id];
    if (!state?.found || state.opened) continue;
    count++;
    const x = (def.tx + 0.5) * TILE, y = (def.tz + 0.5) * TILE;
    const distance = Math.round(Math.hypot(x - facts.player.x, y - facts.player.y) / TILE);
    // Ties in displayed whole tiles use the fixed authored order, not object/save key order.
    if (!best || distance < best.distance) best = { name: def.name, x, y, distance };
  }
  if (!best) return null;
  const direction = directionDistance(facts.player, best);
  return { count, name: best.name, direction: direction === '附近' ? direction : direction + '（直线）' };
}

export function playerHud(facts: PlayerHudFacts): HudData {
  const { player: p, quest: q } = facts;
  const showPortal = facts.epilogue && facts.valleyPending && facts.playing && !facts.target;
  const { markers, sharedTarget } = playerMarkers(facts, showPortal);
  const prompt = facts.playing ? facts.currentPrompt() : null;
  const caps = facts.captured;
  const strongholdLine = caps.length ? '墨锚可传送 · 加固可补给' : '暂无据点 · 落墨定稿可定住一方';
  const sideGoal = facts.side === 'lit' || facts.side === 'engraved' ? '' : facts.sideGoal();
  return {
    navigation: facts.navigation,
    combatAlpha: facts.lockTarget ? 1 : facts.combatAlpha,
    hp: Math.ceil(p.hp),
    maxHp: p.maxHp,
    mp: Math.floor(p.mp),
    maxMp: p.maxMp,
    exp: p.exp,
    expNext: p.expNext,
    level: p.level,
    clockLabel: facts.clockLabel,
    regionName: facts.regionName,
    portraitIndex: facts.portraitIndex,
    sideGoal,
    sideHint: sideGoal && facts.sideTarget ? directionDistance(p, facts.sideTarget) : '',
    sideShared: !!sideGoal && sharedTarget,
    knownPoi: knownPendingPoi(facts),
    valleyDirection: showPortal ? directionDistance(p, facts.portal) : undefined,
    questTitle: q.title,
    questLines: q.lines,
    questProgress: q.progress,
    herbs: facts.herb,
    potions: facts.potions,
    prompt,
    minimap: facts.minimap,
    heading: p.heading,
    playerX: p.x,
    playerY: p.y,
    worldSize: WORLD,
    markers,
    showKeybar: facts.playing && !facts.touch,
    keybarAlpha: Math.min(1, facts.hintBarT / 0.5),
    guide: (facts.trackTarget || facts.navigation !== false) && facts.playing && facts.bannerT <= 0.1 ? facts.buildGuide() : null,
    ink: facts.ink,
    captured: caps.length,
    strongholdTotal: STRONGHOLDS.length,
    territoryLine: `据点 ${caps.length}/${STRONGHOLDS.length} · 墨 ${facts.ink}`,
    strongholdLine,
    exploredRows: facts.exploredRows,
    exploreGrid: EXPLORE_GRID,
    discoveryLine: `发现 ${facts.found}/${POI_TOTAL} · 区域 ${facts.seen}/${facts.regionTotal}`,
    touch: facts.touch,
    ...combatHudSkills(facts),
    weaponName: facts.weaponName ?? '未持武器',
    comboStage: p.attackT > 0 ? p.attackStage : p.comboT > 0 ? (p.comboNext + 2) % 3 : -1,
    comboActive: p.attackT > 0 || p.comboT > 0,
    lockName: facts.lockTarget && !facts.lockTarget.dead ? facts.lockTarget.name : null,
  };
}

// Keep slot bindings for existing saves. The brush also has a permanent F shortcut.
export function combatHudSkills(facts: Pick<PlayerHudFacts, 'skillSlots' | 'skillCooldown' | 'activeSkillUnlocked'> &
  { player: Pick<PlayerHudFacts['player'], 'skillCd'> }) {
  function view(id: ActiveSkillId, key: string): HudSkillSlot {
    const def = ACTIVE_SKILL_BY_ID[id];
    return {
      id, key, name: def.name, short: def.short, icon: def.icon, mp: def.mp,
      cd: facts.player.skillCd[id] ?? 0, cdMax: facts.skillCooldown(id),
      locked: !facts.activeSkillUnlocked(id), color: def.color,
    };
  }
  return {
    skillSlots: facts.skillSlots.slice(0, 3).map((id, i) => view(id, SKILL_SLOT_LABELS[i]!)),
    brush: view('rewrite', 'F'),
  };
}
