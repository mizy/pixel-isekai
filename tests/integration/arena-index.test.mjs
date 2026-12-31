import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { createArena } from '../../scripts/simulation/arena.mjs';
test('initial placement and target selection match full scans', () => {
  const map = createArena('large'),
    actors = [],
    cursor = new Map();
  for (let i = 0; i < 100; i++) {
    const p = map.spot(420, 250, actors, false, cursor);
    assert.deepEqual(p, map.spot(420, 250, actors));
    actors.push(p);
  }
  const spec = {
    map: 'large',
    seed: 1,
    seconds: 1,
    units: [
      { team: 'A', type: 'slime', count: 36 },
      { team: 'B', type: 'goblin', count: 36 },
    ],
  };
  const byScan = createSimulator({
    selectTarget(a, list) {
      const dist = (b) => Math.hypot(b.x - a.x, b.y - a.y);
      return list.reduce((m, b) => (dist(b) < dist(m) ? b : m)).id;
    },
  });
  const a = byScan.run(spec, { replay: true }),
    b = createSimulator().run(spec, { replay: true });
  assert.deepEqual(a.result, b.result);
  assert.deepEqual(a.replay.frames, b.replay.frames);
});
