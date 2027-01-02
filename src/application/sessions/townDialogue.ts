import { isGardener } from '../../characters';
import { dungeonSeal } from '../../quests';
import { sessionPort } from './ports';
import { residentCell } from '../../assets';
import { ACTIVE_SKILL_BY_ID, townWeather, ANCHOR_PATROL_REWARD_POINTS, COLOR, SOUTH_BANK_ENCOUNTER, WEST_MIXED_ENCOUNTER, SOUTH_MEADOW_ENCOUNTER, FOREST_TRAVELER_ID, LAKE_WATCHER, CREEK_BRIDGEKEEPER, moonlit, PORTAL_BOOKBINDER, KNIGHT_MARK, VALLEY_BRIDGE_MARK, VALLEY_GUARD_MARK, studioProgress } from '../../data';
import { anchorPatrolStatus, ST } from '../../story';
import type { Change } from '../settlements/settle';
import { planTownDialogue } from '../../dialogue';
import { OUTFIT_PRICE, SWORD_PRICE } from './rules';
import type { PlayState } from './state';

export const townDialoguePort = sessionPort(
  ['garden', 'pages','day','hours','assets', 'poiFound', 'world', 'residents', 'quest', 'player', 'equipment', 'flags', 'hasAdventurerOutfit', 'inventory', 'quests',
    'progression', 'story', 'audio', 'addToast', 'saveNow', 'vitals', 'side', 'items',
    'reconcileProgress', 'capturedStrongholds', 'burst', 'economy', 'grantReward', 'say',
    'gearStatusLine', 'openShop', 'buySwordFromGeln', 'openForge', 'sideGoal',
    'buyOutfitFromLily'],
  ['mode', 'bannerT', 'bannerTitle', 'bannerSub'],
);

