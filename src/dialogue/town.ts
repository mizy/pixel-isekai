import { anchorPatrolStatus, ST } from '../story';
import { ANCHOR_PATROL_REWARD_POINTS, STRONGHOLDS, TOWN_DIALOGUE as text, southRoadDialogue, PORTAL_BOOKBINDER, bookbinderDialogue, type BookbinderFacts, LAKE_WATCHER, lakeWatchDialogue, type LakeWatchFacts, CREEK_BRIDGEKEEPER, creekBridgeDialogue, type CreekBridgeFacts, travelerTavernLine, type ForestTravelerOutcome, type SouthRoadFacts } from '../data';

export type TownDialogueFacts = Readonly<{
  stage: number;
  kills: number;
  epilogue: boolean;
  anchorPatrolRewarded: boolean;
  firstPageFinalized: boolean;
  fireLearned: boolean;
  rewriteUnlocked: boolean;
  captured: number;
  tidesDefended: number;
  coin: number;
  reserve: number;
  gearStatus: string;
  hasSword: boolean;
  swordPrice: number;
  hasOutfit: boolean;
  outfitPrice: number;
  side: string;
  sideGoal: string;
  southRoad?: Omit<SouthRoadFacts, 'side'>;
  bookbinder?: BookbinderFacts;
  westMixedEncounter?: boolean;
  forestTraveler?: ForestTravelerOutcome;
  lakeWatch?: LakeWatchFacts;
  creekBridge?: CreekBridgeFacts;
}>;

type AfterDialogue =
  | 'register'
  | 'coverGap'
  | 'startClear'
  | 'buySword'
  | 'acceptAndForge'
  | 'forge'
  | 'buyOutfit'
  | 'restore'
  | 'learnFire'
  | 'unlockRewrite'
  | 'claimAnchorPatrol';

export type TownDialoguePlan =
  | Readonly<{ kind: 'shop'; shop: 'balo' | 'lily' }>
  | Readonly<{ kind: 'say'; lines: readonly string[]; after: AfterDialogue | null }>;

function speak(lines: readonly string[], after: AfterDialogue | null = null): TownDialoguePlan {
  return { kind: 'say', lines, after };
}

