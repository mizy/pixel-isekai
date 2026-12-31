import {
  ACTIVE_SKILL_BY_ID, EXPLORE_GRID, POIS, POI_TOTAL, SKILL_SLOT_LABELS, STABILITY_MAX,
  STRONGHOLDS, STRONGHOLD_BY_ID, TILE, WORLD, strongholdAnchorPos, type ActiveSkillId, type StrongholdId,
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
  nextTideAbs: number;
  now: number;
  timeLeft: number;
  waveLeft: number;
  tideExpiry: Readonly<{ additionalLoss: number; lost: boolean }> | null;
  clockLabel: string;
  regionName: string;
  portraitIndex?: number;
  herb: number;
  potions: number;
  ink: number;
  minimap: HudData['minimap'];
  tidesDefended: number;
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

function directionDistance(player: MapFacts['cam'], target: NonNullable<MapFacts['sideTarget']>) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const distance = Math.round(Math.hypot(dx, dy) / TILE);
  if (distance <= 1) return '附近';
  const directions = ['东', '东南', '南', '西南', '西', '西北', '北', '东北'] as const;
  const index = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
  return `${directions[index]} ${distance} 格`;
}

function knownPendingPoi(facts: PlayerHudFacts): HudData['knownPoi'] {
  if (!facts.epilogue || !facts.playing || facts.attack || facts.target || facts.patrolTarget) return null;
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
  const showPortal = facts.epilogue && facts.valleyPending && facts.playing && !facts.attack && !facts.target;
  const { markers, defending, sharedTarget } = playerMarkers(facts, showPortal);
  const prompt = facts.playing && !defending ? facts.currentPrompt() : null;
  const caps = facts.captured;
  const nextIn = Math.max(0, (facts.nextTideAbs - facts.now) * 14);
  const nh = Math.floor((((facts.nextTideAbs % 24) + 24) % 24) + 0.0001);
  const nextLabel = `${String(nh).padStart(2, '0')}:00`;
  let tideLine = `下一夜潮 ${nextLabel} · ${Math.ceil(nextIn)}秒`;
  let tideAlert = false;
  let tideDirection = '';
  let tideRisk = '';
  let strongholdLine = '暂无据点 · 落墨定稿可定住一方';
  if (facts.attack) {
    const def = STRONGHOLD_BY_ID[facts.attack];
    const st = facts.strongholds[facts.attack]!;
    const maxStab = STABILITY_MAX[st.anchorLevel as 1 | 2];
    tideAlert = true;
    tideLine = `夜潮！${def.name} · ${Math.ceil(facts.timeLeft)}秒`;
    strongholdLine = `擦除团剩 ${facts.waveLeft} 只 · 稳定 ${st.stability}/${maxStab}`;
    const direction = directionDistance(p, strongholdAnchorPos(def));
    tideDirection = direction === '附近' ? '墨锚附近' : `墨锚 ${direction}（直线）`;
    if (facts.tideExpiry) {
      const { lost, additionalLoss } = facts.tideExpiry;
      tideRisk = lost ? '超时失守 · 清完可守住'
        : additionalLoss === 0 ? '已受损 · 超时不再扣 · 守住恢复'
        : '超时稳定度 -1 · 清完可守住';
    }
  } else if (caps.length > 0) {
    let pick = caps[0]!;
    for (const id of caps) {
      const a = facts.strongholds[id]!;
      const b = facts.strongholds[pick]!;
      const ra = a.stability / STABILITY_MAX[a.anchorLevel as 1 | 2];
      const rb = b.stability / STABILITY_MAX[b.anchorLevel as 1 | 2];
      if (ra < rb || (ra === rb && a.lastTideAbs < b.lastTideAbs)) pick = id;
    }
    const st = facts.strongholds[pick]!;
    strongholdLine = `${STRONGHOLD_BY_ID[pick].name} 稳定 ${st.stability}/${STABILITY_MAX[st.anchorLevel as 1 | 2]}`;
  }
  const sideGoal = tideAlert || facts.side === 'lit' || facts.side === 'engraved' ? '' : facts.sideGoal();
  return {
    navigation: facts.navigation || tideAlert,
    combatAlpha: defending || facts.lockTarget ? 1 : facts.combatAlpha,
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
    guide: (facts.trackTarget || facts.navigation !== false || tideAlert) && facts.playing && !defending && facts.bannerT <= 0.1 ? facts.buildGuide() : null,
    ink: facts.ink,
    captured: caps.length,
    strongholdTotal: STRONGHOLDS.length,
    territoryLine: `据点 ${caps.length}/${STRONGHOLDS.length} · 墨 ${facts.ink} · 守夜 ${facts.tidesDefended}`,
    tideLine,
    tideAlert,
    tideDirection,
    tideRisk,
    defending,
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
