import { batch, activate, active, plan } from './batch.mjs';
import { run } from './run.mjs';
import { trials } from './trials.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
const output = resolve(process.argv[2]);
mkdirSync(output, { recursive: true });
const production = plan(process.argv[3]);
assert(production.complete);
const jobs = [
  { id: 'map', value: 'balo' },
  { id: 'quest', value: 'sword', requires: ['map'] },
  { id: 'balance', value: 'iron_sword', requires: ['quest'] },
];
const failed = await batch(jobs, (id, ...args) => {
  if (id === 'quest') throw Error('simulated failure');
  return run(id, ...args);
});
assert(!failed.complete && failed.jobs[2].blocked);
assert.throws(() => activate(failed.id));
const fixed = await batch(failed.id);
assert(fixed.complete);
assert.equal(fixed.jobs[0].receipt.run, failed.jobs[0].receipt.run);
const previous = activate(production.id).map((item) => item.run);
assert.equal(activate(fixed.id).length, 3);
activate(production.id);
assert.deepEqual(
  active().map((item) => item.run),
  previous,
);
const test = await trials(output);
writeFileSync(
  join(output, 'accept.json'),
  JSON.stringify({ failed, fixed, restored: production.id, previous, test }),
);
console.log('retry, rollback, mission and strategy passed');
