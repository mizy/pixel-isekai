import { MAX_REFINE, recipeDefinitions } from '../data';
import { quoteAction, type Action, type Cost, type Economy } from '../economy';
export const RECIPES: readonly { label: string; action: Action; tip: string }[] = recipeDefinitions();

export function planCraft(economy: Economy, index: number) {
  const recipe = Number.isInteger(index) ? RECIPES[index] : undefined;
  if (!recipe) throw new RangeError('Unknown recipe');
  const quote = quoteAction(economy, recipe.action);
  const action = recipe.action;
  const budget = action.kind === 'temper' ? spearBudget(economy, 0, quote.cost)
    : action.kind === 'upgrade' && action.id === 'traveler_spear' &&
      economy.ownedWeapons.includes(action.id) && economy.levels.traveler_spear < MAX_REFINE
      ? spearBudget(economy, economy.levels.traveler_spear, {}) : undefined;
  return { ...recipe, quote, budget };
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
