import { strict as assert } from 'node:assert';
import { bosses } from './units.mjs';

export const brushTrial = {
  baseline: { brush: false },
  candidate: { brush: true },
  opponents: bosses,
  maps: ['open', 'pillars'],
};

export function* pairedCases(config, seed, runs) {
  const { baseline, candidate, opponents = bosses, maps = ['open'], seconds = 25 } = config;
  assert(
    Object.keys(config).every((k) => ['baseline', 'candidate', 'opponents', 'maps', 'seconds'].includes(k)),
    'Unknown trial field',
  );
  for (const build of [baseline, candidate]) {
    assert(build && typeof build === 'object' && !Array.isArray(build), 'Expected two hero builds');
    assert(
      !['team', 'at', 'count', 'type'].some((k) => Object.hasOwn(build, k)),
      'Fixed duel positions and teams',
    );
  }
  for (const list of [maps, opponents]) {
    assert(Array.isArray(list) && list.length && new Set(list).size === list.length, 'Expected unique cases');
  }
  for (const map of maps) {
    assert(['open', 'bridge', 'pillars', 'corridor'].includes(map), 'Trial needs a symmetric arena');
    for (const opponent of opponents) {
      assert(typeof opponent === 'string' && opponent.length, 'Missing opponent');
      for (let i = 0; i < runs; i++) {
        for (const right of [false, true])
          for (const second of [false, true]) {
            const context = { map, opponent, seed: (seed + i) >>> 0, right, second };
            const specs = [baseline, candidate].map((build) => {
              const units = [
                { type: 'hero', ai: 'human', ...build, team: 'hero', at: [right ? 288 : 224, 160] },
                { type: opponent, team: 'rival', at: [right ? 224 : 288, 160] },
              ];
              return { map, seconds, seed: context.seed, units: second ? units.reverse() : units };
            });
            yield { context, specs };
          }
      }
    }
  }
}

function score(result) {
  const hero = result.units.find((u) => u.team === 'hero');
  return {
    outcome: result.winner === 'hero' ? 'win' : result.winner ? 'loss' : result.reason,
    hp: hero.hp,
    damage: hero.damage,
    taken: hero.taken,
    ticks: result.ticks,
  };
}

export function compare(sim, config, seed, runs) {
  const rows = [],
    groups = new Map();
  let example,
    priority = -1;
  for (const { context, specs } of pairedCases(config, seed, runs)) {
    const results = specs.map((s) => sim.run(s).result);
    const [a, b] = results.map(score);
    const { map, opponent } = context;
    const key = JSON.stringify([map, opponent]);
    const counts = () => ({ win: 0, loss: 0, draw: 0, timeout: 0 });
    if (!groups.has(key))
      groups.set(key, {
        map,
        opponent,
        pairs: 0,
        baseline: counts(),
        candidate: counts(),
        gainedWins: 0,
        lostWins: 0,
        pairedWins: 0,
        winTicksDelta: 0,
        hpDelta: 0,
      });
    const g = groups.get(key);
    g.pairs++;
    g.baseline[a.outcome]++;
    g.candidate[b.outcome]++;
    g.hpDelta += b.hp - a.hp;
    if (a.outcome === 'win' && b.outcome === 'win') {
      g.pairedWins++;
      g.winTicksDelta += b.ticks - a.ticks;
    } else if (a.outcome === 'win') g.lostWins++;
    else if (b.outcome === 'win') g.gainedWins++;
    const rank =
      a.outcome !== b.outcome
        ? a.outcome === 'win'
          ? 4
          : b.outcome === 'win'
            ? 3
            : 2
        : a.hp !== b.hp || a.ticks !== b.ticks
          ? 1
          : 0;
    if (rank > priority) {
      example = { row: rows.length, specs, results };
      priority = rank;
    }
    rows.push({ ...context, baseline: a, candidate: b });
  }
  const replays = example.specs.map((spec, i) => {
    const { replay } = sim.run(spec, { replay: true });
    assert.deepEqual(replay.result, example.results[i]);
    return replay;
  });
  return { rows, summary: [...groups.values()], exampleRow: example.row, replays };
}
