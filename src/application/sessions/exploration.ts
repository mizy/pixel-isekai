import { present } from './battleFeedback';
import { sessionPort } from './ports';
import {
  COLOR, INTERIORS,isInteriorId, FOREST_TRAVELER_ID, forestTrailClue, forestTravelerPresentation, northTravelerClue,
  POI_BY_ID,
  POI_TOTAL,
  TILE,
  type PoiDef,
  type PoiSave,
} from '../../data';
import {
  countFoundPois,
  createFishingCast,
  explorationRowsAt,
  nearbyUndiscoveredPois,
  nearestAnchor,
  nightFactorAt,
  regionNameAt,
} from '../../world';
import { fishingIntent, travelerChoiceIntent, type FishingView, type TravelerChoiceView } from '../../ui';
import { ST } from '../../story';
import { REGION_NAMES, clockText } from './rules';

export const explorationPort = sessionPort(
  ['quests','garden', 'areas','pages','hours', 'player', 'inDungeon', 'heroPortrait', 'strongholds', 'poiFound', 'exploredRows',
    'seenRegions', 'audio', 'addToast', 'saveNow', 'vitals', 'markExplored', 'burst',
    'absTime', 'addFloater', 'regionName', 'grantReward', 'say', 'poiState', 'foundPoiCount',
    'discoverPoi', 'resolvePoi', 'input', 'pressed', 'motion', 'quest', 'flags', 'inventory'],
  ['bannerT', 'bannerTitle', 'bannerSub', 'exploreT', 'mode'],
);

