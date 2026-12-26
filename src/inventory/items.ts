import { itemLimits } from '../data';

export const ITEM_LIMITS = itemLimits();

export type Inventory = Record<keyof typeof ITEM_LIMITS, number>;

export function validInventory(items: Readonly<Inventory>): boolean {
  for (const key of Object.keys(ITEM_LIMITS) as (keyof Inventory)[]) {
    if (!Number.isSafeInteger(items[key]) || items[key] < 0 || items[key] > ITEM_LIMITS[key]) return false;
  }
  return true;
}
