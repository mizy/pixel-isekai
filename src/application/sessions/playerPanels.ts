import {atPassage} from './district';
import { playerMaxHp } from '../../characters';
import { equipmentMana, equipmentSpeed } from './playerCreation';
import { canEquipShield, kitSwap, kitBonus, defense, type Kit, KNIGHT_MARK, VALLEY } from '../../data';
import { sessionPort } from './ports';
import { SKILL_MAX_RANK, skillUnlocked as canLearnRank } from '../../progression';
import { TILE, INTERIORS,interiorAtDoor, VALLEY_HUNTS, STRONGHOLDS, STRONGHOLD_BY_ID, strongholdAnchorPos } from '../../data';
import { quoteAction } from '../../economy';
import { ferryMapGoal } from '../../quests';
import { ST } from '../../story';
import type { HudData, InventoryView } from '../../ui';
import { createMapFog, inventorySkillRow, playerHud, playerInventory, playerPrompt } from '../../ui';
import { RECAPTURE_STAGE, REGION_NAMES, SkillKey } from './rules';

export const playerPanelsPort = sessionPort(
  ['canUseProp','areas','mapVisible','focus','gear','weaponChoice','inDungeon','valley','valleyStoryPrompt','valleyExitPrompt','progression','pages','down', 'attention', 'quest', 'world', 'lockTarget', 'player', 'equipment', 'flags', 'hasAdventurerOutfit',
    'heroPortrait', 'skills', 'ownedWeapons', 'skillPoints', 'skillSlots', 'panelTab',
    'bannerT', 'hintBarT', 'skillSel', 'panelMsg', 'strongholds', 'poiFound',
    'exploredRows', 'seenRegions', 'monsters', 'interactables', 'npcs', 'cam', 'input', 'mode',
    'clockLabel', 'side', 'items', 'capturedStrongholds', 'skillRank', 'skillCooldown',
    'activeSkillUnlocked', 'skillUnlocked', 'absTime', 'weaponDef',
    'rewriteBarrierDur', 'rewriteStunDur', 'regionName', 'mpRegenRate', 'findInteractable',
    'fireballDamage', 'swordDamage', 'stepBonus', 'currentOutfit', 'sideGoal', 'foundPoiCount',
    'questTargetPos', 'questView', 'postgamePatrol', 'currentPrompt', 'buildGuide', 'nextWeapon', 'heroCell', 'economy'],
  [],
);

