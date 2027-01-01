import { dungeonSeal } from '../../quests';
import { sessionPort } from './ports';
import type { Interactable } from '../../data';
import { COLOR,interiorAtDoor } from '../../data';
import { ST } from '../../story';
import { NEXT_CANVAS_LINE } from '../../data';

export const landmarkInteractionPort = sessionPort(
  ['enterInn','openValleyGate','quest', 'player', 'equipment', 'flags', 'heroPortrait', 'focus', 'quests', 'story',
    'endingSel', 'audio', 'addToast', 'saveNow', 'vitals', 'side',
    'burst', 'say', 'openForge', 'handlePoi', 'enterDungeon'],
  ['bannerT', 'glitchT', 'cutsceneFlash', 'mode'],
);

export function createLandmarkInteraction(
  session: ReturnType<typeof landmarkInteractionPort>,
) {
  function handleObject(target: Interactable): void {
    if (target.id.startsWith('poi_')) {
      session.handlePoi(target.id.slice(4));
      return;
    }
    const room=interiorAtDoor(target.id);if(room){session.enterInn(room);return;}
    switch (target.id) {
      case 'fountain':
        session.say(
          '晨星喷泉',
          session.heroPortrait(),
          [
            '晨星喷泉的泉水清澈见底，水面上映出的你却带着一圈细细的像素网格。',
            session.flags.firstPageFinalized
              ? '水晶剑上的光不再闪烁，而是稳稳地亮着，像是终于落定的一笔。'
              : '你掬起一捧泉水——生命与魔力都恢复了。',
            '水波晃了一下，像有谁在画布另一头替你按了按笔尖。',
          ],
          () => {
            const p = session.player;
            session.vitals.refill();
            session.addToast('泉水的祝福：生命与魔力已恢复', COLOR.cyan);
            session.burst(p.x, p.y - 12, '#9be6ff', 12);
          },
        );
        return;
      case 'town_flower_trough':
        // Street flowerbed decoration only, separate from fountain healing.
        session.addToast('给花槽浇了点水，花叶轻颤', COLOR.cyan);
        session.burst(target.x, target.y - 13, '#b9ecff', 5);
        return;
      case 'board':
        if (session.quest.stage >= ST.DUNGEON_DOOR) {
          session.say('委托告示板', 14, [
            '委托告示板：「清理镇外魔物 3 只，报酬 20 铜币 + 10 墨」——已结清，署名处写着你的名字。',
            session.quest.stage >= ST.ANCHORS
              ? '旁边贴着新告示：「墨锚落墨指南：清守卫 → 带 8 墨 → 落墨定稿，占下两处可解开石门封印。」'
              : '下面还贴着一张歪歪扭扭的纸条：「世界边缘在掉色，请勿靠近。」',
          ]);
        } else {
          session.say('委托告示板', 14, [
            '委托告示板：「清理镇外魔物 3 只，报酬 20 铜币 + 10 墨」——署名是冒险者公会。新人可在米拉处预支委托金。',
            '下面还贴着一张歪歪扭扭的纸条：「世界边缘在掉色，请勿靠近。」',
          ]);
        }
        return;
      case 'anvil':
        if (session.equipment.sword) return session.openForge();
        session.say('铁匠铺熔炉', 1, [
          '铁匠铺的炉火劈啪作响，铁砧上还留着方方正正的锤印。',
          session.equipment.sword
            ? '格伦擦了把汗：「剑用得还顺手吧？护符、靴子那些好货得等后续委托的奖励。行商巴洛那有药水，莉莉那有旧冒险装。」'
            : '格伦朝柜角努努嘴：「学徒短剑，12 铜币。按 J 挥剑前，你总得先有把家伙。」',
          session.quest.stage >= ST.ANCHORS
            ? '「墨锚加固」在墨锚面板里就能做：20 铜币 + 4 墨，据点产出提高，还带一个补给点。'
            : '铁砧上的火星落在石板上，烫出一个方方正正的小坑。',
        ]);
        return;
      case 'portal':
        if (session.flags.epilogue && session.quest.stage===ST.EPILOGUE) {
          session.openValleyGate();
        } else if (session.flags.endingSeen || session.flags.epilogue) {
          session.say(
            '星界传送门',
            4,
            [
              '星界传送门的光幕上浮出一行清晰的方块字符：',
              NEXT_CANVAS_LINE,
              '……下一页还没有被画出来，可这一页已经被你养着了。',
            ],
            () => {
              session.glitchT = 1.0;
              session.quests.usePortal();
              session.addToast(`传送门低语：${NEXT_CANVAS_LINE}`, COLOR.cyan);
            },
          );
        } else {
          session.say(
            '星界传送门',
            4,
            [
              '星界传送门尚未激活——石台上的符文缺少「下一页世界」的坐标。',
              '你伸手触碰光幕，眼前闪过一行方块字符：v1.2 / PAGE 01 / 96×96 GRID / UNTITLED……',
              '取景框只有 480×270，可这一页画布远比框大。下一页，还没被画出来。',
            ],
            () => {
              session.glitchT = 1.2;
              session.quests.usePortal();
              session.addToast('传送门低语：第一页尚未收笔 · 96×96 格（1536×1536）', COLOR.cyan);
            },
          );
        }
        return;
      case 'dungeon': {
        const seal = dungeonSeal(session.quest.stage, session.flags.rewriteUnlocked);
        if (session.quest.stage === ST.DUNGEON_DOOR) {
          session.say(
            '腐朽地牢入口',
            11,
            [
              '林口的火堆还烫着。泥里一排杂乱的脚印，全都朝外。',
              '石门底下塞着一只小鞋，鞋带上缠了一截红线。',
              '你把封条上缺失的半圈描了下来。西北遗迹的艾拉或许认得它。',
            ],
            () => {
              if (!session.quests.investigateDoor()) return;
              session.addToast('任务更新：去西北遗迹拜访觉醒者·艾拉', COLOR.cyan);
              session.burst(target.x, target.y - 20, '#b58cff', 14);
              session.audio.play('quest');
              session.saveNow();
            },
          );
        } else if (session.quest.stage < ST.DUNGEON_DOOR) {
          session.say('腐朽地牢入口', 11, [
            '地牢入口阴森森的，石拱上刻着「腐朽地牢」四个大字。',
            '门口的哥布林咯咯笑着——先帮晨星镇把委托做完，再去公会问问吧。',
          ]);
        } else if (session.quest.stage === ST.AILA) {
          session.say('腐朽地牢入口', 11, [
            '石门的符文像被墨浸过一样发暗。',
            '门上的刻字：「两锚落墨，深处自开。」——先去西北遗迹找艾拉问清楚。',
          ]);
        } else if (seal === 'study') {
          session.say('腐朽地牢入口', 11, ['封条缺了一笔。去西北遗迹找艾拉重温「像素改写」。']);
        } else if (seal === 'paint') {
          session.say('腐朽地牢入口', 11, [
            '你认出了旧卷轴上的笔迹。石门上那个「开」字，少了最后一竖。',
            '你提起画笔，用「像素改写」补上这一竖。紫色符文逐个亮起，石门向两侧滑开。',
          ], () => {
            if (!session.quests.paintSeal(session.flags.rewriteUnlocked)) return;
            session.enterDungeon();
          });
        } else {
          session.say(
            '腐朽地牢入口',
            11,
            [
              session.quest.stage === ST.DUNGEON
                ? '石门上墨光流转，封印已经松开。'
                : '石阶下又传来了锁链声——哥布林王似乎又一次聚起了身形（可再次挑战刷取墨与铜币）。',
              session.quest.stage === ST.DUNGEON ? '推开石门，腐朽地牢的深处就在脚下。' : '要再进去看看吗？',
            ],
            () => {
              session.enterDungeon();
            },
          );
        }
        return;
      }
      case 'stele':
        session.say('古代石碑', 12, [
          '石碑上刻着古老的文字：「当勇者醒来，世界便以像素为砖，一格格铺开。」',
          '石碑背面留着两行刻度。第二行比第一行短了半截，末尾是艾拉的签名。',
          '碑脚还刻着一行：「每一页收笔的那一笔，就是下一页的第 0 笔。」',
          session.flags.endingSeen || session.flags.epilogue
            ? '石碑脚下多了一行还带着湿墨的小字：「第 0 笔：把它画完。」'
            : '石碑旁的墨色淡淡发亮，像在等谁落下第 0 笔。',
        ],()=>{if(session.quests?.errands?.event('ruin_folio','inspect_target'))session.saveNow()});
        return;
      case 'pond':
        if (session.side === 'shore') {
          session.say(
            '褪色的渡口',
            15,
            [
              '水底躺着一根名钉。钉面上只剩半个「芦」字。南边草丛里，一团黏液正透出细细的墨光。',
              '「客满了，等我再划一趟！」声音在水上打了个旋。去池南击败一只史莱姆，抢回最后一横。',
            ],
            () => {
              session.quests.advanceSide('search');
              session.saveNow();
            },
          );
          return;
        }
        if (session.side === 'lit' || session.side === 'engraved') {
          session.say('渡口', 15, [
            session.side === 'lit'
              ? '灯下又添了几双湿脚印。钉子上的字，一个也没留下。'
              : '「摆渡人小芦」。没有灯的夜里，石上的字仍映着月光。',
          ]);
          return;
        }
        session.say('月影池塘', 15, [
          '月影池塘的水面像一面碎掉的镜子，映出天上两轮月亮——其中一轮是方格状的。',
          '南岸的浅滩上有一枚墨锚，水边有史莱姆在蹦跶，似乎在守护着什么。',
        ]);
        return;
      case 'edge_rift_w':
      case 'edge_rift_n': {
        if (session.quest.stage < ST.AILA) {
          session.say(
            '世界边缘',
            13,
            [
              '你的手指触到了世界的边缘——棋盘格像没加载完的画布一样闪烁。',
              '……但现在还不是细看它的时候。先去帮晨星镇把眼前的麻烦解决吧。',
            ],
            () => {
              session.glitchT = 0.6;
            },
          );
        } else if (session.quest.stage === ST.AILA) {
          session.say(
            '世界边缘',
            13,
            [
              '裂隙在你指尖下轻轻颤动，像一页等待翻动的书。',
              '可你还有一件未了的事——去西北遗迹找觉醒者·艾拉。',
            ],
            () => {
              session.glitchT = 0.8;
            },
          );
        } else if (session.quest.stage >= ST.EPILOGUE || session.flags.epilogue) {
          session.say(
            '世界边缘',
            13,
            [
              '裂隙安静地合着，像一本已经写完、却被你留着继续翻看的书。',
              '棋盘格之外没有新的地图——只有「下一页」还没被画出来。',
              '你转身走回晨星镇。镇口的灯已经亮了。',
            ],
            () => {
              session.glitchT = 0.35;
            },
          );
        } else if (session.quest.stage === ST.FINALE) {
          // 终章：故障光里闪回现代房间一角 → 真相 → 画桌前惊醒 → 通关画面
          session.cutsceneFlash = true;
          session.glitchT = 2.2;
          session.say(
            '世界边缘',
            13,
            [
              '裂隙另一边，画桌上那只杯子还在晃。',
              '旧卷轴背面的墨透了出来。「第 0 笔。」',
              '你照着记忆，补上喷泉背后的那一小块石头。',
              '出租屋。早上 8:47。',
              '屏幕上的晨星镇已经画完了。窗外雨还没停。',
              '街角有个孩子，正用两只手替一盏快熄的灯挡雨。',
              '米拉合上账册。纸页间滑出一封退信，信封上写着「石溪村」。',
              '她把地图摊开，手指沿着河走了一遍。又走了一遍。',
            ],
            () => {
              session.glitchT = 2.4;
              session.cutsceneFlash = false;
              session.story.seeEnding();
              session.quests.touchEdge();
              session.focus.select('ending', 0);
              session.mode = 'ending';
              session.bannerT = 0;
              session.audio.play('quest');
              session.audio.play('levelup');
              session.saveNow();
            },
          );
        } else {
          session.say(
            '世界边缘',
            13,
            [
              '裂隙在你指尖下轻轻颤动，像一页等待翻动的书。',
              `第一页还没收笔：哥布林王${session.flags.bossDefeated ? '已击败' : '尚未击败'}。`,
              '去东边森林尽头的腐朽地牢，斩断墨王牵住的残线。',
            ],
            () => {
              session.glitchT = 0.7;
            },
          );
        }
        return;
      }
      case 'herb_garden':
        session.say('药草园', 1, [
          '整齐的药草畦里种着月光草，夜里会发出柔和的青白色微光。',
          '走近一株月光草，按 E 采集它。采完后它会在约 24 秒后重新长出来。',
        ]);
        return;
      default:
        session.say('调查', session.heroPortrait(), ['这里似乎没有什么特别的东西。']);
    }
  }
  return { handleObject };
}
