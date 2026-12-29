import { STUDIO } from '../../data';
import { KNIGHT_MARK } from '../../data';
import { sessionPort } from './ports';
import { anchorPatrol, mainQuestGuide, mainQuestTarget, mainQuestView } from '../../quests';
import { questGuideView, type QuestGuide } from '../../ui';


export const questGuidePort = sessionPort(
  ['pages','quest', 'valley', 'tide', 'viewX', 'viewY', 'viewW', 'viewH', 'player', 'npcs', 'portrait',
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
    if (session.valley) {
      if(session.valley.studio)return {title:'第二章 · 遗忘画室',lines:session.valley.studio.room.key==='foyer'?
        ['北门通往展廊。','南门返回失色河谷。']:[STUDIO[session.valley.studio.room.key].hint,'南门可返回。'],progress:'寻找被抹去的名字'};
      const { query } = session.valley.data;
      const choice = session.quest.valleyChoice;
      const danger = session.valley.monsters.some(m => m.elite && !m.dead);
      return {
        title:'第二章 · 失色河谷',
        lines:choice==='lamp'?['落笔完成：灯火已复色。','可在东岸灯下休息。']:choice==='memory'?['落笔完成：渡口已复色。','蓝旗与渡船记得归途。']:['寻找东岸摆渡人（金点）。',danger?(query.bridgeRestored?'北桥已通·守卫，南路安全。':'北桥可补绘·守卫，南路安全。'):query.bridgeRestored?'北桥已通 · 南石路仍可走。':'北断桥可补绘，或走南路。'],
        progress:choice?(session.pages.has(KNIGHT_MARK)?'断剑西南 · 前往画室':'渡口东南 · 挑战残线骑士'):'还剩一笔颜色 · 可返回',
      };
    }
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
