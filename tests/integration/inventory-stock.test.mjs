const { createAccount } = (await runnerImport(resolve('src/economy/index.ts'), { configFile: false })).module;
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const { createInventory, createInventoryFixture } = (
  await runnerImport(resolve('src/inventory/index.ts'), { configFile: false })
).module;

test('inventory snapshots are isolated, bounded and never writable', () => {
  const a = createAccount(),
    b = createAccount();
  const empty = a.read();
  assert.deepEqual(a.grant({ coin: 50, herb: 10004, gel: -3 }), [
    { item: 'coin', received: 50, overflow: 0 },
    { item: 'herb', received: 9999, overflow: 5 },
  ]);
  assert.equal(empty.coin, 0);
  assert.equal(b.read().herb, 0);
  assert.throws(() => {
    a.read().coin = 5;
  }, TypeError);
  const after = a.read();
  for (const cost of [{ coin: 2, ink: 1 }, { herb: -1 }, { coin: NaN }, { coin: 0.5 }, { bad: 1 }]) {
    assert.equal(a.spend(cost), false);
    assert.equal(a.read(), after);
  }
  assert.equal(a.spend({ coin: 50, herb: 9998 }), true);
  assert.equal(a.read().herb, 1);
  assert.equal(a.read().coin, 0);
  assert.throws(() => a.restore({ ...empty, coin: -1 }), RangeError);
});

test('settlement rejects stale quotes, rolls back and isolates saved data', () => {
  const a = createAccount();
  const save = { ...a.read(), coin: 19 };
  a.restore(save);
  save.coin = 100;
  assert.equal(a.read().coin, 19);
  const change = a.prepare({ ...a.read(), coin: 1 });
  assert.equal(change.valid(), true);
  change.apply();
  assert.equal(a.read().coin, 1);
  change.rollback();
  assert.equal(a.read().coin, 19);
  a.reset();
  assert.equal(change.valid(), false);
  assert.throws(change.apply, /Stale/);
  assert.equal(a.read().coin, 0);
  const bad = a.prepare({ ...a.read(), potion: 10000 });
  assert.equal(bad.valid(), false);
  assert.throws(bad.apply);
});

test('debug corruption is confined to the injected test inventory', () => {
  const fixture = createInventoryFixture();
  fixture.items.gel = -1;
  assert.equal(fixture.inventory.read().gel, -1);
  assert.equal(createInventory().read().gel, 0);
  assert.equal('replace' in fixture.inventory, false);
});

test('inventory alone cannot mint, debit, restore or prepare currency', () => {
  const stock = createInventory();
  const before = stock.read();
  assert.deepEqual(stock.grant({ coin: 9 }), []);
  assert.equal(stock.spend({ coin: 2 }), false);
  assert.equal(stock.prepare({ ...before, coin: 1 }).valid(), false);
  assert.throws(() => stock.restore({ ...before, coin: 1 }));
  assert.equal(stock.read(), before);
});
