/** Shared inventory domain contract (DOM-free) used by economy rules and save persistence. */
export const ITEM_LIMITS = {
  herb: 9999,
  potion: 9999,
  gel: 9999,
  ear: 9999,
  coin: 999999,
  ink: 999999,
  scroll: 99,
  crown: 99,
} as const;

export type Inventory = Record<keyof typeof ITEM_LIMITS, number>;

export function validInventory(items: Readonly<Inventory>): boolean {
  for (const key of Object.keys(ITEM_LIMITS) as (keyof Inventory)[]) {
    if (!Number.isSafeInteger(items[key]) || items[key] < 0 || items[key] > ITEM_LIMITS[key]) return false;
  }
  return true;
}
