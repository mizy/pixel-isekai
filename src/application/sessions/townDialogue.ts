import { COLOR, STRONGHOLDS } from '../../data';
import { advanceQuest } from '../../quests';
import { ST } from '../../story';
import { OUTFIT_PRICE, SWORD_PRICE } from './rules';
import type { PlayState } from './state';

export function createTownDialogue(
  session: Pick<
    PlayState,
    | 'flags'
    | 'heroPortrait'
    | 'quest'
    | 'say'
    | 'grantReward'
    | 'addToast'
    | 'burst'
    | 'audio'
    | 'saveNow'
    | 'economy'
    | 'items'
    | 'gearStatusLine'
    | 'openShop'
    | 'equipment'
    | 'buySwordFromGeln'
    | 'side'
    | 'openForge'
    | 'sideGoal'
    | 'hasAdventurerOutfit'
    | 'buyOutfitFromLily'
    | 'player'
    | 'reconcileProgress'
    | 'skillPoints'
    | 'bannerT'
    | 'bannerTitle'
    | 'bannerSub'
    | 'capturedStrongholds'
  >,
) {
  function openNpcDialogue(n: PlayState['npcs'][number]): void {
    const ep = session.flags.epilogue;
    const hero = session.heroPortrait();
    switch (n.id) {
      case 'mira': {
        if (session.quest.stage === ST.WAKE) {
          session.say(
            n.name,
            n.portrait,
            [
              '欢迎来到晨星冒险者公会。……嗯？你身上这层微光，像一滴漏进画里的墨。',
              '我是米拉。登记就不收你钱了——可镇上不白给饭吃，想活下去得自己接委托。',
              '这一单是清剿镇外魔物三只。我先给你预支 20 金币委托金；完不成，这笔账会挂在你名下。',
              '还有，没剑没防身衣服别出镇。格伦的铁匠铺有把旧短剑，12 金币；莉莉的杂货摊有套旧冒险装，8 金币。',
              '正好 20 金币，花完剩 0。别嫌少——米拉大姐见惯了两手空空的新人。剑、衣服、再学个火球，齐了再来找我。',
            ],
            () => {
              session.quest.stage = ST.GEAR;
              const gained = session.grantReward({ coin: 20 });
              session.addToast(`预支第一单委托金 · ${gained}（学徒短剑 12 · 旧冒险装 8）`, COLOR.gold);
              session.addToast('任务更新：置办行头（短剑 / 旧冒险装 / 火球术）', COLOR.cyan);
              session.burst(n.x, n.y - 28, '#ffec9a', 12);
              session.audio.play('quest');
              session.saveNow();
            },
          );
        } else if (session.quest.stage === ST.GEAR) {
          const owed = session.economy().reserve;
          if (session.items.coin < owed) {
            // 防死锁：新人把预支金花在别处（如买药水）时，米拉再垫一次缺口，绝不卡死在「无剑无衣无钱」
            const gap = owed - session.items.coin;
            session.say(
              n.name,
              n.portrait,
              [
                '……你脸上写着「钱花到别处了」。行吧，米拉大姐再替你垫一次，别声张。',
                session.gearStatusLine(),
                '格伦在铁匠铺（短剑 12 金币），莉莉在集市（旧冒险装 8 金币），露娜在星辉魔法塔前（火球免费，但要她看看星辉认不认你）。',
              ],
              () => {
                session.items.coin = Math.max(session.items.coin, owed);
                session.addToast(`米拉垫付缺口：+${gap} 金币（够买齐缺的剑和衣服了）`, COLOR.gold);
                session.audio.play('coin');
                session.saveNow();
              },
            );
            return;
          }
          session.say(n.name, n.portrait, [
            '别急着往镇外跑。先把手里家伙和身上行头置办齐：',
            session.gearStatusLine(),
            '格伦在铁匠铺（短剑 12 金币），莉莉在集市（旧冒险装 8 金币），露娜在星辉魔法塔前（火球免费，但要她看看星辉认不认你）。',
          ]);
        } else if (session.quest.stage === ST.REPORT) {
          session.say(
            n.name,
            n.portrait,
            [
              '哟，行头齐了。剑、衣服、火球——看着总算像个能出门冒险的人了。',
              '清剿委托：镇外魔物三只。镇北月影池塘边有史莱姆，西北遗迹外有哥布林。',
              '这瓶回复药是试用品，按 H 喝，回 40 生命。记住，魔物倒下 17 秒会刷新，别贪刀。',
            ],
            () => {
              const sample = session.grantReward({ potion: 1 });
              session.addToast('支线 · 回铁匠铺找格伦，听听渡口的旧事', COLOR.gold);
              session.quest.stage = ST.CLEAR;
              session.quest.kills = 0;
              session.addToast(`接到委托：清剿镇外魔物 0/3 · 试用品 ${sample}`, COLOR.cyan);
              session.addToast('按 H 喝药（+40 HP）· 魔物 17 秒后刷新，别贪刀', COLOR.textDim);
              session.burst(n.x, n.y - 28, '#7fe7ff', 12);
              session.audio.play('quest');
              session.saveNow();
            },
          );
        } else if (session.quest.stage === ST.CLEAR) {
          session.say(n.name, n.portrait, [
            `清剿委托还在：魔物 ${session.quest.kills}/3。J 挥剑，K 火球；别硬扛。`,
            '药水用完了就回西花园喷泉掬一捧水，或者去醉月鹿喝碗浓汤——都能回满。',
          ]);
        } else if (session.quest.stage === ST.DUNGEON_DOOR) {
          session.say(n.name, n.portrait, [
            '干得漂亮！清剿委托尾款已经结清：+20 金币 +10 墨，墨放进了你的行囊。',
            '东边森林尽头有个腐朽地牢入口，去调查一下吧——那里最近总传出奇怪的方块杂音。',
          ]);
        } else if (session.quest.stage === ST.AILA) {
          session.say(n.name, n.portrait, [
            '艾拉在西北遗迹等你。她说世界是一页画，而我们是画里的像素……最近镇上确实多了些「墨」。',
            '去听听她怎么说吧。',
          ]);
        } else if (session.quest.stage === ST.ANCHORS) {
          session.say(n.name, n.portrait, [
            '艾拉说的墨锚，镇子周边一共有四枚：森林营地、月影池塘南岸、西北遗迹、腐朽地牢门前。',
            '清掉墨锚旁的守卫，再在墨锚处按 E 落墨定稿（每次消耗 8 墨）。先占下两处据点！',
            '墨不够就去清怪——魔物身上会凝出墨；已占据点也会定时产出。',
          ]);
        } else if (session.quest.stage === ST.WATCH) {
          session.say(n.name, n.portrait, [
            '入夜后 21、23、01、03 时，擦除潮会扑向已经落墨的据点。',
            '守在墨锚旁把擦除团清干净，稳定度就能恢复；没人守就会掉 1 点，掉光就失守。',
            '至少占下两处据点、守住一夜夜潮，地牢深处的封印才会松开。',
          ]);
        } else if (session.quest.stage === ST.DUNGEON) {
          session.say(n.name, n.portrait, [
            '地牢深处的封印松动了。去东边森林深处的腐朽地牢入口，推开石门。',
            '哥布林王吞了残稿和橡皮团，成了那层地牢的墨王。它倒下，残线松脱，四枚墨锚都会跟着共鸣。多带几瓶药水。',
          ]);
        } else if (session.quest.stage === ST.FINALE) {
          session.say(n.name, n.portrait, [
            '地牢里的震动传遍了全镇。昨晚大家好像都没被「重置」……去西/北世界边缘的裂隙，把最后一笔落下吧。',
          ]);
        } else {
          const lines = [
            '第一页收笔了，画布还在长——镇子不再重置，可你在镇上走动时它仍在慢慢铺开。',
            '未钉住的边角夜里还会起毛，擦除团照样会来。想守就守，想歇就歇。',
          ];
          if (ep) lines.push('……你把这页继续养着了。镇上的钟，今天第一次走到了新的刻度。');
          session.say(n.name, n.portrait, lines);
        }
        return;
      }
      case 'roland': {
        const lines: string[] = [];
        if (session.quest.stage === ST.WAKE) {
          lines.push('站住。……哦，是新来的。想在这座晨星镇落脚，先去西北边蓝顶的冒险者公会找米拉登记。');
          lines.push('世界边缘不是你现在该去的——那地方连路都像没画完，掉进去可没人捞你。');
        } else if (session.quest.stage === ST.GEAR) {
          lines.push(
            '置办行头？铁匠铺找格伦（短剑 12 金币），集市找杂货商莉莉（旧冒险装 8 金币），魔法去星辉塔前找露娜。',
          );
          lines.push('钱是米拉给你预支的吧？省着点花，别全买了酒。');
        } else {
          lines.push(
            '夜里魔法灯会亮起来，萤火从森林飘进来。可别在没准备好时走太远，世界边缘是还没加载的空白。',
          );
        }
        lines.push('按 Shift 可以疾行；受伤后按 H 喝回复药水。镇上的喷泉也能让你恢复精神。');
        if (session.quest.stage >= ST.ANCHORS)
          lines.push('墨锚的守卫我见过，块头不大但成群。清完再落墨，别硬闯夜潮。');
        if (ep) lines.push('昨晚我巡夜走了一条从没走过的路，居然没被什么拉回原地。……奇怪，但不坏。');
        session.say(n.name, n.portrait, lines);
        return;
      }
      case 'balo':
        session.openShop('balo');
        return;
      case 'geln': {
        if (session.quest.stage < ST.GEAR) {
          session.say(n.name, n.portrait, [
            '生面孔？先去西北边蓝顶的公会找米拉登记——没登记，我的铁不卖。',
            '……还有，你身上那件衣服太扎眼了。晨星镇可没这种料子。',
          ]);
          return;
        }
        if (!session.equipment.sword) {
          if (session.items.coin < SWORD_PRICE) {
            session.say(n.name, n.portrait, [
              `柜角那把学徒短剑，${SWORD_PRICE} 金币，少一个子儿都不行。`,
              `你手里只有 ${session.items.coin} 金币——去公会找米拉问问，登记完她会预支新人第一单的委托金。`,
            ]);
            return;
          }
          session.say(
            n.name,
            n.portrait,
            [
              '哟，新来的。就穿这身冲锋衣想在晨星镇外走动？先别说魔物，荆棘都能给你划开。',
              `柜角那把学徒短剑，剑刃有道裂，但顺手。${SWORD_PRICE} 金币，拿去。`,
              '按 J 挥剑——别对着空气使劲，剑光只打你面朝的方向。手臂别僵，劲儿从腰上送出去。',
            ],
            () => session.buySwordFromGeln(),
          );
          return;
        }
        if (session.quest.stage >= ST.CLEAR && session.side === 'idle') {
          session.say(
            n.name,
            n.portrait,
            [
              '你能帮我认一个字吗？我妹妹小芦在月影湖撑船。夜潮擦掉了船，今早她在账簿上的名字也少了一横。',
              '每晚我还会多盛一碗汤。我怕明天起来，连这碗汤留给谁都想不起来。',
              '镇北月影池塘南岸，墨锚北边两步。去水里找找她的名钉，再打倒岸边的史莱姆，把它吞下的笔画带回来。',
              '我把熔炉借给你。那根钉子只够打一盏灯，或刻一块碑。锤子落下去，就改不了了。',
            ],
            () => {
              session.side = advanceQuest(session.side, 'accept', session.quest.stage);
              session.saveNow();
              session.openForge();
            },
          );
          return;
        }
        const line =
          session.side === 'lit'
            ? '昨夜有三个人跟着灯火回了镇。桌上多出来的那碗汤……就分给他们吧。我已经想不起她的名字了。'
            : session.side === 'engraved'
              ? '小芦。今天一睁眼，我还记得。夜里渡口黑，得赔上我这盏炉灯，送最后一个人回家。'
              : session.sideGoal() || '先回公会接清剿。带着素材来，炉子随你用。';
        session.say(
          n.name,
          n.portrait,
          [line, '凝胶能黏合剑胚。哥布林耳淬重刃，月光草淬双刃。瞧瞧炉子吧。'],
          () => session.openForge(),
        );
        return;
      }
      case 'lily': {
        if (session.quest.stage < ST.GEAR) {
          session.say(n.name, n.portrait, [
            '新鲜面孔呀。……你这身冲锋衣，料子我都没见过。先去公会找米拉登记，回来再说买卖。',
          ]);
          return;
        }
        if (!session.hasAdventurerOutfit()) {
          if (session.items.coin < OUTFIT_PRICE) {
            session.say(n.name, n.portrait, [
              `旧冒险装一套 ${OUTFIT_PRICE} 金币：蓝斗篷、束腰衣、棕靴。……你只有 ${session.items.coin} 金币，不够哦。`,
              '钱不够就去找米拉。她对新人有办法——就是嘴上不饶人。',
            ]);
            return;
          }
          session.say(
            n.name,
            n.portrait,
            [
              '你这一身太扎眼了。镇上人看见冲锋衣，比看见魔物还稀奇。',
              `这套旧冒险装：蓝斗篷、束腰衣、棕靴，${OUTFIT_PRICE} 金币。虽然旧，至少夜里不把你当成一块没上色的布。`,
              '（你数出 8 金币。莉莉把衣服塞进你怀里，顺手把冲锋衣叠好递回来。）',
            ],
            () => session.buyOutfitFromLily(),
          );
          return;
        }
        session.openShop('lily');
        return;
      }
      case 'rosa': {
        const lines = [
          '欢迎来到醉月鹿酒馆！来一碗热腾腾的蘑菇浓汤，不收钱——异乡人第一次都这样。',
          '你看那盏灯，有时候会闪成整整齐齐的方格……大概是酒喝多了吧。',
        ];
        if (session.flags.firstPageFinalized)
          lines.push('昨晚我梦见酒馆的门第一次朝外开了。醒来时，锅里的汤还是热的。');
        if (ep) lines.push('汤的配方我今天多放了一撮盐——没人写过这个，是我自己想的。');
        session.say(n.name, n.portrait, lines, () => {
          const p = session.player;
          p.hp = p.maxHp;
          p.mp = p.maxMp;
          session.addToast('喝下蘑菇浓汤：生命与魔力已恢复', COLOR.green);
          session.burst(p.x, p.y - 12, '#ffd98a', 12);
        });
        return;
      }
      case 'luna': {
        if (session.quest.stage < ST.GEAR) {
          session.say(n.name, n.portrait, [
            '想学魔法？先去找公会登记。星辉不认没名没姓的人。',
            '……还有，你那件衣服亮得晃眼，是什么布料呀？',
          ]);
          return;
        }
        if (!session.flags.fireLearned) {
          session.say(
            n.name,
            n.portrait,
            [
              '你是米拉说的那个新人？想学火球？不是谁都能放——先看看星辉认不认你。',
              '（露娜用粉笔在石阶上画了个小符文圈，又递来一张星辉试纸）把手放上来，别紧张。',
              '……咦，纸亮了。你身上那一点墨，居然让星辉应了。',
              '听好：魔力是向世界借来的一小段光。按 K 把光扔出去，消耗 4 点魔力，命中是 7 点伤害。',
              '别乱烧森林。还有——魔物死了 17 秒会刷新，别贪刀。魔力会自己慢慢回来。',
            ],
            () => {
              session.flags.fireLearned = true;
              session.player.mp = session.player.maxMp;
              session.addToast('学会「火球术」（K · 4 MP · 7 伤害）', '#c9b8ff');
              session.burst(n.x, n.y - 28, '#7fe7ff', 16);
              session.audio.play('levelup');
              session.reconcileProgress();
              session.saveNow();
            },
          );
          return;
        }
        const lines = [
          '老师说，魔法是向世界借来的一小段光。按 K 把这段光扔出去——消耗 4 点魔力哦。',
          '魔力会自己慢慢回来。至于世界边缘为什么是一格一格的……老师不让我说。',
          '如果你想知道「画布」的真相，去西北遗迹找艾拉，她是觉醒了的人。',
        ];
        if (session.flags.rewriteUnlocked)
          lines.push(
            '艾拉教你的「像素改写」……按 L 释放，消耗 6 魔力。屏障能挡下一次伤害，还能定住附近的小怪。',
          );
        if (ep) lines.push('老师今天没有拦我谈论画布。他说，也许画布可以多出一页。');
        session.say(n.name, n.portrait, lines);
        return;
      }
      case 'vera': {
        const lines = [
          '欢迎来药草园！月光草只在夜里发光，走进园子按 E 就能采到。',
          '采完要等一会儿才会重新长出来——这里的植物也逃不过「刷新」呢。',
        ];
        if (ep) lines.push('今早有一株月光草没有按老样子长回来，它换了个位置。我觉得是好事。');
        session.say(n.name, n.portrait, lines);
        return;
      }
      case 'aila': {
        if (session.quest.stage === ST.AILA) {
          session.say(
            n.name,
            n.portrait,
            [
              '你来了。你能看见吧——天空的色带，树木的方格，还有世界边缘没加载的空白。',
              '我们活在一页画里。你眼前这格取景框只有 480×270 枚像素；每页画布是 96×96 格，1536×1536 细像素。而这片乡野是画册摊开的 4×4 页——384×384 格，6144×6144 细像素。',
              '每到夜里，画布会把住民与魔物「重置」：魔物刷新，镇民重复同样的话。',
              '而你不一样。画布没有你的名册，把你当成一滴掉进来的墨——所以你不被重置，能记住、能改写，星辉也认你。',
              '把墨落在锚点上，就能把一方土地「定稿」。我感应到四枚墨锚：森林营地、月影池塘南岸、西北遗迹、腐朽地牢门前。',
              '先占下两处据点，再守住一夜擦除潮。落墨会沿地脉渗进地牢封条，守过一夜，画布才认这一页定稿。',
              '这枚旧卷轴和 6 滴墨交给你。卷轴是我落进来那天，从地牢封条和画布褶皱里掉出来的；背面有作者的口吻。',
              '地牢深处的哥布林王吞了残稿和橡皮团，成了墨王。它倒下，残线松脱，四枚墨锚才会一起共鸣。',
              '升级会得到技能点——按 B 打开行囊「技能」页；新招式「像素改写」按 L 释放。',
            ],
            () => {
              session.quest.stage = ST.ANCHORS;
              const gained = session.grantReward({ scroll: 1, ink: 6 });
              session.skillPoints += 1;
              session.flags.rewriteUnlocked = true;
              session.bannerT = 4.5;
              session.bannerTitle = '第一页 · 落墨定稿';
              session.bannerSub = '去 4 处墨锚落墨（需占 2 处）· 获得 1 技能点';
              session.addToast(`${gained} · 技能点 ×1`, COLOR.cyan);
              session.addToast('解锁「像素改写」（L）：6 MP · 屏障 + 定身周围小怪', '#c9b8ff');
              session.burst(n.x, n.y - 26, '#7fe7ff', 18);
              session.audio.play('quest');
              session.saveNow();
            },
          );
        } else if (session.quest.stage < ST.AILA) {
          session.say(n.name, n.portrait, [
            '石碑上刻着：「世界之外还有世界，画布之外还有画布。」',
            '……你还没准备好听下一句。先去帮晨星镇把眼前的麻烦解决吧。',
          ]);
        } else if (session.quest.stage <= ST.DUNGEON) {
          const lines: string[] = [];
          if (session.quest.stage === ST.ANCHORS)
            lines.push('墨锚已经醒了。清掉守卫，在墨锚处落墨定稿，先占下两处据点。');
          if (session.quest.stage === ST.WATCH)
            lines.push('擦除潮会在夜里扑向已落墨的据点。守住一次，稳定度就会恢复，地牢的封印也会松动。');
          if (session.quest.stage === ST.DUNGEON)
            lines.push('封印已经松开。哥布林王在腐朽地牢深处等你——它吞了残稿，它倒下，残线才会松脱。');
          lines.push(
            `当前：已占据点 ${session.capturedStrongholds().length}/${STRONGHOLDS.length} · 守夜成功 ${session.flags.tidesDefended} 次。`,
          );
          session.say(n.name, n.portrait, lines);
        } else if (session.quest.stage === ST.FINALE) {
          session.say(n.name, n.portrait, [
            '你听见了吗？镇子今晚没有重置……画布在等最后一笔。',
            '去西/北世界边缘的裂隙，把「第 0 笔」落下去。一页收笔的那一笔，就是下一页的第 0 笔。',
          ]);
        } else {
          session.say(n.name, n.portrait, [
            '第一页收笔了。你把这页继续养着——画布还在长，未钉住的边角夜里仍会起毛。',
            ep
              ? '镇民们开始说一些「没被写过」的话。我想，那是好兆头。'
              : '也许那幅画只是想活，不是想困住谁。',
          ]);
        }
        return;
      }
      case 'ranger': {
        const lines = [
          '东边森林尽头就是腐朽地牢，里面的哥布林被紫色符文弄得格外狂躁。',
          '地牢上面的字？我看不懂，但每次抬头看，都像被什么东西盯着。',
        ];
        if (session.quest.stage >= ST.ANCHORS)
          lines.push('森林营地那枚墨锚就在我的巡林路线上。落墨之后，夜里会有擦除团过来——记得回来守。');
        if (ep) lines.push('今天林子里多了一条我没走过的小路。我打算顺着它走到底看看。');
        session.say(n.name, n.portrait, lines);
        return;
      }
      case 'tom': {
        const lines = [
          '今天的魔法灯格外亮。听说灯芯里封着星星碎片。',
          '你从哪儿来的？你说话的口音……像从画布外面来的。',
        ];
        if (ep) lines.push('我昨天说了句从没说过的话——好像没人给我写台词了。嘿，感觉不错。');
        session.say(n.name, n.portrait, lines);
        return;
      }
      case 'pip': {
        const lines = [
          '醉月鹿的麦酒是全镇最好的！不过我总觉得，酒杯第二次端上来时和第一次一模一样。',
          '老板娘说那是「循环动画」，我听不懂，但酒是真的好喝。',
        ];
        if (ep) lines.push('今天的第二杯酒……味道居然和第一杯不一样！伙计，这世界终于有点新鲜事了。');
        session.say(n.name, n.portrait, lines);
        return;
      }
      case 'nico': {
        const lines = [
          '嘘——月光草在夜里会发光，像一小片一小片的月亮。',
          '采的时候轻一点，它们刷新一次要等好久呢。',
        ];
        if (ep) lines.push('我把月光草移栽了一株到新的花盆里——它真的活了！');
        session.say(n.name, n.portrait, lines);
        return;
      }
      case 'bain': {
        const lines = [
          '北边路上有魔物，小心些。再往北就是没加载出来的世界边缘了。',
          '我每天在这条路上走同样的步子，站同样的岗。习惯就好。',
        ];
        if (ep) lines.push('我今天换了条巡逻路线，没人把我拉回去。……看来画布真的翻页了。');
        session.say(n.name, n.portrait, lines);
        return;
      }
      default:
        session.say(n.name, n.portrait, ['……（对方朝你点了点头）']);
    }
    void hero;
  }
  return { openNpcDialogue };
}