export function planTownDialogue(id: string, facts: TownDialogueFacts): TownDialoguePlan {
  const { stage, epilogue: ep } = facts;
  if (id === CREEK_BRIDGEKEEPER.id) return speak(creekBridgeDialogue(facts.creekBridge ?? {stone:false,chest:false}));
  if (id === LAKE_WATCHER.id) return speak(lakeWatchDialogue(facts.lakeWatch ?? {fishing:false,stone:false,moon:false,staff:false,moonOpen:false}));
  if (id === PORTAL_BOOKBINDER.id) return speak(bookbinderDialogue(facts.bookbinder ?? {opened:false,crossed:false,bridge:false,guard:false,knight:false,self:false}));
  const road = southRoadDialogue(id, { chest: false, fishing: false, camp: false, ...facts.southRoad, side: facts.side });
  if (road) return speak(road);
  switch (id) {
    case 'mira': {
      if (stage === ST.WAKE) {
        return speak(text.miraWelcome, 'register');
      } else if (stage === ST.GEAR) {
        const owed = facts.reserve;
        if (facts.coin < owed) {
          // 防死锁：新人把预支金花在别处（如买药水）时，米拉再垫一次缺口，绝不卡死在「无剑无衣无钱」
          return speak(text.miraCredit(facts.gearStatus), 'coverGap');
        }
        return speak(text.miraGear(facts.gearStatus));
      } else if (stage === ST.REPORT) {
        return speak(text.miraReport, 'startClear');
      } else if (stage === ST.CLEAR) {
        return speak(text.miraClear(facts.kills));
      } else if (stage === ST.DUNGEON_DOOR) {
        return speak(text.miraDoor);
      } else if (stage === ST.AILA) {
        return speak(text.miraAila);
      } else if (stage === ST.ANCHORS) {
        return speak(text.miraAnchors);
      } else if (stage === ST.WATCH) {
        return speak(text.miraWatch);
      } else if (stage === ST.DUNGEON) {
        return speak(text.miraDungeon);
      } else if (stage === ST.FINALE) {
        return speak(text.miraFinale);
      } else {
        const lines = [...text.miraDone];
        if (ep) lines.push(text.miraEpilogue);
        const patrol = anchorPatrolStatus({
          stage, epilogue: ep, rewarded: facts.anchorPatrolRewarded, captured: facts.captured,
        });
        if (patrol === 'active') lines.push(
          `还有一件可选的巡守委托：同时为四处墨锚落墨（当前 ${facts.captured}/${STRONGHOLDS.length}），让每条路都有落脚点。`,
          `占齐后回来找我，领 ${ANCHOR_PATROL_REWARD_POINTS} 技能点。你可以自由探索，也可以不接；想翻阅第二页，也可独立从镇东北星界传送门出发。`,
        );
        if (patrol === 'ready') return speak([...lines,
          `四处墨锚都亮了！这是巡守委托的报酬：${ANCHOR_PATROL_REWARD_POINTS} 技能点。`,
        ], 'claimAnchorPatrol');
        if (patrol === 'rewarded') lines.push('四锚巡守委托已结清。就算日后有墨锚被擦除，也不用再领一次报酬。');
        return speak(lines);
      }
    }
    case 'roland': {
      const lines: string[] = [];
      if (stage === ST.WAKE) {
        lines.push(text.rolandWelcome);
        lines.push(text.rolandEdge);
      } else if (stage === ST.GEAR) {
        lines.push(text.rolandGear);
        lines.push(text.rolandMoney);
      } else {
        lines.push(text.rolandNight);
      }
      lines.push(text.rolandControls);
      if (stage >= ST.ANCHORS)
        lines.push(text.rolandAnchors);
      if (stage >= ST.ANCHORS && facts.westMixedEncounter) lines.push(text.rolandWestPatrol);
      if (ep) lines.push(text.rolandEpilogue);
      return speak(lines);
    }
    case 'balo':
      return { kind: 'shop', shop: 'balo' };
    case 'geln': {
      if (stage < ST.GEAR) {
        return speak(text.gelnWelcome);
      }
      if (!facts.hasSword) {
        if (facts.coin < facts.swordPrice) {
          return speak(text.gelnShort(facts.swordPrice, facts.coin));
        }
        return speak(text.gelnSword(facts.swordPrice), 'buySword');
      }
      if (stage >= ST.CLEAR && facts.side === 'idle') {
        return speak(text.gelnQuest, 'acceptAndForge');
      }
      const line =
        facts.side === 'lit'
          ? text.gelnLit
          : facts.side === 'engraved'
            ? text.gelnEngraved
            : facts.sideGoal || text.gelnDefault;
      return speak([line, text.gelnForge], 'forge');
    }
    case 'lily': {
      if (stage < ST.GEAR) {
        return speak(text.lilyWelcome);
      }
      if (!facts.hasOutfit) {
        if (facts.coin < facts.outfitPrice) {
          return speak(text.lilyShort(facts.outfitPrice, facts.coin));
        }
        return speak(text.lilyOutfit(facts.outfitPrice), 'buyOutfit');
      }
      return { kind: 'shop', shop: 'lily' };
    }
    case 'rosa': {
      const lines = [...text.rosaWelcome];
      if (facts.firstPageFinalized)
        lines.push(text.rosaDone);
      if (ep) {
        lines.push(text.rosaEpilogue);
        const traveler=travelerTavernLine(facts.forestTraveler);
        if(traveler)lines.push(traveler);
      }
      return speak(lines, 'restore');
    }
    case 'luna': {
      if (stage < ST.GEAR) {
        return speak(text.lunaWelcome);
      }
      if (!facts.fireLearned) {
        return speak(text.lunaFire, 'learnFire');
      }
      const lines = [...text.lunaMagic];
      if (facts.rewriteUnlocked)
        lines.push(text.lunaRewrite);
      if (ep) lines.push(text.lunaEpilogue);
      return speak(lines);
    }
    case 'vera': {
      const lines = [...text.veraWelcome];
      if (ep) lines.push(text.veraEpilogue);
      return speak(lines);
    }
    case 'aila': {
      if (stage === ST.AILA) {
        return speak(text.ailaRewrite, 'unlockRewrite');
      } else if (stage < ST.AILA) {
        return speak(text.ailaWelcome);
      } else if (stage <= ST.DUNGEON) {
        const lines: string[] = [];
        if (stage === ST.ANCHORS)
          lines.push(text.ailaAnchors);
        if (stage === ST.WATCH)
          lines.push(text.ailaWatch);
        if (stage === ST.DUNGEON)
          lines.push(text.ailaDungeon);
        lines.push(text.ailaProgress(facts.captured, STRONGHOLDS.length, facts.tidesDefended));
        return speak(lines);
      } else if (stage === ST.FINALE) {
        return speak(text.ailaFinale);
      } else {
        return speak([...text.ailaDone, ep ? text.ailaEpilogue : text.ailaHope]);
      }
    }
    case 'ranger': {
      const lines = [...text.rangerWelcome];
      if (stage >= ST.ANCHORS)
        lines.push(text.rangerAnchors);
      if (ep) lines.push(text.rangerEpilogue);
      return speak(lines);
    }
    case 'tom': {
      const lines = [...text.tomWelcome];
      if (ep) lines.push(text.tomEpilogue);
      return speak(lines);
    }
    case 'pip': {
      const lines = [...text.pipWelcome];
      if (facts.side === 'lit') lines.push(...text.pipLit);
      if (facts.side === 'engraved') lines.push(...text.pipEngraved);
      if (ep) lines.push(text.pipEpilogue);
      return speak(lines);
    }
    case 'nico': {
      const lines = [...text.nicoWelcome];
      if (ep) lines.push(text.nicoEpilogue);
      return speak(lines);
    }
    case 'bain': {
      const lines = [...text.bainWelcome];
      if (ep) lines.push(text.bainEpilogue);
      return speak(lines);
    }
    default:
      return speak(text.unknown);
  }
}