export function createPlayerPanels(
  session: ReturnType<typeof playerPanelsPort>,
) {
  const fog = createMapFog();
  function buildHud(): HudData {
    const goal = ferryMapGoal(session.side, session.quest.stage);
    const point = goal?.kind === 'npc'
      ? session.npcs.find((n) => n.id === goal.id)
      : goal?.kind === 'anchor'
        ? strongholdAnchorPos(STRONGHOLD_BY_ID[goal.id])
        : goal ? session.interactables.find((it) => it.id === goal.id) : undefined;
    const sideTarget = goal && point ? { x: point.x, y: point.y + goal.offsetY } : null;
    const base = playerHud({
      combatAlpha: session.attention.combat,
      trackTarget: session.quest.stage === ST.CLEAR,
      navigation: (session.quest.stage === ST.WAKE && session.hintBarT > 1) ||
        session.attention.idle > 12 || session.down('v'),
      portraitIndex: session.heroPortrait(),
      player: session.player,
      quest: session.questView(),
      target: session.questTargetPos(),
      patrolTarget: session.postgamePatrol()?.target ?? null,
      portal: session.world.portal,
      valleyPending: !session.valley && !session.inDungeon && !session.quest.valleyChoice,
      strongholds: session.strongholds,
      poiFound: session.poiFound,
      side: session.side,
      sideTarget,
      playing: session.mode === 'play',
      epilogue: session.quest.stage === ST.EPILOGUE && session.flags.epilogue,
      currentPrompt: () => session.currentPrompt(),
      captured: session.capturedStrongholds(),
      clockLabel: session.clockLabel(),
      regionName: session.regionName(),
      sideGoal: () => session.sideGoal(),
      herb: session.items.herb,
      potions: session.items.potion,
      ink: session.items.ink,
      minimap: session.world.miniCanvas,
      touch: session.input.touchMode,
      hintBarT: session.hintBarT,
      bannerT: session.bannerT,
      buildGuide: () => session.buildGuide(),
      exploredRows: session.exploredRows,
      found: session.foundPoiCount(),
      seen: session.seenRegions.length,
      regionTotal: REGION_NAMES.length,
      skillSlots: session.skillSlots,
      skillCooldown: (id) => session.skillCooldown(id),
      activeSkillUnlocked: (id) => session.activeSkillUnlocked(id),
      weaponName: session.weaponDef()?.name,
      lockTarget: session.lockTarget,
    });
    if(session.areas.inn())return {...base,mapVisible:false,navigation:false,clockLabel:'',showKeybar:false,
      guide:null,markers:[],questTitle:'',questLines:[],comboActive:false,
      sideGoal:'',sideHint:undefined,knownPoi:null,prompt:session.mode==='play'?currentPrompt():null};
    const valley=session.valley;
    if(!valley)return {...base, mapVisible:session.mapVisible, fog:fog(base.exploreGrid,base.exploredRows)};
    if(valley.studio)return {...base,mapVisible:false,navigation:false,clockLabel:'',showKeybar:false,
      guide:null,markers:[],sideGoal:'',sideHint:undefined,
      knownPoi:null,prompt:session.mode==='play'?currentPrompt():null};
    const {query,surface}=valley.data;
    const choice=session.quest.valleyChoice;
    const danger=valley.monsters.find(m=>m.elite&&!m.dead);
    const hunts=VALLEY_HUNTS.filter(h=>!valley.monsters.some(m=>m.kind===h.kind&&m.dead));
    return {
      ...base, mapVisible:session.mapVisible, navigation:true, regionName:'失色河谷', clockLabel:'第二页',
      sideGoal:'', sideHint:undefined, knownPoi:null, guide:null,
      minimap:surface.miniCanvas,worldSize:query.width,exploreGrid:0,exploredRows:[],
      markers:[
        ...(session.pages.has(KNIGHT_MARK)?[{...VALLEY.studio,color:'#fae495',size:3}]:[]),
        {...query.exit,color:'#7fe7ff',size:3},
        {...query.destination,color:choice?'#a7e888':'#ffd45a',size:3},
        ...[query.bridgeWest,query.bridgeEast].map(p=>({...p,color:query.bridgeRestored?'#b8d8f3':'#95a1ad',size:2})),
        ...hunts.map(h=>({x:(h.tx+.5)*TILE,y:(h.tz+.5)*TILE,color:'#e792ff',size:2})),
        ...(danger?[{x:danger.x,y:danger.y,color:'#ff6578',size:3,blink:true}]:[]),
      ],
      discoveryLine:choice?'紫点狩猎 · 青返程 · 绿渡口':'紫点狩猎 · 青返程 · 金渡口', captured:0, strongholdTotal:0,
      territoryLine:'墨 '+session.items.ink,
      strongholdLine:'',prompt:currentPrompt(),
    };
  }

  function currentPrompt(): string | null {
    const inn=session.areas.inn();
    if(inn){
      const prefix=session.input.touchMode?'':'[E] ';
      if(inn.district){
        const gate=inn.district.door(session.player);
        return gate?prefix+gate.name:inn.district.canAid(session.player)?prefix+'协助巡卫 · 驱赶史莱姆':null;
      }
      if(inn.id==='morningstar-guild'&&atPassage(session.player))return prefix+'前往山麓街';
      const target=inn.data.target(session.player);
      if(!target&&inn.id==='moon-deer-tavern'&&session.quest.errands?.tavern_lost_item==='ask_3'&&
        Math.hypot(session.player.x-36,session.player.y-215)<=21)return prefix+'查看旅人包';
      return target?(session.input.touchMode?'':'[E] ')+({exit:'返回晨星镇',rosa:'罗莎 · 免费蘑菇汤',pip:'酒客 · 老皮',mira:'米拉 · 公会接待',board:'委托告示板',geln:'格伦 · 铁匠',anvil:'铁匠铺熔炉',luna:'露娜 · 魔法教学'})[target]:null;
    }
    if(session.pages.canUndo() && session.items.ink)return '交互 · 撤销伤势 1 墨';
    const stone=()=>session.canUseProp?.() ? (session.input.touchMode?'交互 · ':'[E] ')+'踢石头 · 长按投掷' : null;
    if(session.valley)return session.valleyExitPrompt() ? (session.input.touchMode?'返回晨星镇':'[E] 返回晨星镇') : session.valleyStoryPrompt() ?? stone();
    const point = session.findInteractable();
    if (!point) return stone();
    const room=interiorAtDoor(point.id);if(room)return (session.input.touchMode?'':'[E] ')+'进入'+INTERIORS[room].name;
    const strongholdId = point.kind === 'anchor'
      ? STRONGHOLDS.find(({ id }) => id === point.strongholdId)?.id
      : undefined;
    return playerPrompt({
      point: { id: point.id, kind: point.kind, label: point.label, strongholdId },
      touch: session.input.touchMode,
      forestTraveler: session.poiFound.traveler_forest?.travelerOutcome,
      side: session.side,
      recapture: session.quest.stage >= RECAPTURE_STAGE,
      canFinishFinale: session.quest.stage === ST.FINALE && !session.flags.endingSeen && !session.flags.epilogue,
      captured: !!strongholdId && session.strongholds[strongholdId].captured,
      guards: (id) => session.monsters.filter(
        (m) => !m.dead && m.role === 'guard' && m.strongholdId === id,
      ).length,
      ink: session.items.ink,
    });
  }

  function skill(key: SkillKey) {
    return {
      rank: session.skills[key],
      locked: !session.skillUnlocked(key),
      mastered: canLearnRank(key,{level:session.player.level,lessons:session.progression.read().lessons,
        sword:session.equipment.sword,hasFireball:session.flags.fireLearned,rewriteUnlocked:session.flags.rewriteUnlocked},false),
      points: session.skillPoints,
      maxRank: SKILL_MAX_RANK,
    };
  }

  function skillRow(
    key: SkillKey,
    name: string,
    icon: number,
    cost: string,
    desc: string,
    extra: { id?: string; kind?: 'basic' | 'active' | 'passive'; equippedSlot?: number } = {},
  ): InventoryView['skills'][number] {
    return inventorySkillRow(skill(key), name, icon, cost, desc, extra);
  }

  function buildInventory(): InventoryView {
    const nextWeapon = session.nextWeapon();
    const nextOwned = session.ownedWeapons.includes(nextWeapon.id);
    const quote = session.panelTab === 2 && session.equipment.sword && !nextOwned && nextWeapon.id !== 'apprentice_sword'
      ? quoteAction(session.economy(), { kind: 'buy', id: nextWeapon.id })
      : null;
    const weapon = session.weaponDef();
    const currentSerial = session.equipment.copies?.selected ?? session.equipment.finds?.selectedSerial;
    const choices = session.equipment.sword && (session.panelTab === 0 || session.panelTab === 2)
      ? Array.from({length:session.gear.optionCount()}, (_, option) => {
          const def = session.gear.preview(option);
          const serial = session.gear.optionSerial(option);
          return {...def, serial, honor: session.gear.honor(serial), locked:session.gear.isLocked(serial), option, owned:session.ownedWeapons.includes(def.id), damage:session.swordDamage(def)};
        }) : [];
    const kit = session.gear.kitView(session.items.gel);
    const candidate = kit.bag.items.find(i => i.slot === kit.selected);
    const totals = (bag: Kit) => {
      const bonus = kitBonus(bag);
      const { level, growth } = session.player;
      return {
        attack: session.swordDamage(weapon, bag),
        spell: session.fireballDamage(bag),
        guard: defense((session.skills.guard ?? 0) + (growth?.guard ?? 0), bonus.guard),
        hp: playerMaxHp(level, session.hasAdventurerOutfit(), bonus.hp),
        mana: equipmentMana(session.equipment.amulet, bag),
        speed: Math.round((equipmentSpeed(session.equipment.boots,bag) + session.stepBonus()) * 100),
        luck: bonus.luck,
      };
    };
    return playerInventory({
      ownsShield: session.ownedWeapons.some(canEquipShield),
      current:weapon ? {...weapon, serial: currentSerial, honor:session.gear.honor(currentSerial), locked: session.gear.isLocked(currentSerial), owned:true, damage:session.swordDamage(weapon)} : undefined,
      choices, choice:session.weaponChoice, cursor:session.focus.read('bag'), filter:session.focus.read('filter'),
      pending: session.progression.pending(),
      removal: session.gear.pendingRemoval(),
      power: session.skills.power ?? 0,
      kit, worn: totals(kit.bag), swap: candidate && totals(kitSwap(kit.bag,candidate)),
      growth:session.player.growth,
      guard: session.skills.guard ?? 0,
      relicSet: session.pages?.relics.setProgress(),
      player: session.player,
      outfit: session.currentOutfit(),
      hasOutfit: session.hasAdventurerOutfit(),
      weapon: session.weaponDef(),
      nextWeapon,
      nextOwned,
      nextSwordDamage: session.swordDamage(nextWeapon),
      nextPurchase: quote ? { error: quote.error, remainingCoins: quote.next?.items.coin ?? null } : null,
      items: session.items,
      equipment: session.equipment,
      skillSlots: session.skillSlots,
      skill,
      skillRank: (id) => session.skillRank(id),
      skillCooldown: (id) => session.skillCooldown(id),
      swordDamage: session.swordDamage(),
      fireLearned: session.flags.fireLearned satisfies boolean,
      fireballDamage: session.fireballDamage(),
      rewriteUnlocked: session.flags.rewriteUnlocked,
      rewriteBarrierDur: session.rewriteBarrierDur(),
      rewriteStunDur: session.rewriteStunDur(),
      panelTab: session.panelTab,
      touch: session.input.touchMode,
      mpRegenRate: session.mpRegenRate(),
      side: session.side,
      kills: session.quest.totalKills,
      skillPoints: session.skillPoints,
      skillSel: session.skillSel,
      panelMsg: session.panelMsg,
      heroCell: session.heroCell(),
      captured: session.capturedStrongholds().length,
    });
  }
  return { buildHud, currentPrompt, skillRow, buildInventory };
}
