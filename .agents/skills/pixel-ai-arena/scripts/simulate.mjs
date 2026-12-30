import {copyFile,rename} from "node:fs/promises";
import { drills, exercise } from '../../../../scripts/simulation/drills.mjs';
import { styles } from '../../../../scripts/simulation/formation.mjs';
import { search, trialPool } from '../../../../scripts/simulation/search.mjs';
import { brushTrial, compare } from '../../../../scripts/simulation/matchups.mjs';
import { aggregate, rulesDigest, firstDifference } from '../../../../scripts/simulation/evidence.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createSimulator } from '../../../../scripts/simulation/engine.mjs';
import { bosses, elites, species, strategies, integer } from '../../../../scripts/simulation/units.mjs';
import { maps } from '../../../../scripts/simulation/arena.mjs';
import { data, builds } from '../../../../scripts/simulation/rules.mjs';
import { strict as assert } from 'node:assert';

const sim = createSimulator();
const presets = {
  physics: {
    map:'open',seconds:5,
    // Stagger the three lanes. No teleport, forced hit or outcome override.
    props:[{kind:'stone',x:200,y:160},{kind:'stone',x:200,y:240}],
    units:['stone','kick','throw'].flatMap((action,i)=>{
      const y=80+80*i;
      return [
        {type:'hero',team:'A',at:[200,y],skillSlots:['stone','parry','dodge'],input:[[30+80*i,0,0,action]]},
        {type:'goblin',team:'B',ai:'dummy',at:[260,y]},
      ];
    }),
  },
  knight: {
    map: 'open',
    seconds: 24,
    units: [
      { type:'hero', team:'A', ai:'human', level:8, weapon:'boxing_gloves', at:[180,160] },
      { type:'broken_thread_knight', team:'B', at:[260,160] },
    ],
  },
  hammer: {
    map: 'open',
    seconds: 7,
    units: [
      { type: 'hero', team: 'A', ai: 'dummy', at: [235, 160] },
      { type: 'goblin_king', team: 'B', at: [260, 160] },
    ],
  },
  stone: {
    map: 'open',
    seconds: 8,
    units: [
      { type: 'hero', team: 'A', ai: 'human', weapon: 'iron_sword', at: [230, 160] },
      { type: 'stone_guardian', team: 'B', at: [270, 160] },
    ],
  },
  formation: { ...exercise('open', 1, false, false, true, 'mirror'), seconds: 60 },
  reaction: ['novice', 'human', 'expert'].map((ai) => ({
    seconds: 25,
    units: [
      { team: '旅人', type: 'hero', ai, at: [240, 160] },
      { team: '狼王', type: 'wolf_king', at: [277, 160] },
    ],
  })),
  duel: {
    units: [
      { team: '蓝', type: 'hero', ai: 'human', weapon: 'boxing_gloves' },
      { team: '红', type: 'wolf_king' },
    ],
  },
  squad: {
    seconds: 35,
    units: [
      { team: '蓝', type: 'hero', ai: 'human', tactic: 'cover', at: [192, 160] },
      { team: '蓝', type: 'npc:nico', ai: 'expert', tactic: 'focus', weapon: 'hunting_bow', at: [150, 205] },
      { team: '蓝', type: 'npc:vera', ai: 'healer', weapon: 'oak_staff', at: [155, 124] },
      { team: '红', type: 'goblin_king', at: [295, 170] },
      { team: '红', type: 'claw_wolf', at: [210, 118] },
      { team: '红', type: 'wolf_king', at: [295, 225] },
    ],
  },
  party: {
    map: 'pillars',
    units: [
      { team: '蓝', type: 'hero', ai: 'human', brush: true, weapon: 'oak_staff', at: [126, 145] },
      { team: '蓝', type: 'npc:vera', ai: 'healer', weapon: 'hunting_bow', level: 2, at: [93, 195] },
      {
        team: '蓝',
        type: 'npc:nico',
        ai: 'expert',
        skillSlots: ['fire', 'gust', 'dodge'],
        weapon: 'hunting_bow',
        level: 2,
        at: [95, 100],
      },
      { team: '红', type: 'goblin_king', at: [384, 102] },
      { team: '红', type: 'goblin', at: [325, 86] },
      { team: '红', type: 'goblin', at: [356, 137] },
      { team: '红', type: 'goblin', at: [412, 152] },
      { team: '金', type: 'wolf_king', at: [399, 223] },
      { team: '金', type: 'claw_wolf', at: [368, 195] },
    ],
  },
  melee: {
    units: bosses.map((type, i) => ({
      type,
      at: [
        [130, 154],
        [244, 225],
        [363, 188],
        [344, 100],
        [202, 102],
        [270, 82],
      ][i],
    })),
    ffa: true,
  },
  weapons: data.WEAPONS.flatMap(({ id }) =>
    [false, true].map((swap) => {
      const hero = {
        type: 'hero',
        team: 'hero',
        weapon: id,
        level: 5,
        ...(id === 'traveler_spear' ? { roll: 'fang' } : {}),
      };
      const boss = { type: 'wolf_king', team: 'boss' };
      return { units: swap ? [boss, hero] : [hero, boss] };
    }),
  ),
  league: bosses.flatMap((a) =>
    bosses
      .filter((b) => a !== b)
      .map((b) => ({
        units: [
          { team: 'A', type: a },
          { team: 'B', type: b },
        ],
      })),
  ),
};
const [input = 'party', ...args] = process.argv.slice(2);
if (
  args.length % 2 ||
  args.some(
    (v, i) =>
      i % 2 === 0 &&
      ![
        '--runs',
        '--seed',
        '--replay',
        '--out',
        ...(['search', 'compare'].includes(input) ? ['--config'] : []),
      ].includes(v),
  )
)
  throw Error('Expected --runs N --seed N --replay INDEX --out DIR');
