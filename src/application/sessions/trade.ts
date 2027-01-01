import { present } from './battleFeedback';
import { type Change } from '../settlements/settle';
import { planWeave, RECIPES, planCraft } from '../../crafting';
import { isWeave, clothingPatterns, type ClothingPattern, FERRY_REWARDS, forgeTraits, forgeQuality, WEAPON_BY_ID, MAX_REFINE, resolveWeaponStats, type StrongholdId } from '../../data';
import { quoteAction, type Action, type Economy } from '../../economy';
import { AMULET_MP_REGEN } from '../../characters';
import { getQuestView } from '../../quests';
import { ST } from '../../story';
import * as UI from '../../ui';
import { panelInput } from './menuInput';
import { BOOTS_SPEED_BONUS, OUTFIT_PRICE, SWORD_PRICE, weaponChangeBlocked } from './rules';
import type { PlayState } from './state';

export function createTrade(
  session: Pick<
    PlayState,
    | 'mode'
    | 'sceneGeneration'
    | 'deferUntilStable'
    | 'occupation'
    | 'quests'
    | 'quest'
    | 'equipment'
    | 'hasAdventurerOutfit'
    | 'items'
    | 'ownedWeapons'
    | 'levels'
    | 'side'
    | 'strongholds'
    | 'audio'
    | 'inventory'
    | 'rng'
    | 'gear'
    | 'saveNow'
    | 'player'
    | 'pendingSkill'
    | 'jump'
    | 'dash'
  >,
  commit: (changes: readonly Change[]) => boolean,
) {
  function economy(anchorId?: StrongholdId): Economy {
    const reserve =
      session.quest.stage === ST.GEAR
        ? (session.equipment.sword ? 0 : SWORD_PRICE) + (session.hasAdventurerOutfit() ? 0 : OUTFIT_PRICE)
        : 0;
    return {
      items: { ...session.items },
      ownedWeapons: [...session.ownedWeapons],
      levels: { ...session.levels },
      reserve,
      copySlot: session.gear.copySlot() ?? null,
      spearFull: session.gear.spearFull(),
      stage: session.quest.stage,
      side: session.side,
      anchor: anchorId ? { ...session.strongholds[anchorId] } : undefined,
    };
  }

  // Menu input may arrive inside a fixed step. Only the stable boundary can save.
  let pending:number|undefined;
  function submitTrade(run:()=>void){
    const scene=session.sceneGeneration(),mode=session.mode;
    if(busy||pending===scene)return;
    pending=scene;
    const flush=()=>{
      if(pending!==scene)return;
      pending=undefined;
      if(session.sceneGeneration()===scene&&session.mode===mode)run();
    };
    if(!session.deferUntilStable(flush))flush();
  }
  let busy=false;
  function transact(action: Action, anchorId?: StrongholdId): string {
    if(busy)return '交易中，请稍候';
    busy=true;
    try{return execute(action,anchorId)}finally{busy=false}
  }
  function execute(action: Action, anchorId?: StrongholdId): string {
    if ((action.kind === 'temper' || action.kind === 'buy' || action.kind === 'forge' || action.kind === 'upgrade') && weaponChangeBlocked(session))
      return '连段或技能结束后再换装';
    const { next, error, result } = quoteAction(economy(anchorId), action);
    if (!next) {
      session.audio.play('menu');
      return error;
    }
    const rolls=session.rng?.gearRolls?.();
    const restoreRolls=()=>{if(rolls)session.rng.restoreGearRolls(rolls,0)};
    if (action.kind === 'temper') {
      const payment = session.inventory.prepare(next.items);
      const before = session.gear.read();
      if (!commit([payment])) return '交易状态已变化，请重试';
      const made = session.gear.collectSpear(session.rng.forge, action.branch, 'forge');
      if (!made || !session.saveNow()) {
        payment.rollback();
        restoreRolls();
        if (made) session.gear.restore(before);
        return made ? '保存失败，已退还材料' : '打造失败，已退还材料';
      }
      present(() => session.audio.play('trade'));
      return '已入行囊 · ' + made.name;
    }
    const traits = next.duplicate ? forgeTraits(session.rng.forge()) : undefined;
    const changes: Change[] = [
      session.inventory.prepare(next.items),
      session.gear.prepare({ ownedWeapons: next.ownedWeapons, levels: next.levels, equip: next.equip, duplicate: next.duplicate, traits }),
    ];
    if (action.kind === 'story') changes.push(session.quests.prepareSide(action.branch));
    if (anchorId && next.stability !== undefined)
      changes.push(session.occupation.prepareRepair(anchorId, next.stability));
    if (!commit(changes)) {
      restoreRolls();
      return '交易状态已变化，请重试';
    }
    if (session.saveNow() === false) {
      for (const change of changes.reverse()) change.rollback();
      restoreRolls();
      if(action.kind!=='upgrade'&&action.kind!=='forge')return '保存失败，已撤销交易';
      return action.kind === 'forge' ? '保存失败，已撤销锻造并退还材料' : '保存失败，已撤销强化并退还材料';
    }
    present(() => session.audio.play('trade'));
    return traits ? forgeQuality(traits) + ' · ' + result : result;
  }

  return { economy, transact, submitTrade };
}

