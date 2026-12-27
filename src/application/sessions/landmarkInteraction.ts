import { sessionPort } from './ports';
import type { Interactable } from '../../data';
import { COLOR } from '../../data';
import { ST } from '../../story';
import { NEXT_CANVAS_LINE } from '../../data';

export const landmarkInteractionPort = sessionPort(
  ['openValleyGate','quest', 'player', 'equipment', 'flags', 'heroPortrait', 'focus', 'quests', 'story',
    'endingSel', 'audio', 'addToast', 'saveNow', 'vitals', 'side', 'capturedStrongholds',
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
      case 'board':
        if (session.quest.stage >= ST.DUNGEON_DOOR) {
          session.say('委托告示板', 14, [
            '委托告示板：「清理镇外魔物 3 只，报酬 20 金币 + 10 墨」——已结清，署名处写着你的名字。',
            session.quest.stage >= ST.ANCHORS
              ? '旁边贴着新告示：「墨锚落墨指南：清守卫 → 带 8 墨 → 落墨定稿；每夜 21/23/01/03 时提防擦除潮。」'
              : '下面还贴着一张歪歪扭扭的纸条：「世界边缘在掉色，请勿靠近。」',
          ]);
        } else {
          session.say('委托告示板', 14, [
            '委托告示板：「清理镇外魔物 3 只，报酬 20 金币 + 10 墨」——署名是冒险者公会。新人可在米拉处预支委托金。',
            '下面还贴着一张歪歪扭扭的纸条：「世界边缘在掉色，请勿靠近。」',
          ]);
        }
        return;
      case 'guild_door':
        session.say('冒险者公会', 14, [
          '木门上挂着蓝金相间的公会徽记，门内传来翻动羊皮纸的声音。',
          session.quest.stage === ST.WAKE
            ? '接待员米拉就在门前的石阶旁——过去和她打个招呼吧。'
            : '米拉在门外忙着登记，她总能一眼看出谁是刚来这个世界的人。',
        ]);
        return;
      case 'anvil':
        if (session.equipment.sword) return session.openForge();
        session.say('铁匠铺熔炉', 1, [
          '铁匠铺的炉火劈啪作响，铁砧上还留着方方正正的锤印。',
          session.equipment.sword
            ? '格伦擦了把汗：「剑用得还顺手吧？护符、靴子那些好货得等后续委托的奖励。行商巴洛那有药水，莉莉那有旧冒险装。」'
            : '格伦朝柜角努努嘴：「学徒短剑，12 金币。按 J 挥剑前，你总得先有把家伙。」',
          session.quest.stage >= ST.ANCHORS
            ? '「墨锚加固」在墨锚面板里就能做：20 金币 + 4 墨，稳定度上限 5、夜潮减弱，还带一个补给点。'
            : '铁砧上的火星落在石板上，烫出一个方方正正的小坑。',
        ]);
        return;
      case 'tavern_door':
        session.say('醉月鹿酒馆', 5, [
          '门楣上挂着醉月鹿的木牌，暖黄的灯光从窗缝里漏出来。',
          '老板娘罗莎说，喝一碗蘑菇浓汤就能恢复全部生命与魔力。',
        ]);
        return;
      case 'tower_door':
        session.say('星辉魔法塔', 4, [
          '星辉魔法塔的符文门泛着微光，门内传来书页翻动的声音。',
          '学徒法师露娜就在塔前的石阶旁，她愿意教你火球——不过得先让她看看星辉认不认你。',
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
        const caps = session.capturedStrongholds().length;
        if (session.quest.stage === ST.DUNGEON_DOOR) {
          session.say(
            '腐朽地牢入口',
            11,
            [
              '腐朽地牢的石拱门上爬满紫色符文，门洞里吹出带着霉味的冷风。',
              '你贴近石门，听见低语混在方块杂音里：「……觉醒者……墨锚……两枚……守夜……」',
              '你记下了入口的位置——是时候去西北遗迹找那位「觉醒者」了。',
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
            '门上的刻字：「两枚墨锚，一夜守夜，深处自开。」——先去西北遗迹找艾拉问清楚。',
          ]);
        } else if (session.quest.stage === ST.ANCHORS || session.quest.stage === ST.WATCH) {
          session.say('腐朽地牢入口', 11, [
            '石门上刻着：「需两枚落墨据点与一夜守夜，深处封印方开。」',
            `当前：已占据点 ${caps}/4（需 2）· 守夜成功 ${session.flags.tidesDefended} 次（需 1）。`,
            session.quest.stage === ST.WATCH
              ? '夜潮会在夜 21 / 23 / 01 / 03 时到来，守在墨锚旁清完擦除团即可。'
              : '先去落墨定稿，占下至少两处据点。',
          ]);
        } else if (caps < 2) {
          session.say('腐朽地牢入口', 11, [
            '石门的封印重新合拢了——至少需要 2 处已落墨的据点。',
            `当前已占据点 ${caps}/4。清掉守卫，重新落墨定稿后再来。`,
          ]);
        } else {
          session.say(
            '腐朽地牢入口',
            11,
            [
              session.quest.stage === ST.DUNGEON
                ? '两枚墨锚的墨色在石门上流转，封印已经松开。'
                : '石阶下又传来了锁链声——哥布林王似乎又一次聚起了身形（可再次挑战刷取墨与金币）。',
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
          '石碑背面有一行新刻的小字：「取景框 480×270；每页画布 96×96 格（1536×1536 细像素），摊开是 4×4 页（6144×6144）。画布之外，是未加载的空白。」',
          '碑脚还刻着一行：「每一页收笔的那一笔，就是下一页的第 0 笔。」',
          session.flags.endingSeen || session.flags.epilogue
            ? '石碑脚下多了一行还带着湿墨的小字：「第 0 笔：把它画完。」'
            : '石碑旁的墨色淡淡发亮，像在等谁落下第 0 笔。',
        ]);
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
        const caps = session.capturedStrongholds().length;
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
              '你转身走回晨星镇。今晚的灯，还等着你去守。',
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
              '你的手指触到裂隙。那一瞬间，闪烁的棋盘格忽然拼成了一间熟悉的小屋——',
              '暖灯、数位板、还没画完的屏幕，还有一只停在画布前的手。',
              '你终于想明白了：这不是什么异世界。这是你从少年时就画、却一直搁在最后一笔之前的稿子。',
              '取景框只有 480×270，可每一页画布是 96×96 格；这 4×4 页摊开成 384×384 格的世界——他们不是被关在方格里的囚徒。是画想活，才把一滴墨从画外拽了进来。',
              '晨星镇一次次回到开头，不过是画停在结局之前，一遍一遍回到第一格。',
              '回去的办法，不是打赢谁——是给这幅画一个结局。每一页收笔的那一笔，就是下一页的第 0 笔。',
              '旧卷轴翻到背面，浮出一行墨迹：「第 0 笔：把它画完。」',
              '你抬起手，把那道缺席的线，落在了画布的尽头。',
              '——天亮前，你猛地睁开眼。出租屋，早上 8:47。',
              '屏幕上，晨星镇画完了：屋顶、星辉塔，还有那个蓝斗篷的小人。他朝你眨了下眼。',
              '手机亮着，编辑发来一句：「稿过了。这次没拖。」',
              '你摸了摸桌沿。这一页可以合上——也可以再翻开，继续把它养着。',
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
              `第一页还没收笔：已占据点 ${caps}/4（需 2）· 守夜成功 ${session.flags.tidesDefended} 次（需 1）· 哥布林王${session.flags.bossDefeated ? '已击败' : '尚未击败'}。`,
              '给这幅画一个结局——先去把该落的墨落完。',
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
