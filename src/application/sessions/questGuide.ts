import { sketches, ST, MAIN_QUEST, KNIGHT_MARK, STUDIO, studioProgress } from '../../data';
import { sessionPort } from './ports';
import { anchorPatrol, mainQuestGuide, mainQuestTarget, mainQuestView } from '../../quests';
import { questGuideView, type QuestGuide } from '../../ui';


export const questGuidePort = sessionPort(
  ['assets','world','pages','quest', 'valley', 'viewX', 'viewY', 'viewW', 'viewH', 'player', 'npcs', 'portrait',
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
      kills:session.quest.kills,
      rewriteUnlocked: session.flags.rewriteUnlocked,
      hasSword: Boolean(session.equipment.sword),
      hasOutfit: session.hasAdventurerOutfit(),
      hasFireball: session.flags.fireLearned,
    };
  }

  function guildDoor(){
    return session.assets?.roomArt?.['morningstar-guild']&&session.world.objectInteractables.find(o=>o.id==='guild_door');
  }
  function bridge(){
    if(session.quest.stage!==ST.DUNGEON_DOOR||!session.pages||session.pages.has('learn_bridge'))return;
    return sketches.find(s=>s.id==='bridge');
  }
  function questTargetPos() {
    const cat=bridge();
    if(cat)return {x:cat.x,y:cat.y,label:'断桥下的猫叫'};
    const target=mainQuestTarget({
      ...facts(),
      player: session.player,
      npcs: session.npcs,
      monsters: session.monsters,
      nearestAnchor: () => session.nearestAnchorPos(true),
    });
    const gate=target?.label===MAIN_QUEST.targets.guild.label&&guildDoor();
    return gate?{x:gate.x,y:gate.y,label:'公会大厅 · 米拉'}:target;
  }

  function postgamePatrol() {
    if (!session.flags.epilogue || session.flags.anchorPatrolRewarded) return null;
    return anchorPatrol({
      stage: session.quest.stage, epilogue: session.flags.epilogue,
      rewarded: session.flags.anchorPatrolRewarded, player: session.player,
      captured: session.capturedStrongholds(), mira: guildDoor()??session.npcs.find(n => n.id === 'mira') ?? null,
    });
  }

  function questView() {
    if (session.valley) {
      if (session.valley.studio) {
        const key = session.valley.studio.room.key;
        const title = '第二章 · 遗忘画室';
        const back = '南门返回' + (key === 'foyer' ? '失色河谷' : STUDIO[STUDIO[key].back].title);
        const progress = '寻找被抹去的名字';
        if (key !== 'foyer') {
          const trial = STUDIO[key];
          // A cleared room still permits rematches. A dead body or paper echo
          // left in the room cannot keep the combat instruction on screen.
          if (!session.pages.has(trial.mark) || session.valley.monsters.some(m => !m.dead && m.fieldBoss === trial.boss))
            return { title, lines: [trial.hint, back], progress };
        }
        const { ending } = studioProgress(session.pages.has);
        if (ending) return { title, lines: [back, '终厅可回看结局'], progress: '结局 · ' + ending.name };
        const next = key === 'foyer' ? '北门通往展廊' : key === 'gallery' ? '东门通往深厅'
          : key === 'deep' ? '东门通往终厅' : '前往北侧画布选择归宿';
        return { title, lines: [next, back], progress };
      }
      const { query } = session.valley.data;
      const choice = session.quest.valleyChoice;
      const danger = session.valley.monsters.some(m => m.elite && !m.dead);
      return {
        title:'第二章 · 失色河谷',
        lines:choice==='lamp'?['落笔完成：灯火已复色。','可在东岸灯下休息。']:choice==='memory'?['落笔完成：渡口已复色。','蓝旗与渡船记得归途。']:['寻找东岸摆渡人（金点）。',danger?(query.bridgeRestored?'北桥已通·守卫，南路安全。':'北桥可补绘·守卫，南路安全。'):query.bridgeRestored?'北桥已通 · 南石路仍可走。':'北断桥可补绘，或走南路。'],
        progress:choice?(session.pages.has(KNIGHT_MARK)?'断剑西南 · 前往画室':'渡口东南 · 挑战残线骑士'):'还剩一笔颜色 · 可返回',
      };
    }
    if(bridge())return {title:'去街口断桥找小满',lines:['沿水渠回到面包铺附近，听听桥底的声音。'],progress:'主线 4 / 9'};
    return postgamePatrol()?.view ?? mainQuestView({
      ...facts(),
      capturedCount: session.capturedStrongholds().length,
      kills: session.quest.kills,
      coin: session.items.coin,
      ink: session.items.ink,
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
