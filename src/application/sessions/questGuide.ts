import { mainQuestGuide, mainQuestTarget, mainQuestView } from '../../quests';
import { questGuideView, type QuestGuide } from '../../ui';

import type { PlayState } from './state';

export function createQuestGuide(
  session: Pick<
    PlayState,
    | 'player'
    | 'capturedStrongholds'
    | 'npcs'
    | 'quest'
    | 'equipment'
    | 'hasAdventurerOutfit'
    | 'flags'
    | 'monsters'
    | 'nearestAnchorPos'
    | 'tide'
    | 'strongholds'
    | 'items'
    | 'questTargetPos'
    | 'viewX'
    | 'viewY'
    | 'viewW'
    | 'portrait'
    | 'viewH'
  >,
) {
  function facts() {
    return {
      stage: session.quest.stage,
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

  function questView() {
    return mainQuestView({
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

  return { questTargetPos, questView, buildGuide };
}
