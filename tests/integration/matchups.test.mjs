import test from 'node:test';
import assert from 'node:assert/strict';
import { pairedCases, compare } from '../../scripts/simulation/matchups.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';

const config = { baseline: { brush: false }, candidate: { brush: true }, opponents: ['wolf_king'] };

test('paired trials isolate the build, vary spawn and roster independently and wrap seeds', () => {
  const cases = [...pairedCases(config, 4294967295, 2)];
  assert.equal(cases.length, 8);
  assert.deepEqual(
    cases.map((c) => c.context.seed),
    [4294967295, 4294967295, 4294967295, 4294967295, 0, 0, 0, 0],
  );
  assert.equal(new Set(cases.map(({ specs: [s] }) => JSON.stringify(s.units))).size, 4);
  for (const {
    specs: [a, b],
  } of cases) {
    const hero = a.units.find((u) => u.team === 'hero');
    assert.equal(hero.brush, false);
    hero.brush = true;
    assert.deepEqual(a, b);
  }
  assert.equal(config.baseline.brush, false);
  for (const extra of [
    { baseline: { at: [1, 2] } },
    { maps: ['world'] },
    { opponents: [] },
    { maps: ['open', 'open'] },
    { typo: 1 },
  ]) {
    assert.throws(() => [...pairedCases({ ...config, ...extra }, 1, 1)]);
  }
});
test('identical builds have no delta, timeouts do not count as kills and selected replays reproduce', () => {
  const sim = createSimulator();
  const {
    summary: [g],
    rows,
    replays,
  } = compare(sim, { ...config, candidate: config.baseline, seconds: 1 }, 1, 1);
  assert.equal(g.baseline.timeout, 4);
  assert.equal(g.pairedWins, 0);
  assert.equal(g.winTicksDelta, 0);
  assert.equal(g.hpDelta, 0);
  for (const r of rows) assert.deepEqual(r.baseline, r.candidate);
  assert.deepEqual(replays[0], replays[1]);
});
test('a lost win takes priority over a gained win, equal net wins can hide both', () => {
  let index = 0;
  const sim = {
    run(spec, { replay } = {}) {
      const i = replay ? 4 + Number(spec.units.find((u) => u.team === 'hero').brush) : index++;
      const winner = ['hero', 'hero', 'rival', 'hero', 'hero', 'rival', null, null][i];
      const result = {
        winner,
        reason: winner ? 'victory' : i === 6 ? 'timeout' : 'draw',
        ticks: 100 + i,
        units: [{ team: 'hero', hp: i, damage: 10, taken: 1 }],
      };
      return { result, replay: { spec, result } };
    },
  };
  const {
    summary: [g],
    exampleRow,
  } = compare(sim, config, 1, 1);
  assert.equal(exampleRow, 2);
  assert.equal(g.lostWins, 1);
  assert.equal(g.gainedWins, 1);
  assert.equal(g.pairedWins, 1);
  assert.equal(g.baseline.timeout, 1);
  assert.equal(g.candidate.draw, 1);
  assert.equal(g.winTicksDelta, 1);
});