export function createShopMenu(
  session: Pick<
    PlayState,
    | 'input'
    | 'pressed'
    | 'submitTrade'
    | 'shopNpc'
    | 'shopMsg'
    | 'mode'
    | 'motion'
    | 'audio'
    | 'transact'
  >,
) {
  function openShop(npcId: string): void {
    session.shopNpc = npcId;
    session.shopMsg = '';
    session.mode = 'shop';
    session.motion.stop();
    session.audio.play('dialog');
  }

  function updateShop(): void {
    if (session.mode !== 'shop') return;
    const item = UI.shopIntent(panelInput(session));
    if (item === 'close') {
      session.shopNpc = '';
      session.shopMsg = '';
      session.mode = 'play';
      session.audio.play('menu');
    } else if (item) {
      const npc=session.shopNpc;
      session.submitTrade(()=>{
        if(npc===session.shopNpc)
          session.shopMsg=session.transact(item==='potion'?{kind:'potion'}:{kind:'sell',item});
      });
    }
  }

  return { openShop, updateShop };
}

// Keep the IDs of existing upgrades and ferry choices. Equipment is sold for coins.
const services = RECIPES.map((recipe,index) => {
  const a = recipe.action;
  if (a.kind !== 'forge') return { ...recipe, index };
  const action: Action = { kind: 'buy', id: a.id };
  return { index, action, label: '购买 · ' + WEAPON_BY_ID[a.id].name, tip: recipe.tip };
}).filter(service => service.action.kind !== 'temper');

