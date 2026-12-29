import assert from 'node:assert/strict';
import { data } from './rules.mjs';

// Swap the entire formation, including initiative order. The control uses the
// same stats, gear, skill bars, AI latency and P1 roles as the candidate.
export function exercise(map, seed, right, second, styled, opponent) {
  const team = (blue, members) =>
    members.map(([type, x, y, config], i) => ({
      type,
      team: blue ? 'blue' : 'red',
      at: [right ? 512 - x : x, y],
      ...config,
      ...(styled && blue && i < 3 ? { style: ['adaptive', 'flanker', 'cautious'][i] } : {}),
    }));
  const blue = team(true, [
    ['hero', 220, 160, { ai: 'human', tactic: 'cover', weapon: 'iron_sword' }],
    ['npc:nico', 156, 144, { ai: 'human', tactic: 'focus', weapon: 'boxing_gloves' }],
    ['npc:mira', 134, 174, { ai: 'human', tactic: 'focus', weapon: 'hunting_bow' }],
    ['npc:vera', 107, 150, { ai: 'healer', weapon: 'oak_staff' }],
  ]);
  const red = team(
    false,
    opponent === 'pack'
      ? [
          ['wolf_king', 290, 160],
          ['goblin_king', 356, 150],
          ['claw_wolf', 367, 175],
        ]
      : [
          ['hero', 290, 160, { ai: 'human', tactic: 'duelist', weapon: 'iron_sword', style: 'pressure' }],
          ['npc:nico', 356, 144, { ai: 'human', tactic: 'focus', weapon: 'boxing_gloves' }],
          ['npc:mira', 378, 174, { ai: 'human', tactic: 'focus', weapon: 'hunting_bow' }],
          ['npc:vera', 405, 150, { ai: 'healer', weapon: 'oak_staff' }],
        ],
  );
  return { map, seed, seconds: 45, units: second ? [...red, ...blue] : [...blue, ...red] };
}

export function describe(replay) {
  const { result, events, roster } = replay;
  const own = result.units.filter((v) => v.team === 'blue');
  const actions = {},
    delays = [];
  let last = 0,
    quiet = 0;
  for (const e of events) {
    if (['hit', 'crit'].includes(e.kind)) {
      quiet = Math.max(quiet, e.tick - last);
      last = e.tick;
    }
    if (roster[e.actor].team !== 'blue') continue;
    if (e.kind === 'decision') delays.push(e.value.delay);
    if (e.kind === 'tactic') actions[e.value] = (actions[e.value] ?? 0) + 1;
  }
  return {
    outcome: result.winner === 'blue' ? 'win' : result.winner ? 'loss' : result.reason,
    ticks: result.ticks,
    taken: own.reduce((n, u) => n + u.taken, 0),
    healing: own.reduce((n, u) => n + u.healing, 0),
    survivors: own.filter((v) => v.hp > 0).length,
    longestNoHitTicks: Math.max(quiet, result.ticks - last),
    actions,
    decisions: delays.length,
    delayTicks: delays.reduce((x, y) => x + y, 0),
  };
}

export function drills(sim, seed, runs, maps = ['open', 'bridge', 'pillars', 'corridor']) {
  assert(Number.isInteger(runs) && runs > 0 && runs <= 100, 'Expected 1..100 seeds');
  const records = [],
    replays = [],
    summary = [];
  const cost = { calls: 0, ms: 0 };
  for (const map of maps)
    for (const opponent of ['pack', 'mirror']) {
      const rows = [];
      let example,
        priority = -1;
      for (let i = 0; i < runs; i++)
        for (const right of [false, true])
          for (const second of [false, true]) {
            const context = { map, opponent, seed: (seed + i) >>> 0, right, second };
            const pair = [false, true].map((active) => {
              const { replay, decisionCost } = sim.run(
                exercise(map, context.seed, right, second, active, opponent),
                { replay: true, profile: true },
              );
              cost.calls += decisionCost.calls;
              cost.ms += decisionCost.ms;
              return replay;
            });
            const [base, trial] = pair.map(describe);
            const row = { ...context, base, trial };
            rows.push(row);
            records.push(row);
            const score =
              base.outcome === 'win' && trial.outcome !== 'win'
                ? 3
                : trial.outcome === 'timeout'
                  ? 2
                  : trial.outcome === 'loss'
                    ? 1
                    : 0;
            if (score > priority) {
              priority = score;
              example = { pair, row };
            }
          }
      const totals = (side) => {
        const out = {
          win: 0,
          loss: 0,
          draw: 0,
          timeout: 0,
          taken: 0,
          healing: 0,
          quiet5s: 0,
          decisions: 0,
          delayTicks: 0,
          actions: {},
        };
        for (const row of rows) {
          const r = row[side];
          out[r.outcome]++;
          for (const key of ['taken', 'healing', 'decisions', 'delayTicks']) out[key] += r[key];
          if (r.longestNoHitTicks >= 5 * data.SIMULATION_HZ) out.quiet5s++;
          for (const [k, v] of Object.entries(r.actions)) out.actions[k] = (out.actions[k] ?? 0) + v;
        }
        return out;
      };
      for (const r of example.pair) assert.deepEqual(sim.run(r.spec).result, r.result);
      summary.push({
        map,
        opponent,
        pairs: rows.length,
        base: totals('base'),
        trial: totals('trial'),
        replay: [replays.length, replays.length + 1],
        seed: example.row.seed,
      });
      replays.push(...example.pair);
    }
  return { summary, records, replays, cost };
}
