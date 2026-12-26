import {
  COLOR,
  EXPLORE_CELL_TILES,
  EXPLORE_GRID,
  PLACES,
  POIS,
  POI_BY_ID,
  POI_TOTAL,
  STRONGHOLDS,
  TILE,
  strongholdAnchorPos,
  type PoiDef,
  type PoiSave,
} from '../../data';
import { REGION_NAMES, clockText, nightFactorAt } from './rules';
import type { PlayState } from './state';

export function createExploration(
  session: Pick<
    PlayState,
    | 'hours'
    | 'inDungeon'
    | 'player'
    | 'exploredRows'
    | 'poiFound'
    | 'poiState'
    | 'foundPoiCount'
    | 'addToast'
    | 'addFloater'
    | 'burst'
    | 'audio'
    | 'exploreT'
    | 'markExplored'
    | 'regionName'
    | 'seenRegions'
    | 'bannerT'
    | 'bannerTitle'
    | 'bannerSub'
    | 'saveNow'
    | 'discoverPoi'
    | 'say'
    | 'heroPortrait'
    | 'absTime'
    | 'resolvePoi'
    | 'grantReward'
    | 'strongholds'
  >,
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
    if (session.inDungeon) return '腐朽地牢';
    const tx = session.player.x / TILE;
    const tz = session.player.y / TILE;
    if (tx <= 6.5 || tz <= 6.5 || tx >= 377.5 || tz >= 377.5) return '世界边缘';
    if (tx >= 309 && tx <= 327 && tz >= 144 && tz <= 164) return '腐朽地牢';
    if (((tx - PLACES.ruins.tx) / 17) ** 2 + ((tz - PLACES.ruins.tz) / 13) ** 2 < 1.25) return '西北遗迹';
    if (Math.hypot(tx - PLACES.portal.tx, tz - PLACES.portal.tz) < 5.5) return '星界传送门';
    if (((tx - PLACES.lake.tx) / 22) ** 2 + ((tz - PLACES.lake.tz) / 16) ** 2 < 1.2) return '月影池塘';
    if (tx >= 138 && tx <= 153 && tz >= 182 && tz <= 197) return '药草园';
    if (tx >= 192 && tx <= 252 && tz >= 145 && tz <= 205) return '农田';
    if (tx >= 126 && tx <= 190 && tz >= 130 && tz <= 184) return '晨星镇';
    if (tx >= 250 && tx <= 352 && tz >= 86 && tz <= 280) return '东部森林';
    if (tz >= 308) return '月影河畔';
    return '镇外荒野';
  }

  // ---------- v1.4 探索：沿路发现点 / 探索雾格 / 首次踏足区域 ----------
  /** 把玩家所在及相邻的探索雾格点亮（每格 16 格 / 128m）；返回是否有新点亮 */
  function markExplored(force = false): boolean {
    const p = session.player;
    const cx = Math.floor(p.x / TILE / EXPLORE_CELL_TILES);
    const cz = Math.floor(p.y / TILE / EXPLORE_CELL_TILES);
    let changed = false;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= EXPLORE_GRID || nz >= EXPLORE_GRID) continue;
        const bit = 1 << nx;
        if ((session.exploredRows[nz]! & bit) === 0) {
          session.exploredRows[nz] = (session.exploredRows[nz] ?? 0) | bit;
          changed = true;
        }
      }
    }
    if (force) changed = true;
    return changed;
  }

  function foundPoiCount(): number {
    let n = 0;
    for (const def of POIS) if (session.poiFound[def.id]?.found) n++;
    return n;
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
    session.addToast(`发现 · ${def.name}（${n}/${POI_TOTAL}）`, COLOR.gold);
    session.addFloater(x, y - 32, '发现！', '#ffe89a');
    session.burst(x, y - 8, '#ffe89a', 10);
    session.audio.play('pickup');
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
      session.addToast(`首次踏足 · ${region}`, COLOR.cyan);
      if (region !== '晨星镇') {
        session.bannerT = 2.8;
        session.bannerTitle = `首次踏足 · ${region}`;
        session.bannerSub = `发现点 ${session.foundPoiCount()}/${POI_TOTAL} · 区域 ${session.seenRegions.length}/${REGION_NAMES.length}`;
        session.audio.play('quest');
      }
      session.saveNow();
    }
    // 靠近沿路发现点即记录（不必先交互）
    const p = session.player;
    for (const def of POIS) {
      const st = session.poiFound[def.id];
      if (st?.found) continue;
      const x = (def.tx + 0.5) * TILE;
      const y = (def.tz + 0.5) * TILE;
      if (Math.hypot(x - p.x, y - p.y) <= 76) session.discoverPoi(def);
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
      const p = session.player;
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      gained.push('生命与魔力回满');
    }
    st.opened = true;
    if ((def.cooldownHours ?? 0) > 0) st.usedAbs = session.absTime() + (def.cooldownHours ?? 0);
    if (gained.length) {
      session.addToast(`${def.name}：${gained.join(' · ')}`, COLOR.gold);
      session.addFloater(x, y - 28, '收获', '#ffe89a');
      session.burst(x, y - 8, '#ffe89a', 14);
      session.audio.play('pickup');
    } else {
      session.audio.play('menu');
    }
    session.saveNow();
  }

  function nearestAnchorPos(onlyUncaptured: boolean): { x: number; y: number; label: string } | null {
    const p = session.player;
    let best: { x: number; y: number; label: string } | null = null;
    let bestD = Infinity;
    for (const def of STRONGHOLDS) {
      const st = session.strongholds[def.id]!;
      if (onlyUncaptured && st.captured) continue;
      if (!onlyUncaptured && !st.captured) continue;
      const pos = strongholdAnchorPos(def);
      const d = Math.hypot(pos.x - p.x, pos.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = { x: pos.x, y: pos.y, label: def.name };
      }
    }
    return best;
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
