import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import { load } from './load.mjs';

const { createWorkerPool } = await load('compute');
const { createDecisionBatch, monsterTurn } = await load('characters');
const { proximity } = (await runnerImport(resolve('src/characters/behavior/decisions/proximity.ts'),
  { configFile: false })).module;

function worker() {
  const requests = [];
  return {
    requests, postMessage: job => requests.push(job), terminate() {},
    reply(output) {
      const { id } = requests.shift();
      this.onmessage({ data: { id, output } });
    },
  };
}

test('expire full Worker queue at deadline, prefer earliest live request, ignore running late result', async t => {
  const slot = worker(), pool = createWorkerPool(() => slot, 1, 2);
  t.after(pool.dispose);
  const run = (key, deadline) => pool.run(key, new Uint8Array(8), undefined, deadline);
  const old = assert.rejects(run('busy', 3), /expired/);
  const expired = assert.rejects(run('obsolete', 2), /expired/);
  const normal = run('normal', 7);
  await assert.rejects(run('full', 4), /full/);
  pool.advance(3);
  await Promise.all([old, expired]);
  await assert.rejects(run('already late', 3), /expired/);
  const urgent = run('early', 4);
  slot.reply(new ArrayBuffer(50));
  assert.equal(slot.requests[0].kernel, 'early');
  slot.reply(new ArrayBuffer(1));
  slot.reply(new ArrayBuffer(2));
  assert.equal((await urgent).byteLength, 1);
  assert.equal((await normal).byteLength, 2);
});

for (const mode of ['ready', 'expired', 'cancel', 'rebind', 'moved', 'truncated', 'corrupt']) {
  test('batch decisions preserve CPU ordering, random draws and intents: ' + mode, async t => {
    const slot = worker(), batch = createDecisionBatch(() => slot);
    t.after(batch.dispose);
    const player = { x: 4, y: 0, invulnT: 0 };
    const rows = Array.from({ length: 256 }, (_, i) => ({
      x: i, y: 0, attackCd: i % 2, idleT: 0, aggroR: 64, homeX: i, homeY: 3,
      speed: 8, targetX: 0, targetY: 0,
    }));
    batch.begin(3);
    batch.submit(3, rows, player, m => m);
    const { input, kernel } = slot.requests[0];
    assert.equal(kernel, 'proximity');
    const output = proximity(input);
    const brute = rows.map(({ x }) => Math.abs(x - 4) >= 64 ? -1 : Math.abs(x - 4) <= 17 ? 0 : Math.abs(x - 4));
    assert.deepEqual([...new Float64Array(output)], brute);
    if (mode === 'corrupt') new Float64Array(output).fill(NaN);
    if (mode === 'cancel') batch.cancel();
    if (mode === 'expired') batch.begin(4);
    slot.reply(mode === 'truncated' ? output.slice(8) : output);
    await flush();
    if (mode !== 'expired') batch.begin(4);
    if (mode === 'moved') player.x++;
    let actual = 0, expected = 0;
    const clear = () => false;
    for (const [i, m] of rows.entries()) {
      const cmd = batch.turn(i, mode === 'rebind' ? {} : m, m, player, 1 / 60,
        { behavior: () => (++actual % 10) / 10 }, clear);
      assert.deepEqual(cmd, monsterTurn(m, player, 1 / 60,
        { behavior: () => (++expected % 10) / 10 }, clear));
    }
    assert.equal(actual, expected);
    assert.equal(batch.accepted() > 0, mode === 'ready');
    batch.dispose();
    batch.begin(5);
    batch.submit(5, rows, player, m => m);
    assert.equal(slot.requests.length, 0);
  });
}