const pieces=Object.freeze(Object.values(clothingPatterns));
const labels=Object.freeze([...services.map(s=>s.label),...pieces.map(p=>(isWeave(p.id)?'共鸣 · ':'衣装 · ')+p.name)]);
export function createForgeMenu(
  session: Pick<
    PlayState,
    | 'gear' | 'inventory' | 'saveNow' | 'rng'
    | 'submitTrade'
    | 'input'
    | 'pressed'
    | 'focus'
    | 'forgeSel'
    | 'side'
    | 'forgeMsg'
    | 'mode'
    | 'audio'
    | 'quest'
    | 'strongholds'
    | 'economy'
    | 'levels'
    | 'items'
    | 'equipment'
    | 'weaponDef'
    | 'transact'
  >,
) {
  function openForge(): void {
    session.focus.select('forge', session.side === 'forge' ? 5 : 0);
    session.forgeMsg = '';
    session.mode = 'forge';
    session.audio.play('menu');
  }

  function sideGoal(): string {
    return getQuestView(session.side, session.quest.stage, session.strongholds.pond.captured);
  }

  function forgeView(): UI.ForgeView {
    const snapshot = session.economy();
    const piece=pieces[session.forgeSel-services.length];
    if(piece){
      const {cost,error}=planWeave(piece.id,session.items.gel,session.equipment.kit);
      return UI.forgePreview({labels,sel:session.forgeSel,cost,error,items:session.items,weapon:null,
        preview:{weave:piece.id},tip:!isWeave(piece.id)?piece.name:piece.name+' · '+(piece.tone==='silver'?'银鬃':'星火')+'套装',
        msg:session.forgeMsg,touch:session.input.touchMode});
    }
    const sel = services[session.forgeSel] ? session.forgeSel : 0;
    const { index, action, tip } = services[sel]!;
    const { quote: q, budget } = action.kind === 'buy'
      ? { quote: quoteAction(snapshot, action), budget: undefined }
      : planCraft(snapshot, index);
    let target = tip;
    if (action.kind === 'upgrade') {
      const serial = action.id === 'traveler_spear' ? session.equipment?.finds?.selectedSerial
        : session.equipment?.weapon === action.id ? session.equipment.copies?.selected : undefined;
      if (action.id === 'traveler_spear' || session.equipment?.copies?.items.some(i => i.id === action.id))
        target = (serial ? '#' + serial : '基础款') + ' · ' + tip;
    }
    let preview: UI.ForgeFacts['preview'];
    if ('id' in action) {
      const levels = { ...snapshot.levels };
      if (action.kind === 'upgrade') {
        const roll = session.equipment?.finds?.selected;
        const copies = session.equipment?.copies;
        const copy = copies?.items.find(i => i.serial === copies.selected && i.id === action.id);
        const before = snapshot.ownedWeapons.includes(action.id) ? resolveWeaponStats(action.id, levels, roll, copy) : null;
        const capped = levels[action.id] >= MAX_REFINE;
        // Valid plans use the authoritative quote; a missing resource may still show the intended next rank.
        if (!capped) levels[action.id]++;
        preview = {
          next: resolveWeaponStats(action.id, q.next?.levels ?? levels, roll, copy),
          upgrade: { before, capped, equipped: session.weaponDef()?.id === action.id },
        };
      } else preview = { next: resolveWeaponStats(action.id, q.next?.levels ?? levels) };
    } else if (action.kind === 'story') {
      preview = {
        goal: sideGoal(),
        reward: action.branch === 'light'
          ? `旅人靴 · 移速 +${Math.round(BOOTS_SPEED_BONUS * 100)}% / 药水 ×${FERRY_REWARDS.light.potion}`
          : `星辉护符 · 回魔 +${AMULET_MP_REGEN}/秒 / 墨 ×${FERRY_REWARDS.stone.ink}`,
      };
    } else preview = { potions: session.items.potion };
    return UI.forgePreview({
      labels,
      sel,
      cost: q.cost,
      budget,
      items: session.items,
      weapon: session.weaponDef(),
      preview,
      tip: target,
      error: q.error,
      msg: session.forgeMsg,
      touch: session.input.touchMode,
    });
  }

  function weave(id:ClothingPattern){
    const {gear,inventory,rng}=session;
    const {cost,error}=planWeave(id,session.items.gel,session.equipment.kit);
    if(error)return error;
    const payment=inventory.prepare({...session.items,gel:session.items.gel-cost.gel});
    if(!payment.valid())return '材料已变化';
    const before=gear.read(),rolls=rng.gearRolls();
    const failed=gear.workOnKit(id,rng.forge);
    if(failed)return failed;
    payment.apply();
    if(!session.saveNow()){
      payment.rollback();
      gear.restore(before);
      rng.restoreGearRolls(rolls,0);
      return '保存失败，已退还材料';
    }
    present(()=>session.audio.play('trade'));
    return '已入行囊 · '+clothingPatterns[id].name;
  }

  function updateForge(): void {
    if (session.mode !== 'forge') return;
    const intent = UI.forgeIntent(session.forgeSel, labels.length, panelInput(session));
    if (intent === 'close') {
      session.focus.select('forge', 0);
      session.forgeMsg = '';
      session.mode = 'play';
      session.audio.play('menu');
    } else if (typeof intent === 'number') {
      session.focus.select('forge', intent);
      session.forgeMsg = '';
    } else if (intent === 'confirm') {
      const piece=pieces[session.forgeSel-services.length];
      if(piece)return session.submitTrade(()=>{
        if(session.mode==='forge'&&pieces[session.forgeSel-services.length]===piece)
          session.forgeMsg=weave(piece.id);
      });
      const service = services[session.forgeSel];
      if (!service) return;
      const submit = () => {
        if (session.mode === 'forge' && services[session.forgeSel] === service)
          session.forgeMsg = session.transact(service.action);
      };
      session.submitTrade(submit);
    }
  }

  return { openForge, sideGoal, forgeView, updateForge };
}