export function createExploration(
  session: ReturnType<typeof explorationPort>,
) {
  // The cast is transient and scoped to this session. Only a successful pull
  // invokes the original POI settlement; no cast state is part of saves.
  let fishing: { def: PoiDef; cast: ReturnType<typeof createFishingCast> } | null = null;

  function startFishing(def: PoiDef): void {
    if (session.mode !== 'play' || def.kind !== 'fishing' || session.absTime() < session.poiState(def.id).usedAbs) return;
    fishing = { def, cast: createFishingCast() };
    session.motion.stop();
    session.mode = 'fishing';
  }

  function fishingView(): FishingView | null {
    if (session.mode !== 'fishing' || !fishing) return null;
    return { name: fishing.def.name, first: !session.poiFound[fishing.def.id]?.opened, ...fishing.cast.read() };
  }

  function updateFishing(dt: number): void {
    if (session.mode !== 'fishing') return;
    if (!fishing) { session.mode = 'play'; return; }
    const active = fishing;
    const intent = fishingIntent((key) => session.pressed(key), session.input.takeClick());
    if (intent === 'leave') {
      fishing = null;
      session.mode = 'play';
      session.addToast('已收竿离开 · 未消耗', COLOR.text);
      return;
    }
    if (intent === 'reel') {
      const phase = active.cast.read().phase;
      if (phase === 'early' || phase === 'late') {
        active.cast = createFishingCast();
        return; // The same press never counts as a pull on a new cast.
      }
      if (active.cast.reel()) {
        fishing = null;
        session.mode = 'play';
        settlePoi(active.def);
      }
      return;
    }
    active.cast.advance(dt);
  }

  let travelerMessage = '';
  const travelerAvailable = () => session.quest.stage === ST.EPILOGUE && session.flags.epilogue;
  const travelerIntro = [
    '「等等……营地那边的山贼把我吓得摔了一跤，药水也丢了。」',
    '「我可以循你指的方向回镇；要是有药，我想先留在林边照应过路人。」',
  ];

  function openTravelerChoice(): void {
    if (session.mode !== 'play' || !travelerAvailable() || session.poiState(FOREST_TRAVELER_ID).travelerOutcome) return;
    travelerMessage = '';
    session.motion.stop();
    session.mode = 'traveler_choice';
  }

  function travelerChoiceView(): TravelerChoiceView | null {
    if (session.mode !== 'traveler_choice') return null;
    const garden=session.garden?.choice();
    if(garden) return {garden,potions:0,message:''};
    return { potions: session.inventory.read().potion, message: travelerMessage };
  }

  function markTravelerHomecoming(): void {
    if (session.pages.has('rescued')) return;
    session.pages.rescueTraveler();
    present(() => session.addToast('旅人回到酒馆西侧 · 林缘旅人东四格有藤蔓，营地东四格夜里十点开市'));
  }

  function updateTravelerChoice(): void {
    if (session.mode !== 'traveler_choice') return;
    if(session.garden?.choice()) {
      const intent=travelerChoiceIntent(key=>session.pressed(key),session.input.takeClick());
      if(!intent) return;
      const note=session.garden.answer(intent);
      session.mode='play';
      if(note) { session.addToast(note); session.saveNow(); }
      return;
    }
    const st = session.poiState(FOREST_TRAVELER_ID);
    if (!travelerAvailable() || !st.opened || !st.found || st.travelerOutcome) { session.mode = 'play'; return; }
    const intent = travelerChoiceIntent((key) => session.pressed(key), session.input.takeClick());
    if (!intent) return;
    if (intent === 'later') { session.mode = 'play'; return; }
    if (intent === 'help' && !session.inventory.spend({ potion: 1 })) {
      travelerMessage = '回复药水不足；可指路或稍后再来';
      return;
    }
    // Resource spend and the once-only outcome are synchronous owner commands.
    st.travelerOutcome = intent === 'help' ? 'helped' : 'directed';
    if (intent === 'direct') markTravelerHomecoming();
    session.mode = 'play';
    session.saveNow();
    if (intent === 'help') {
      session.say('受助旅人', session.heroPortrait(), [
        '「谢了。我先在路边安顿下来，给后来的旅人留个照应。」',
        '「你哪天累了，回来这里歇一次吧。我把水和干粮给你留着。」',
      ]);
    } else {
      session.say('迷路旅人', session.heroPortrait(), [
        '「明白了，沿官道向西。我会在这里留下路标，别的人就不用再绕路了。」',
        '你目送他收起行囊，朝晨星镇的方向离开。',
      ]);
    }
  }

  function travelerRestMissing() {
    const p = session.player;
    return p.hp < p.maxHp || p.mp < p.maxMp;
  }

  function forestTraveler(def: PoiDef, st: PoiSave): boolean {
    if (def.id !== FOREST_TRAVELER_ID || !travelerAvailable()) return false;
    if (st.travelerOutcome === 'directed' || st.travelerOutcome === 'rested') {
      const line = st.travelerOutcome === 'rested'
        ? '木牌上是熟悉的笔迹：「这次能帮上你，太好了。我也该回城了，酒馆见。」'
        : '木牌上是熟悉的笔迹：「沿官道向西，晨星镇就在前面。谢谢那位给我指路的人。」';
      session.say('旅人路标', session.heroPortrait(), [line]);
    } else if (st.travelerOutcome === 'helped') {
      if (!travelerRestMissing()) {
        session.say('受助旅人', session.heroPortrait(), ['「你现在状态很好，把这次补给留到需要的时候吧。」']);
      } else {
        session.say('受助旅人', session.heroPortrait(), ['「你可算回来了！这些水和干粮留给你的，坐下来歇一歇吧。我也收拾好了，等你休息完，咱们回镇再见。」'], () => {
          const current = session.poiState(def.id);
          if (!travelerAvailable() || current.travelerOutcome !== 'helped' || !travelerRestMissing()) return;
          session.vitals.refill();
          current.travelerOutcome = 'rested';
          markTravelerHomecoming();
          session.saveNow();
          session.addToast('旅人的回礼 · 生命与魔力回满（已使用）', COLOR.gold);
        });
      }
    } else {
      session.say(forestTravelerPresentation(undefined).name, session.heroPortrait(),
        [...(st.opened ? [] : def.text), ...travelerIntro], () => {
          if (!travelerAvailable() || session.mode !== 'play') return;
          if (!session.poiState(def.id).opened) settlePoi(def); // Preserve the old one-time four coins.
          openTravelerChoice();
        });
    }
    return true;
  }

  // ---------- 视图数据 ----------
  function clockLabel(): string {
    return session.areas.id()==='faded-valley' ? '第二页 · 第一页时间暂停' : clockText(session.hours);
  }

  function nightFactor(): number {
    return nightFactorAt(session.hours);
  }

  /** 玩家当前所在区域（小地图标题 / 暂停菜单显示） */
  function regionName(): string {
    const area=session.areas.id();if(isInteriorId(area))return INTERIORS[area].name;
    return session.areas.id()==='faded-valley' ? '失色河谷' : regionNameAt(session.player.x, session.player.y, session.inDungeon);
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
    present(() => session.addToast(`发现 ${n}/${POI_TOTAL} · ${def.name}`, COLOR.gold));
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
    if (forestTraveler(def, st)) return;
    const trail = forestTrailClue(id, !!session.poiFound.stele_forest?.opened, !!session.poiFound.chest_forest?.opened)
      ?? northTravelerClue(id, !!session.poiFound.camp_north?.opened, !!session.poiFound.stele_north?.opened);
    if (trail) {
      session.say(def.name, session.heroPortrait(), [...(st.opened ? [def.doneText] : def.text), ...trail],
        st.opened ? undefined : () => session.resolvePoi(def));
      return;
    }
    const inspect=()=>{
      if(id==='camp_west'&&session.quests?.errands?.event('mira_old_order','inspect_target'))session.saveNow();
    };
    const repeatable = (def.cooldownHours ?? 0) > 0;
    if (!repeatable && st.opened) {
      session.say(def.name, session.heroPortrait(), [def.doneText]);
      return;
    }
    if (repeatable && session.absTime() < st.usedAbs) {
      session.say(def.name, session.heroPortrait(), [def.waitText ?? def.doneText],id==='camp_west'?inspect:undefined);
      return;
    }
    if (def.kind === 'fishing') {
      if (st.opened) startFishing(def);
      else session.say(def.name, session.heroPortrait(), [...def.text], () => startFishing(def));
      return;
    }
    session.say(def.name, session.heroPortrait(), [...def.text], () => {session.resolvePoi(def);inspect()});
  }

  function resolvePoi(def: PoiDef): void {
    if (def.kind !== 'fishing' && !(def.id === FOREST_TRAVELER_ID && travelerAvailable())) settlePoi(def);
  }

  function settlePoi(def: PoiDef): void {
    const st = session.poiState(def.id);
    if (def.kind === 'fishing' && session.absTime() < st.usedAbs) return;
    const x = (def.tx + 0.5) * TILE;
    const y = (def.tz + 0.5) * TILE;
    const gained: string[] = [];
    if (def.kind === 'fishing') {
      // The three authored fishing spots grant distinct first/repeat items.
      // Apply the catch's inventory receipt once, in the same synchronous settlement.
      const reward = { ...(!st.opened ? def.oneTimeReward : {}), ...def.repeatReward };
      gained.push(session.grantReward(reward));
    } else {
      if (!st.opened && def.oneTimeReward) gained.push(session.grantReward(def.oneTimeReward));
      if (def.repeatReward) gained.push(session.grantReward(def.repeatReward));
    }
    if (def.heal) {
      session.vitals.refill();
      gained.push('生命与魔力回满');
    }
    // The postgame forest choice is still unresolved when its original coins are paid.
    // Only actual departure unlocks homecoming; other original travelers retain main's behavior.
    if (def.kind === 'traveler' && !(def.id === FOREST_TRAVELER_ID && travelerAvailable())) markTravelerHomecoming();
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
    updateFishing,
    fishingView,
    travelerChoiceView,
    updateTravelerChoice,
    nearestAnchorPos,
  };
}
