import { createInventory, createInventoryFixture, ITEM_LIMITS, validInventory, type Inventory } from '../inventory';

type Amounts = Readonly<Partial<Inventory>>;

function account(stock: ReturnType<typeof createInventory>) {
  let coin = 0;
  let base = stock.read();
  let snapshot = Object.freeze({ ...base, coin });

  function read() {
    if (base !== stock.read() || snapshot.coin !== coin) {
      base = stock.read();
      snapshot = Object.freeze({ ...base, coin });
    }
    return snapshot;
  }

  function prepare(value: Readonly<Inventory>) {
    const before = read();
    const after = Object.freeze({ ...value });
    const items = stock.prepare({ ...after, coin: 0 });
    const valid = () => read() === before && validInventory(after) && items.valid();
    let applied: Readonly<Inventory> | undefined;
    return Object.freeze({
      valid,
      apply() {
        if (!valid()) throw new Error('Stale or invalid account');
        items.apply();
        coin = after.coin;
        applied = read();
      },
      rollback() {
        if (read() !== applied) return;
        items.rollback();
        coin = before.coin;
        applied = undefined;
      },
    });
  }

  function spend(cost: Amounts) {
    const { coin: amount = 0, ...items } = cost;
    if (!Number.isSafeInteger(amount) || amount < 0 || amount > coin || !stock.spend(items)) return false;
    coin -= amount;
    return true;
  }

  function grant(reward: Amounts) {
    const { coin: amount, ...items } = reward;
    const receipt = stock.grant(items);
    if (amount === undefined || !Number.isSafeInteger(amount) || amount <= 0) return receipt;
    const received = Math.min(amount, ITEM_LIMITS.coin - coin);
    coin += received;
    const credit = Object.freeze({ item: 'coin' as const, received, overflow: amount - received });
    const result = [...receipt];
    const keys = Object.keys(reward);
    const index = keys.indexOf('coin');
    result.splice(receipt.filter(entry => keys.indexOf(entry.item) < index).length, 0, credit);
    return Object.freeze(result);
  }

  function restore(value: Readonly<Inventory>) {
    const change = prepare(value);
    if (!change.valid()) throw new RangeError('Invalid inventory or balance');
    change.apply();
  }

  const inventory = Object.freeze({
    read, prepare, spend, grant, restore, balance: () => coin,
    reset() { stock.reset(); coin = 0; },
  });
  return { inventory, inject: (amount: number) => { coin = amount; } };
}

export function createAccount(stock = createInventory()) {
  return account(stock).inventory;
}

// Local preview can inject invalid saves without giving the game a writable snapshot.
export function createAccountFixture() {
  const fixture = createInventoryFixture();
  const { inventory, inject } = account(fixture.inventory);
  const items = {} as Inventory;
  for (const key of Object.keys(ITEM_LIMITS) as (keyof Inventory)[]) {
    Object.defineProperty(items, key, {
      enumerable: true,
      get: () => inventory.read()[key],
      set: (value: number) => { if (key === 'coin') inject(value); else fixture.items[key] = value; },
    });
  }
  return { inventory, items, replace(value: Inventory) { fixture.replace(value); inject(value.coin); } };
}
