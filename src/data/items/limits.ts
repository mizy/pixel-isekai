export const ITEM_CAPS = Object.freeze({
  herb: 9999,
  potion: 9999,
  gel: 9999,
  ear: 9999,
  coin: 999999,
  ink: 999999,
  scroll: 99,
  crown: 99,
} as const);

export type ItemId = keyof typeof ITEM_CAPS;

export function itemLimits() {
  return ITEM_CAPS;
}
