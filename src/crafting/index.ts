import { kitCost, KIT_SIZE, type Kit, type ClothingPattern, MAX_REFINE, recipeDefinitions } from '../data';
import { quoteAction, type Action, type Cost, type Economy } from '../economy';
export const RECIPES: readonly { label: string; action: Action; tip: string }[] = recipeDefinitions();

export function planCraft(economy: Economy, index: number) {
  const recipe = Number.isInteger(index) ? RECIPES[index] : undefined;
  if (!recipe) throw new RangeError('Unknown recipe');
  const base = recipe.action;
  // Replaying the original purchase must never consume materials for an additional weapon.
  const action = base.kind === 'forge' && base.id !== 'traveler_spear' && economy.ownedWeapons.includes(base.id)
    ? { ...base, copySlot: economy.copySlot } : base;
  const quote = quoteAction(economy, action);
  const budget = action.kind === 'temper' ? spearBudget(economy, 0, quote.cost)
    : action.kind === 'upgrade' && action.id === 'traveler_spear' &&
      economy.ownedWeapons.includes(action.id) && economy.levels.traveler_spear < MAX_REFINE
      ? spearBudget(economy, economy.levels.traveler_spear, {}) : undefined;
  return { ...recipe, action, quote, budget };
}

// Use each step's quoted cost even when stock is insufficient. Only quote.next authorizes a purchase.
function spearBudget(economy: Economy, start: number, initial: Cost) {
  const total = { ...initial };
  for (let rank = start; rank < MAX_REFINE; rank++) {
    const levels = { ...economy.levels, traveler_spear: rank };
    const { cost } = quoteAction({ ...economy, levels }, { kind: 'upgrade', id: 'traveler_spear' });
    for (const k of Object.keys(cost) as (keyof Cost)[]) total[k] = (total[k] ?? 0) + cost[k]!;
  }
  const missing: Cost = {};
  for (const k of Object.keys(total) as (keyof Cost)[]) {
    const spendable = economy.items[k] - (k === 'coin' ? economy.reserve : 0);
    if (spendable < total[k]!) missing[k] = total[k]! - spendable;
  }
  return Object.freeze({ total: Object.freeze(total), missing: Object.freeze(missing) });
}

export function planWeave(id:ClothingPattern,gel:number,kit?:Kit){
  const cost={gel:kitCost(id).gel};
  const error=(kit?.items.length??0)>=KIT_SIZE?'衣裤栏已满':gel<cost.gel?'缺凝胶':'';
  return {cost,error};
}
