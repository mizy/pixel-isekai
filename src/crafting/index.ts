import { recipeDefinitions } from '../data';
import { quoteAction, type Action, type Economy } from '../economy';
export const RECIPES: readonly { label: string; action: Action; tip: string }[] = recipeDefinitions();

export function planCraft(economy: Economy, index: number) {
  const recipe = Number.isInteger(index) ? RECIPES[index] : undefined;
  if (!recipe) throw new RangeError('Unknown recipe');
  return { ...recipe, quote: quoteAction(economy, recipe.action) };
}
