import { present } from './battleFeedback';
import { type Change } from '../settlements/settle';
import { RECIPES, planCraft } from '../../crafting';
import { FERRY_REWARDS, MAX_REFINE, resolveWeaponStats, type StrongholdId } from '../../data';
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
    | 'occupation'
    | 'quests'
    | 'quest'
    | 'equipment'
    | 'hasAdventurerOutfit'
    | 'items'
    | 'ownedWeapons'
    | 'levels'
    | 'side'
    | 'tide'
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
      spearFull: session.gear.spearFull(),
      stage: session.quest.stage,
      side: session.side,
      pondUnderAttack: session.tide.active && session.tide.strongholdId === 'pond',
      anchor: anchorId ? { ...session.strongholds[anchorId] } : undefined,
    };
  }

  function transact(action: Action, anchorId?: StrongholdId): string {
    if ((action.kind === 'temper' || action.kind === 'buy' || action.kind === 'forge' || action.kind === 'upgrade') && weaponChangeBlocked(session))
      return '连段或技能结束后再换装';
    const { next, error, result } = quoteAction(economy(anchorId), action);
    if (!next) {
      session.audio.play('menu');
      return error;
    }
    if (action.kind === 'temper') {
      const payment = session.inventory.prepare(next.items);
      const before = session.gear.read();
      if (!commit([payment])) return '交易状态已变化，请重试';
      const made = session.gear.collectSpear(session.rng.forge, action.branch);
      if (!made || !session.saveNow()) {
        payment.rollback();
        if (made) session.gear.restore(before);
        return made ? '保存失败，已退还材料' : '打造失败，已退还材料';
      }
      present(() => session.audio.play('trade'));
      return '已入行囊 · ' + made.name;
    }
    const changes: Change[] = [
      session.inventory.prepare(next.items),
      session.gear.prepare({ ownedWeapons: next.ownedWeapons, levels: next.levels, equip: next.equip }),
    ];
    if (action.kind === 'story') changes.push(session.quests.prepareSide(action.branch));
    if (anchorId && next.stability !== undefined)
      changes.push(session.occupation.prepareRepair(anchorId, next.stability));
    if (!commit(changes)) return '交易状态已变化，请重试';
    const saved = session.saveNow();
    if (saved === false && action.kind === 'upgrade' && action.id === 'traveler_spear') {
      for (const change of changes.reverse()) change.rollback();
      return '保存失败，已撤销强化并退还材料';
    }
    present(() => session.audio.play('trade'));
    return result;
  }

  return { economy, transact };
}

export function createShopMenu(
  session: Pick<
    PlayState,
    | 'input'
    | 'pressed'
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
      session.shopMsg = session.transact(item === 'potion' ? { kind: 'potion' } : { kind: 'sell', item });
    }
  }

  return { openShop, updateShop };
}

export function createForgeMenu(
  session: Pick<
    PlayState,
    | 'deferUntilStable'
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
    const { tip, action, quote: q, budget } = planCraft(snapshot, session.forgeSel);
    let preview: UI.ForgeFacts['preview'];
    if ('id' in action) {
      const levels = { ...snapshot.levels };
      if (action.kind === 'upgrade') {
        const roll = session.equipment?.finds?.selected;
        const before = snapshot.ownedWeapons.includes(action.id) ? resolveWeaponStats(action.id, levels, roll) : null;
        const capped = levels[action.id] >= MAX_REFINE;
        // Valid plans use the authoritative quote; a missing resource may still show the intended next rank.
        if (!capped) levels[action.id]++;
        preview = {
          next: resolveWeaponStats(action.id, q.next?.levels ?? levels, roll),
          upgrade: { before, capped, equipped: session.weaponDef()?.id === action.id },
        };
      } else preview = { next: resolveWeaponStats(action.id, q.next?.levels ?? levels) };
    } else if (action.kind === 'temper') {
      preview = { temper: true };
    } else if (action.kind === 'story') {
      preview = {
        goal: sideGoal(),
        reward: action.branch === 'light'
          ? `旅人靴 · 移速 +${Math.round(BOOTS_SPEED_BONUS * 100)}% / 药水 ×${FERRY_REWARDS.light.potion}`
          : `星辉护符 · 回魔 +${AMULET_MP_REGEN}/秒 / 墨 ×${FERRY_REWARDS.stone.ink}`,
      };
    } else preview = { potions: session.items.potion };
    return UI.forgePreview({
      labels: RECIPES.map((r) => r.label),
      sel: session.forgeSel,
      cost: q.cost,
      budget,
      items: session.items,
      weapon: session.weaponDef(),
      preview,
      tip: action.kind === 'upgrade' && action.id === 'traveler_spear'
        ? (session.equipment.finds?.selectedSerial ? '#' + session.equipment.finds.selectedSerial : '基础款') + ' · ' + tip
        : tip,
      error: q.error,
      reselect: action.kind === 'temper' && !!session.forgeMsg,
      msg: session.forgeMsg,
      touch: session.input.touchMode,
    });
  }

  function updateForge(): void {
    if (session.mode !== 'forge') return;
    const intent = UI.forgeIntent(session.forgeSel, RECIPES.length, panelInput(session));
    if (intent === 'close') {
      session.focus.select('forge', 0);
      session.forgeMsg = '';
      session.mode = 'play';
      session.audio.play('menu');
    } else if (typeof intent === 'number') {
      session.focus.select('forge', intent);
      session.forgeMsg = '';
    } else if (intent === 'confirm') {
      const action = RECIPES[session.forgeSel]!.action;
      if (action.kind === 'temper' && session.forgeMsg) return;
      const submit = () => {
        if (session.mode === 'forge' && RECIPES[session.forgeSel]?.action === action)
          session.forgeMsg = session.transact(action);
      };
      const durable = action.kind === 'temper' || (action.kind === 'upgrade' && action.id === 'traveler_spear');
      if (!durable || !session.deferUntilStable(submit)) submit();
    }
  }

  return { openForge, sideGoal, forgeView, updateForge };
}