export function createTownDialogue(
  session: ReturnType<typeof townDialoguePort>,
  commit: (changes: readonly Change[]) => boolean,
) {
  function openNpcDialogue(n: PlayState['npcs'][number]): void {
    if(n.id==='mira' && session.quest.stage!==ST.WAKE && session.pages?.drawn('bridge'))session.addToast('米拉：桥修好了！北门东边蓝顶小屋的猫一直等你。');
    const { stage, kills } = session.quest;
    const { epilogue, firstPageFinalized, fireLearned, rewriteUnlocked } = session.flags;
    if (n.id === 'aila' && dungeonSeal(stage, rewriteUnlocked) === 'study') {
      session.say(n.name, n.portrait, ['拿稳画笔。跟着我，把断开的笔画连起来。', '记起来了吗？回东边地牢，照这样补完石门的封条。'], () => {
        if (dungeonSeal(session.quest.stage, session.flags.rewriteUnlocked) !== 'study') return;
        session.story.unlockRewrite();
        session.saveNow();
      });
      return;
    }
    const teacher=n.id;
    if((teacher==='geln' && session.equipment.sword || teacher==='luna' && fireLearned)
      && session.progression?.availableLessons){
      const lessons=session.progression.availableLessons(teacher);
      if(lessons.length){
        const lines=lessons.map(id=>ACTIVE_SKILL_BY_ID[id].name+' · '+ACTIVE_SKILL_BY_ID[id].desc);
        session.say(n.name,n.portrait,lines,()=>{
          if(session.progression.study(teacher,lessons,session.saveNow))
            session.addToast('学会 '+lessons.map(id=>ACTIVE_SKILL_BY_ID[id].name).join('、'),COLOR.cyan);
          else session.addToast('教学未保存，请重新交谈');
        });
        return;
      }
    }
    const owed = n.id === 'mira' ? session.economy().reserve : 0;
    const coin = session.items.coin;
    const plan = planTownDialogue(n.id, {
      stage,
      kills,
      epilogue,
      anchorPatrolRewarded: session.flags.anchorPatrolRewarded,
      firstPageFinalized,
      fireLearned: fireLearned satisfies boolean,
      rewriteUnlocked,
      captured: n.id === 'aila' || ((n.id === 'mira'||n.id==='roland') && stage === ST.EPILOGUE && epilogue)
        ? session.capturedStrongholds().length : 0,
      coin,
      reserve: owed,
      gearStatus: n.id === 'mira' ? session.gearStatusLine() : '',
      hasSword: session.equipment.sword,
      swordPrice: SWORD_PRICE,
      hasOutfit: n.id === 'lily' && session.hasAdventurerOutfit(),
      outfitPrice: OUTFIT_PRICE,
      side: session.side,
      sideGoal: n.id === 'geln' ? session.sideGoal() : '',
      bookbinder: n.id === PORTAL_BOOKBINDER.id ? {
        opened: stage === ST.EPILOGUE && epilogue, crossed: session.quest.portalUsed, choice: session.quest.valleyChoice,
        bridge: session.pages.has(VALLEY_BRIDGE_MARK), guard: session.pages.has(VALLEY_GUARD_MARK),
        knight: session.pages.has(KNIGHT_MARK), self: session.pages.has('studio_self'),
        ending: studioProgress(session.pages.has).ending?.id,
      } : undefined,
      creekBridge: n.id===CREEK_BRIDGEKEEPER.id ? {stone:!!session.poiFound?.stele_west?.opened,chest:!!session.poiFound?.chest_west?.opened} : undefined,
      lakeWatch: n.id===LAKE_WATCHER.id ? {fishing:!!session.poiFound?.fishing_lake?.opened, stone:!!session.poiFound?.stele_lake_return?.opened, moon:session.pages.has('moon'), staff:session.pages.has('staff'), moonOpen:moonlit(session.day,session.hours)} : undefined,
      travelerUnopened:n.id==='ranger'&&!session.poiFound?.[FOREST_TRAVELER_ID]?.opened,
      forestTraveler: n.id === 'rosa'||n.id==='ranger' ? session.poiFound?.[FOREST_TRAVELER_ID]?.travelerOutcome : undefined,
      westMixedEncounter: n.id === 'roland' && WEST_MIXED_ENCOUNTER.every(spawn => session.world?.monsterSpawns?.some(m => m.tx === spawn.tx && m.tz === spawn.tz && m.kind === spawn.kind)),
      southRoad: { meadowEncounter: n.id==='south_keeper' && stage>=ST.ANCHORS && SOUTH_MEADOW_ENCOUNTER.every(spawn => session.world?.monsterSpawns?.some(m=>m.tx===spawn.tx&&m.tz===spawn.tz&&m.kind===spawn.kind)), chest: !!session.poiFound?.chest_south?.opened, fishing: !!session.poiFound?.fishing_river?.opened, camp: !!session.poiFound?.camp_south?.opened,
        encounter: SOUTH_BANK_ENCOUNTER.every(spawn => session.world?.monsterSpawns?.some(m => m.tx === spawn.tx && m.tz === spawn.tz && m.kind === spawn.kind)) },
    });
    const task=session.quests?.errands?.talk(n.id);
    if(task&&(plan.kind==='shop'||!plan.after||plan.after==='restore')){
      const handover=task.key==='handover_3';
      if(handover&&session.items.herb<3){
        session.say(n.name,n.portrait,['还要三株月光草，等药园里的新芽长出来再来吧。']);
        return;
      }
      const lines=task.key==='accept'?[task.text,task.change.text]:[task.change.text];
      session.say(n.name,n.portrait,lines,()=>{
        if(!task.change.valid()||(handover&&session.items.herb<3))return;
        const changes:Change[]=[task.change];
        if(handover)changes.push(session.inventory.prepare({...session.items,herb:session.items.herb-3}));
        if(commit(changes)){
          if(plan.kind!=='shop'&&plan.after==='restore')session.vitals.refill();
          if(!session.saveNow()){
            for(const c of changes.reverse())c.rollback();
            session.addToast('保存失败，请重新交谈');
            return;
          }
        }
        if(plan.kind==='shop'&&townWeather(session.hours??12).open)session.openShop(plan.shop);
      });
      return;
    }
    if (plan.kind === 'shop') {
      if (!townWeather(session.hours ?? 12).open && n.id === 'balo') {
        session.say(n.name,n.portrait,['收摊啦。明早七点，我在广场东边开张。']);
        return;
      }
      session.openShop(plan.shop);
      return;
    }
    const actors = session.assets?.actors;
    const gesture = actors?.rigs?.find(residentCell(actors, n))?.motion('greet');
    if (gesture && !n.customClip) session.residents.playMotion(n, gesture.id, gesture.frames / gesture.fps);
    const { lines, after } = plan;
    if (!after) {
      const id=n.id;
      if(isGardener(id)) {
        const line=session.garden.talk(id);
        session.say(n.name,n.portrait,[...lines,line],()=>{
          if(session.garden.invite(id)) session.mode='traveler_choice';
          session.saveNow();
        });
        return;
      }
      session.say(n.name, n.portrait, [...lines]);
      return;
    }
    session.say(n.name, n.portrait, [...lines], () => {
      switch (after) {
        case 'register': {
          if (!session.quests.register()) return;
          const gained = session.grantReward({ coin: 20 });
          session.addToast(`预支第一单委托金 · ${gained}（学徒短剑 12 · 旧冒险装 8）`, COLOR.gold);
          session.addToast('任务更新：置办行头（短剑 / 旧冒险装 / 火球术）', COLOR.cyan);
          session.burst(n.x, n.y - 28, '#ffec9a', 12);
          session.audio.play('quest');
          session.saveNow();
          return;
        }
        case 'coverGap': {
          const gap = owed - coin;
          session.inventory.grant({ coin: owed - session.items.coin });
          session.addToast(`米拉垫付缺口：+${gap} 铜币（够买齐缺的剑和衣服了）`, COLOR.gold);
          session.audio.play('coin');
          session.saveNow();
          return;
        }
        case 'settleClear': {
          const reward=session.quests.settleClear();
          if(!reward)return;
          const gained=session.grantReward(reward);
          session.saveNow();
          session.audio.play('coin');
          session.addToast('首单结清 · '+gained,COLOR.gold);
          session.addToast('去街口断桥看看，桥下传来猫叫。',COLOR.cyan);
          return;
        }
        case 'startClear': {
          if (!session.quests.startClear()) return;
          const sample = session.grantReward({ potion: 1 });
          session.addToast('支线 · 回铁匠铺找格伦，听听渡口的旧事', COLOR.gold);
          session.addToast(`接到委托：清剿镇外魔物 0/3 · 试用品 ${sample}`, COLOR.cyan);
          session.addToast('按 H 喝药（+40 HP）· 魔物 17 秒后刷新，别贪刀', COLOR.textDim);
          session.burst(n.x, n.y - 28, '#7fe7ff', 12);
          session.audio.play('quest');
          session.saveNow();
          return;
        }
        case 'buySword': {
          session.buySwordFromGeln();
          return;
        }
        case 'acceptAndForge': {
          session.quests.advanceSide('accept');
          session.saveNow();
          session.openForge();
          return;
        }
        case 'forge': {
          session.openForge();
          return;
        }
        case 'buyOutfit': {
          session.buyOutfitFromLily();
          return;
        }
        case 'restore': {
          const p = session.player;
          session.vitals.refill();
          session.addToast('喝下蘑菇浓汤：生命与魔力已恢复', COLOR.green);
          session.burst(p.x, p.y - 12, '#ffd98a', 12);
          return;
        }
        case 'learnFire': {
          session.story.learnFire();
          session.vitals.refill(true);
          session.addToast('学会火球术 · 再与露娜交谈学习飞石术', '#c9b8ff');
          session.burst(n.x, n.y - 28, '#7fe7ff', 16);
          session.audio.play('levelup');
          session.reconcileProgress();
          session.saveNow();
          return;
        }
        case 'claimAnchorPatrol': {
          const stage = session.quest.stage;
          const captured = session.capturedStrongholds().length;
          if (anchorPatrolStatus({ stage, captured, epilogue: session.flags.epilogue,
            rewarded: session.flags.anchorPatrolRewarded }) !== 'ready') return;
          if (!commit([session.story.prepareAnchorPatrol(stage, captured),
            session.progression.preparePoints(ANCHOR_PATROL_REWARD_POINTS)])) {
            session.addToast('巡守领奖未完成：请先使用技能点再试。', COLOR.gold);
            return;
          }
          session.addToast(`巡守委托结清 · 技能点 +${ANCHOR_PATROL_REWARD_POINTS}`, COLOR.gold);
          session.audio.play('quest');
          session.saveNow();
          return;
        }
        case 'unlockRewrite': {
          if (!session.quests.acceptAnchors()) return;
          const gained = session.grantReward({ scroll: 1, ink: 6 });
          session.progression.grantPoints(1);
          session.story.unlockRewrite();
          session.bannerT = 4.5;
          session.bannerTitle = '第一页 · 落墨定稿';
          session.bannerSub = '回东边地牢补全石门封条 · 技能点 +1';
          session.addToast(`${gained} · 技能点 ×1`, COLOR.cyan);
          session.addToast('点画笔或按 F 释放「像素改写」· 6 MP', '#c9b8ff');
          session.burst(n.x, n.y - 26, '#7fe7ff', 18);
          session.audio.play('quest');
          session.saveNow();
          return;
        }
      }
    });
  }
  return { openNpcDialogue };
}
