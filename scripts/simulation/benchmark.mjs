import { createSimulator } from './engine.mjs';
import { strict as assert } from 'node:assert';
const sim = createSimulator();
for (const count of [50, 250, 500]) {
  const spec = {
    map: 'large',
    seconds: 1,
    units: [
      { type: 'slime', team: 'A', count },
      { type: 'goblin', team: 'B', count },
    ],
  };
  const start = performance.now();
  const { result } = sim.run(spec);
  const elapsedMs = performance.now() - start;
  assert.equal(result.ticks, 60);
  assert.deepEqual(sim.run(spec).result, result);
  const hits = result.units.reduce((n, u) => n + u.hits, 0);
  assert.ok(hits > 0);
  console.log(JSON.stringify({ units: count * 2, elapsedMs, hits }));
}
