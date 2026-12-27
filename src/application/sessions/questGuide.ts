import { sessionPort } from './ports';
import { anchorPatrol, mainQuestGuide, mainQuestTarget, mainQuestView } from '../../quests';
import { questGuideView, type QuestGuide } from '../../ui';


export const questGuidePort = sessionPort(
  ['quest', 'tide', 'viewX', 'viewY', 'viewW', 'viewH', 'player', 'npcs', 'portrait',
    'equipment', 'flags', 'hasAdventurerOutfit', 'strongholds', 'monsters', 'items',
    'capturedStrongholds', 'nearestAnchorPos', 'questTargetPos'],
  [],
);

export function createQuestGuide(
  session: ReturnType<typeof questGuidePort>,
) {
  function facts() {
    return {
      stage: session.quest.stage,
      rewriteUnlocked: session.flags.rewriteUnlocked,
      hasSword: Boolean(session.equipment.sword),
      hasOutfit: session.hasAdventurerOutfit(),
      hasFireball: session.flags.fireLearned,
      tidesDefended: session.flags.tidesDefended,
      activeTide: session.tide.active ? session.tide.strongholdId ?? null : null,
    };
  }

  function questTargetPos() {
    return mainQuestTarget({
      ...facts(),
      player: session.player,
      npcs: session.npcs,
      monsters: session.monsters,
      captured: session.capturedStrongholds().map((id) => ({
        id,
        lastTideAbs: session.strongholds[id]!.lastTideAbs,
      })),
      nearestAnchor: () => session.nearestAnchorPos(true),
    });
  }

  function postgamePatrol() {
    if (!session.flags.epilogue || session.flags.anchorPatrolRewarded) return null;
    return anchorPatrol({
      stage: session.quest.stage, epilogue: session.flags.epilogue,
      rewarded: session.flags.anchorPatrolRewarded, player: session.player,
      captured: session.capturedStrongholds(), mira: session.npcs.find(n => n.id === 'mira') ?? null,
      tidesDefended: session.flags.tidesDefended, strongholdsLost: session.flags.strongholdsLost,
    });
  }

  function questView() {
    return postgamePatrol()?.view ?? mainQuestView({
      ...facts(),
      capturedCount: session.capturedStrongholds().length,
      kills: session.quest.kills,
      coin: session.items.coin,
      ink: session.items.ink,
      strongholdsLost: session.flags.strongholdsLost,
    });
  }

  function buildGuide(): QuestGuide | null {
    const guide = mainQuestGuide(session.quest.stage, session.player, session.questTargetPos(), {
      viewX: session.viewX,
      viewY: session.viewY,
      viewW: session.viewW,
      viewH: session.viewH,
      portrait: session.portrait,
    });
    return questGuideView(guide);
  }

  return { questTargetPos, questView, buildGuide, postgamePatrol };
}
