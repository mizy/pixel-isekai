import { sessionPort } from './ports';
import { ACTIVE_SKILL_BY_ID,TOWN_DIALOGUE, clothingBenefits, COLOR, OUTFIT_BY_ID, STRONGHOLD_BY_ID, FOREST_TRAVELER_ID, travelerHomecomingLines, type StrongholdId } from '../../data';
import { ITEM_LIMITS } from '../../inventory';
import { ST } from '../../story';
import { CLOAK_HP_BONUS } from '../../characters';
import { OUTFIT_PRICE, RECAPTURE_STAGE, SWORD_PRICE } from './rules';
import type { PlayState } from './state';
import { protectsStarterBridge } from './pages';

export const interactionPort = sessionPort(
  ['progression','garden','interactables', 'world', 'hours','day','pages','capturedStrongholds','quest', 'player', 'npcs', 'poiFound', 'side', 'equipment', 'flags', 'hasAdventurerOutfit', 'gear', 'inventory',
    'quests', 'strongholds', 'story', 'audio', 'monsters', 'addToast', 'saveNow', 'vitals',
    'items', 'reconcileProgress', 'openDialogue', 'burst', 'addFloater',
    'grantReward', 'openNpcDialogue', 'handleAnchorInteract', 'handleObject', 'say',
    'openAnchor', 'currentOutfit'],
  [],
);