const rules = rulesDigest();
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const out = opt(
  '--out',
  ['formation', 'drills', 'physics', 'stone', 'hammer', 'knight'].includes(input)
    ? '.verify/simulation/' + input
    : input === 'squad'
      ? '.verify/simulation/squad'
      : input === 'search'
        ? '.verify/simulation/search'
        : input === 'compare'
          ? '.verify/simulation/compare'
          : input === 'reaction'
            ? '.verify/simulation/reaction'
            : input === 'melee'
              ? '.verify/simulation/bosses'
              : '.verify/simulation',
);
const runs = integer(Number(opt('--runs', 1)), 1, 100000, 'runs');
const select =
  input === 'verify'
    ? -1
    : integer(
        Number(opt('--replay', runs === 1 && input !== 'league' ? 0 : -1)),
        -1,
        runs - 1,
        'replay index',
      );
if (input === 'drills') {
  assert(!args.includes('--replay'), 'drills records pairs automatically');
  const seed = integer(Number(opt('--seed', 1)), 0, 4294967295, 'seed');
  const { replays, ...report } = drills(sim, seed, runs);
  await mkdir(out, { recursive: true });
  for (const [i, r] of replays.entries())
    await writeFile(join(out, String(i).padStart(3, '0') + '.replay.json'), JSON.stringify({ ...r, rules }));
  await writeFile(
    join(out, 'drills.json'),
    JSON.stringify({ rules, seed, runs, hz: data.SIMULATION_HZ, ...report }, null, 2),
  );
  console.log(JSON.stringify({ out, pairs: report.records.length, summary: report.summary }));
} else if (input === 'search') {
  assert(!args.includes('--replay'), 'search records holdout pairs');
  const seed = integer(Number(opt('--seed', 1)), 0, 4294967295, 'seed');
  const pool = opt('--config') ? JSON.parse(await readFile(opt('--config'), 'utf8')) : trialPool(seed);
  const { replays, ...report } = search(sim, pool, seed, runs);
  await mkdir(out, { recursive: true });
  for (const [i, r] of replays.entries())
    await writeFile(join(out, String(i).padStart(3, '0') + '.replay.json'), JSON.stringify({ ...r, rules }));
  await writeFile(join(out, 'ranking.json'), JSON.stringify({ rules, seed, runs, pool, ...report }, null, 2));
  console.log(
    JSON.stringify({
      out,
      battles: report.battles,
      builds: report.builds.length,
      best: report.groups.map((g) => [g.map, g.opponent, g.ranking[0], g.replay]),
    }),
  );
} else if (input === 'compare') {
  assert(!args.includes('--replay'), 'compare selects its own replay pair');
  const path = opt('--config');
  const config = path ? JSON.parse(await readFile(path, 'utf8')) : brushTrial;
  const seed = integer(Number(opt('--seed', 1)), 0, 4294967295, 'seed');
  const { replays, ...report } = compare(sim, config, seed, runs);
  await mkdir(out, { recursive: true });
  for (const [index, replay] of replays.entries()) {
    await writeFile(join(out, '00' + index + '.replay.json'), JSON.stringify({ ...replay, rules }));
  }
  await writeFile(
    join(out, 'comparison.json'),
    JSON.stringify({ config, seed, runs, rules, hz: data.SIMULATION_HZ, ...report }, null, 2),
  );
  console.log(
    JSON.stringify({
      out,
      pairs: report.rows.length,
      example: report.rows[report.exampleRow],
      summary: report.summary,
    }),
  );
} else if (input === 'verify') {
  const key = integer(Number(opt('--replay', 0)), 0, 99999, 'scenario');
  const file = JSON.parse(await readFile(join(out, String(key).padStart(3, '0') + '.replay.json'), 'utf8'));
  const actual = sim.run(file.spec, { replay: true }).replay;
  const diff = firstDifference(file, JSON.parse(JSON.stringify(actual)));
  console.log(JSON.stringify({ sameSource: file.rules === rules, diff }));
  if (diff) process.exitCode = 1;
} else if (input === 'list') {
  console.log(
    JSON.stringify(
      {
        maps,
        strategies,
        styles,
        skills: data.ACTIVE_SKILL_IDS.map((id) => data.ACTIVE_SKILL_BY_ID[id]),
        bosses,
        elites,
        species,
        residents: sim.residents,
        weapons: data.WEAPONS.map((w) => w.id),
        builds: builds.map((b) => b.key),
        presets,
      },
      null,
      2,
    ),
  );
} else {
  const raw = Object.hasOwn(presets, input) ? presets[input] : JSON.parse(await readFile(input, 'utf8'));
  const cases = Array.isArray(raw) ? raw : [raw];
  assert(cases.length, 'No scenarios');
  await mkdir(out, { recursive: true });
  const report = [];
  for (const [index, s] of cases.entries()) {
    const wins = new Map();
    let ticks = 0;
    const results = [];
    const base = integer(Number(opt('--seed', s.seed ?? 1)), 0, 4294967295, 'seed');
    const key = String(index).padStart(3, '0');
    for (let i = 0; i < runs; i++) {
      const spec = { ...s, seed: (base + i) >>> 0 };
      const { result, replay } = sim.run(spec, { replay: i === select });
      results.push(result);
      ticks += result.ticks;
      if (result.winner) wins.set(result.winner, (wins.get(result.winner) ?? 0) + 1);
      if (replay) {
        assert.deepEqual(sim.run(spec).result, result);
        await writeFile(join(out, key + '.replay.json'), JSON.stringify({ ...replay, rules }));
      await mkdir('.verify/arena',{recursive:true});
      const tmp='.verify/arena/latest-'+process.pid+'.tmp';
      await copyFile(join(out,key+'.replay.json'),tmp);
      await rename(tmp,'.verify/arena/latest.replay.json');
      }
    }
    await writeFile(join(out, key + '.results.json'), JSON.stringify({ spec: s, rules, results }));
    const summary = {
      key,
      map: s.map ?? 'open',
      totals: aggregate(results),
      teams: s.units.map((u) => u.type),
      lineup: s.units,
      replay: select >= 0 ? key + '.replay.json' : null,
      runs,
      firstSeed: base,
      wins: Object.fromEntries(wins),
      draws: results.filter((r) => r.reason === 'draw').length,
      timeouts: results.filter((r) => r.reason === 'timeout').length,
      meanSeconds: ticks / runs / data.SIMULATION_HZ,
    };
    console.log(JSON.stringify(summary));
    report.push(summary);
  }
  await writeFile(join(out, 'summary.json'), JSON.stringify(report, null, 2));
}
