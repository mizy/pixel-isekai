import { ITEM_LIMITS, type Inventory, validInventory } from './items';

const empty = Object.freeze({ herb: 0, potion: 0, gel: 0, ear: 0, coin: 0, ink: 0, scroll: 0, crown: 0 });
type Item = keyof Inventory;
export type ItemReceipt = Readonly<{ item: Item; received: number; overflow: number }>;
type Amounts = Readonly<Partial<Inventory>>;
function entries(amounts: Amounts) {
  return Object.entries(amounts) as [Item, number][];
}

function stock() {
  let current: Readonly<Inventory> = empty;
  function replace(value: Readonly<Inventory>) {
    current = Object.freeze({ ...value, coin: 0 });
  }
  function restore(value: Readonly<Inventory>) {
    if (value.coin !== 0 || !validInventory(value)) throw new RangeError('Invalid inventory');
    replace(value);
  }
  function spend(cost: Amounts) {
    const next = { ...current };
    for (const [item, amount] of entries(cost)) {
      if (
        item === 'coin' ||
        !Object.hasOwn(ITEM_LIMITS, item) ||
        !Number.isSafeInteger(amount) ||
        amount < 0 ||
        next[item] < amount
      )
        return false;
      next[item] -= amount;
    }
    if (!validInventory(next)) return false;
    replace(next);
    return true;
  }
  function grant(reward: Amounts) {
    const next = { ...current };
    const receipt: ItemReceipt[] = [];
    for (const [item, amount] of entries(reward)) {
      if (item === 'coin' || !Object.hasOwn(ITEM_LIMITS, item) || !Number.isSafeInteger(amount) || amount <= 0) continue;
      const received = Math.min(amount, Math.max(0, ITEM_LIMITS[item] - next[item]));
      next[item] += received;
      receipt.push(Object.freeze({ item, received, overflow: amount - received }));
    }
    if (receipt.some((entry) => entry.received)) replace(next);
    return Object.freeze(receipt);
  }
  // The application coordinates settlement. Only the inventory owner can publish or undo its snapshot.
  function prepare(value: Readonly<Inventory>) {
    const before = current;
    const after = Object.freeze({ ...value });
    const valid = () => current === before && after.coin === 0 && validInventory(after);
    return Object.freeze({
      valid,
      apply() {
        if (!valid()) throw new Error('Stale or invalid inventory');
        current = after;
      },
      rollback() {
        if (current === after) current = before;
      },
    });
  }
  const inventory = Object.freeze({
    read: () => current,
    reset: () => replace(empty),
    restore,
    prepare,
    spend,
    grant,
  });
  return { inventory, replace };
}

export function createInventory() {
  return stock().inventory;
}

// Local playtests deliberately inject corrupt quantities to exercise save rejection.
// The game only receives the normal command interface, never this fixture.
export function createInventoryFixture() {
  const { inventory, replace } = stock();
  const items = {} as Inventory;
  for (const item of Object.keys(ITEM_LIMITS) as Item[]) {
    Object.defineProperty(items, item, {
      enumerable: true,
      get: () => inventory.read()[item],
      set: (quantity: number) => replace({ ...inventory.read(), [item]: quantity }),
    });
  }
  return { inventory, items, replace };
}