export function createInteraction(
  session: ReturnType<typeof interactionPort>,
) {
  // ---------- 交互与对话内容 ----------
  function interact(target: PlayState['interactables'][number]): void {
    if(!target.id.startsWith('page_')){
      if(!session.interactables.includes(target)||!(Math.hypot(target.x-session.player.x,target.y-session.player.y)<=target.r+4))return;
    }
    if(target.id.startsWith('page_')){
      const anchors=session.capturedStrongholds().length;
      const protect=protectsStarterBridge(session.quest.stage, session.flags.firstKill);
      if(session.pages.nearest(session.player,anchors,session.day,session.hours,protect)?.id!==target.id)return;
      if(target.id==='page_bridge'&&!session.pages.has('learn_bridge')){
        if(session.quest.stage<ST.DUNGEON_DOOR)return;
        session.say('窗台上的小满',21,['喵——','水里漂来一截树枝。小满往后缩，爪子勾在最后一块木板上。','你捡起岸边的半截炭，顺着石槽，把断开的那条线接上。'],()=>{
          if(session.pages.has('learn_bridge'))return;
          session.pages.paint('bridge',anchors,()=>false,false);
          session.burst(target.x,target.y,'#72ffe0',14);
          session.audio.play('scroll');
          session.addToast('小满踩过新木板，鞋面上多了两枚湿爪印。',COLOR.gold);
          session.saveNow();
        });
        return;
      }
      if(target.id==='page_home'){
        session.vitals.refill();
        session.say('窗台上的小满',21,session.pages.home());
        session.saveNow();
        return;
      }
      const line=session.pages.paint(target.id.slice(5),anchors,ink=>session.inventory.spend({ink}),
        protect);
      session.burst(target.x,target.y,'#72ffe0',14);
      if(target.id==='page_return'){
        const outcome=session.poiFound?.[FOREST_TRAVELER_ID]?.travelerOutcome;
        session.say('归来的旅人·梵恩',20,[...travelerHomecomingLines(outcome,session.side),line]);
      }else session.say('童年画册 · 墨 '+session.items.ink,8,[line]);
      session.saveNow();
      return;
    }
    if (target.kind === 'npc') {
      const npc = session.npcs[target.npcIndex ?? -1];
      if (npc) {
        const bond=session.pages.greet(npc.id);
        if(bond){
          session.addToast(npc.name+' · '+['初识','熟悉','挚友'][bond-1]+' ♥'.repeat(bond));
          if(bond===3)session.vitals.heal(15);
        }
        session.openNpcDialogue(npc);
      }
      return;
    }
    if (target.kind === 'herb') {
      if (!target.herbActive) return;
      if (session.items.herb >= ITEM_LIMITS.herb) {
        session.addToast('月光草已满，腾出空间后再采集', COLOR.gold);
        return;
      }
      target.herbActive = false;
      target.herbTimer = 24;
      session.garden.picked(target,session.player,session.npcs,session.world.circleBlocked);
      const gained = session.grantReward({ herb: 1 });
      session.quests.gatherHerbs(1);
      if(session.quests?.errands?.event('missing_herbs',target.id))session.saveNow();
      session.addToast(gained, COLOR.green);
      session.addFloater(target.x, target.y - 14, '+月光草', '#b8ffd0');
      session.burst(target.x, target.y - 6, '#c8ffe0', 8);
      session.audio.play('pickup');
      return;
    }
    if (target.kind === 'anchor') {
      session.handleAnchorInteract(target);
      return;
    }
    session.handleObject(target);
  }

  function handleAnchorInteract(target: PlayState['interactables'][number]): void {
    const id = target.strongholdId as StrongholdId;
    const def = STRONGHOLD_BY_ID[id];
    if (session.quest.stage < RECAPTURE_STAGE) {
      const text =
        session.quest.stage < ST.AILA
          ? '一枚沉睡的墨锚，石座上的纹路像没干透的墨。……先去西北遗迹找觉醒者·艾拉，问问它怎么用。'
          : '墨锚在你靠近时亮了一下。先把艾拉的话听完——落墨定稿得先知道怎么用。';
      session.say(`墨锚·${def.name}`, 12, [text]);
      return;
    }
    const guardsLeft = session.monsters.filter(
      (m) => !m.dead && m.role === 'guard' && m.strongholdId === id,
    ).length;
    const st = session.strongholds[id]!;
    if (!st.captured && guardsLeft > 0) {
      session.say(`墨锚·${def.name}`, 12, [
        `墨锚旁还有 ${guardsLeft} 名守卫在游荡。`,
        '清掉守卫后，再回到墨锚处按 E 落墨定稿。',
      ]);
      return;
    }
    session.openAnchor(id);
  }

  function say(speaker: string, portrait: number, texts: string[], onDone?: () => void): void {
    session.openDialogue(
      texts.map((text) => ({ speaker, portrait, text })),
      onDone,
    );
  }

  /** 主角当前头像索引：按当前时装（outfits 表）统一映射（现代装 16 / 冒险装 0） */
  function heroPortrait(): number {
    return OUTFIT_BY_ID[session.currentOutfit()].portrait;
  }

  function gearStatusLine(): string {
    const parts = [
      session.equipment.sword ? '短剑 ✓' : '短剑（格伦 12 铜币）',
      session.hasAdventurerOutfit() ? '旧冒险装 ✓' : '旧冒险装（莉莉 8 铜币）',
      session.flags.fireLearned ? '火球 ✓' : '火球（露娜 · 免费）',
    ];
    return `置办进度：${parts.join(' · ')} · 铜币 ${session.items.coin}`;
  }

  /** 格伦：花 12 金币买学徒短剑（真实扣款；买后 J 解锁） */
  function buySwordFromGeln(): void {
    if (session.equipment.sword) return;
    if (!session.inventory.spend({ coin: SWORD_PRICE })) {
      session.addToast(
        `铜币不足：学徒短剑要 ${SWORD_PRICE} 铜币（现有 ${session.items.coin}）。`,
        COLOR.gold,
      );
      session.audio.play('menu');
      return;
    }
    session.gear.grantWeapon();
    session.story.buySword();
    const p = session.player;
    session.burst(p.x, p.y - 14, '#ffe89a', 14);
    session.audio.play('trade');
    session.reconcileProgress();
    session.saveNow();
    const lessons=session.progression?.availableLessons?.('geln')??[];
    session.openDialogue(TOWN_DIALOGUE.firstSwordLesson(heroPortrait()),()=>{
      if(lessons.length) {
        const saved=session.progression.study('geln',lessons,session.saveNow);
        session.addToast(saved?'学会 '+lessons.map(id=>ACTIVE_SKILL_BY_ID[id].name).join('、'):'教学未保存，请再找格伦',COLOR.cyan);
      }
      session.addToast('学徒短剑 · 轻按普攻挥剑，连续按下衔接三式',COLOR.cyan);
    });
  }

  /** 莉莉：花 8 金币买旧冒险装（真实扣款；买后自动换上并切换行走表/头像/立绘） */
  function buyOutfitFromLily(): void {
    if (session.hasAdventurerOutfit()) return;
    if (!session.inventory.spend({ coin: OUTFIT_PRICE })) {
      session.addToast(
        `铜币不足：旧冒险装要 ${OUTFIT_PRICE} 铜币（现有 ${session.items.coin}）。`,
        COLOR.gold,
      );
      session.audio.play('menu');
      return;
    }
    session.gear.grantCloak();
    session.story.buyOutfit();
    const p = session.player;
    session.vitals.equipCloak(p.level,clothingBenefits(session.equipment.kit).hp);
    session.burst(p.x, p.y - 14, '#7fe7ff', 16);
    session.burst(p.x, p.y - 14, '#b9b2ff', 10);
    session.addToast(`换上了冒险者行头（-${OUTFIT_PRICE} 铜币）· 生命上限 +${CLOAK_HP_BONUS}`, COLOR.cyan);
    session.addToast('现代冲锋衣已收进行囊 · 可在背包中换穿（小人/头像/立绘同步）', COLOR.text);
    session.audio.play('trade');
    session.audio.play('quest');
    session.reconcileProgress();
    session.saveNow();
  }
  return {
    interact,
    handleAnchorInteract,
    say,
    heroPortrait,
    gearStatusLine,
    buySwordFromGeln,
    buyOutfitFromLily,
  };
}
