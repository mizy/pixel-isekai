import { present } from './battleFeedback';
import { sessionPort } from './ports';
import {
  COLOR,
  POI_BY_ID,
  POI_TOTAL,
  TILE,
  type PoiDef,
  type PoiSave,
} from '../../data';
import {
  countFoundPois,
  explorationRowsAt,
  nearbyUndiscoveredPois,
  nearestAnchor,
  nightFactorAt,
  regionNameAt,
} from '../../world';
import { REGION_NAMES, clockText } from './rules';

export const explorationPort = sessionPort(
  ['pages','hours', 'player', 'inDungeon', 'heroPortrait', 'strongholds', 'poiFound', 'exploredRows',
    'seenRegions', 'audio', 'addToast', 'saveNow', 'vitals', 'markExplored', 'burst',
    'absTime', 'addFloater', 'regionName', 'grantReward', 'say', 'poiState', 'foundPoiCount',
    'discoverPoi', 'resolvePoi'],
  ['bannerT', 'bannerTitle', 'bannerSub', 'exploreT'],
);

export function createExploration(
  session: ReturnType<typeof explorationPort>,
) {
  // ---------- 视图数据 ----------
  function clockLabel(): string {
    return clockText(session.hours);
  }

  function nightFactor(): number {
    return nightFactorAt(session.hours);
  }

  /** 玩家当前所在区域（小地图标题 / 暂停菜单显示） */
  function regionName(): string {
    return regionNameAt(session.player.x, session.player.y, session.inDungeon);
  }

  // ---------- v1.4 探索：沿路发现点 / 探索雾格 / 首次踏足区域 ----------
  /** 把玩家所在及相邻的探索雾格点亮（每格 16 格 / 128m）；返回是否有新点亮 */
  function markExplored(force = false): boolean {
    const changes = explorationRowsAt(session.player.x, session.player.y, session.exploredRows);
    for (const { row, bits } of changes) session.exploredRows[row] = bits;
    return force || changes.length > 0;
  }

  function foundPoiCount(): number {
    return countFoundPois(session.poiFound);
  }

  function poiState(id: string): PoiSave {
    let st = session.poiFound[id];
    if (!st) {
      st = { found: false, opened: false, usedAbs: -999 };
      session.poiFound[id] = st;
    }
    return st;
  }

  function discoverPoi(def: PoiDef): void {
    const st = session.poiState(def.id);
    if (st.found) return;
    st.found = true;
    const x = (def.tx + 0.5) * TILE;
    const y = (def.tz + 0.5) * TILE;
    const n = session.foundPoiCount();
    present(() => session.addToast(`发现 · ${def.name}（${n}/${POI_TOTAL}）`, COLOR.gold));
    present(() => session.addFloater(x, y - 32, '发现！', '#ffe89a'));
    present(() => session.burst(x, y - 8, '#ffe89a', 10));
    present(() => session.audio.play('pickup'));
  }

  function updateExploration(dt: number): void {
    session.exploreT -= dt;
    if (session.exploreT > 0) return;
    session.exploreT = 0.22;
    session.markExplored();
    // 首次踏足区域
    const region = session.regionName();
    if (!session.seenRegions.includes(region)) {
      session.seenRegions.push(region);
      if (region !== '晨星镇') {
        session.bannerT = 2.8;
        session.bannerTitle = `首次踏足 · ${region}`;
        session.bannerSub = `发现点 ${session.foundPoiCount()}/${POI_TOTAL} · 区域 ${session.seenRegions.length}/${REGION_NAMES.length}`;
      }
      session.saveNow();
      present(() => session.addToast(`首次踏足 · ${region}`, COLOR.cyan));
      if (region !== '晨星镇') present(() => session.audio.play('quest'));
    }
    // 靠近沿路发现点即记录（不必先交互）
    const p = session.player;
    for (const id of nearbyUndiscoveredPois(p.x, p.y, session.poiFound)) {
      session.discoverPoi(POI_BY_ID[id]!);
    }
  }

  function handlePoi(id: string): void {
    const def = POI_BY_ID[id];
    if (!def) return;
    const st = session.poiState(id);
    if (!st.found) session.discoverPoi(def);
    const repeatable = (def.cooldownHours ?? 0) > 0;
    if (!repeatable && st.opened) {
      session.say(def.name, session.heroPortrait(), [def.doneText]);
      return;
    }
    if (repeatable && session.absTime() < st.usedAbs) {
      session.say(def.name, session.heroPortrait(), [def.waitText ?? def.doneText]);
      return;
    }
    session.say(def.name, session.heroPortrait(), [...def.text], () => session.resolvePoi(def));
  }

  function resolvePoi(def: PoiDef): void {
    const st = session.poiState(def.id);
    const x = (def.tx + 0.5) * TILE;
    const y = (def.tz + 0.5) * TILE;
    const gained: string[] = [];
    if (!st.opened && def.oneTimeReward) gained.push(session.grantReward(def.oneTimeReward));
    if (def.repeatReward) gained.push(session.grantReward(def.repeatReward));
    if (def.heal) {
      session.vitals.refill();
      gained.push('生命与魔力回满');
    }
    if(def.kind==='traveler'){
      session.pages.rescueTraveler();
      present(() => session.addToast('旅人回到酒馆西侧 · 林缘旅人东四格有藤蔓，营地东四格夜里十点开市'));
    }
    st.opened = true;
    if ((def.cooldownHours ?? 0) > 0) st.usedAbs = session.absTime() + (def.cooldownHours ?? 0);
    if (gained.length) {
      present(() => session.addToast(`${def.name}：${gained.join(' · ')}`, COLOR.gold));
      present(() => session.addFloater(x, y - 28, '收获', '#ffe89a'));
      present(() => session.burst(x, y - 8, '#ffe89a', 14));
      present(() => session.audio.play('pickup'));
    } else {
      present(() => session.audio.play('menu'));
    }
    session.saveNow();
  }

  function nearestAnchorPos(onlyUncaptured: boolean): { x: number; y: number; label: string } | null {
    return nearestAnchor(session.player.x, session.player.y, onlyUncaptured, session.strongholds);
  }
  return {
    clockLabel,
    nightFactor,
    regionName,
    markExplored,
    foundPoiCount,
    poiState,
    discoverPoi,
    updateExploration,
    handlePoi,
    resolvePoi,
    nearestAnchorPos,
  };
}
