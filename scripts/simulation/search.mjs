import assert from 'node:assert/strict';
import { data as D, createRandomStreams } from './rules.mjs';
import { pairedCases } from './matchups.mjs';
import { bosses } from './units.mjs';

export function trialPool(seed) {
  const draw = createRandomStreams(seed).loot;
  const pieces = D.KIT_STYLES.filter(style=>!D.isClothingPattern(style)).map((style, i) => ({
    slot: i + 1,
    style,
    rank: 0,
    traits: D.forgeTraits(draw()),
  }));
  const weapons = D.WEAPONS.map(({ id: weapon }) => {
    if (D.isHuntWeapon(weapon)) return { weapon, hunt: D.rollHuntWeapon('boss', draw) };
    if (weapon === 'traveler_spear') return { weapon, roll: 'fang' };
    if (weapon === 'iron_sword' || weapon === 'gale_dualblade') {
      const { attack, haste, critical } = D.forgeTraits(draw());
      return { weapon, affix: [attack, haste, critical].join('-') };
    }
    return { weapon };
  });
  return {
    base: { ai: 'human', tactic: 'duelist', level: 5 },
    weapons,
    outfits: [1, 3].flatMap((armor) =>
      [2, 4].map((ring) => ({ kit: { items: pieces, armor, ring, marks: 0 } })),
    ),
    skills: [
      ['parry', 'dodge', 'crescent'],
      ['fire', 'gust', 'dodge'],
      ['fire', 'starlight', 'parry'],
    ],
    opponents: bosses,
    maps: ['open'],
    seconds: 25,
  };
}

function order(a, b) {
  return (
    b.wins - a.wins ||
    a.losses - b.losses ||
    a.taken - b.taken ||
    a.winTicks - b.winTicks ||
    a.index - b.index
  );
}

export function search(sim, pool, seed, runs) {
  const { base = {}, weapons, outfits, skills, ...scenario } = pool;
  for (const entries of [weapons, outfits, skills])
    assert(Array.isArray(entries) && entries.length, 'Missing builds');
  assert(weapons.length * outfits.length * skills.length <= 4096, 'Narrow the build pool');
  const builds = [];
  for (const weapon of weapons)
    for (const gear of outfits)
      for (const skillSlots of skills) {
        assert(
          weapon &&
            Object.keys(weapon).every((k) => ['weapon', 'refine', 'roll', 'affix', 'hunt'].includes(k)) &&
            weapon.weapon,
          'Invalid weapon',
        );
        const family = D.WEAPON_BY_ID[weapon.weapon]?.family;
        if (Array.isArray(skillSlots) && skillSlots.some(id => !D.fitsSkillWeapon(id, family))) continue;
        builds.push({ ...base, ...weapon, gear, skillSlots });
      }
  assert(builds.length, 'No compatible weapon and skill combinations');
  const groups = new Map();
  let battles = 0;
  for (const [index, candidate] of builds.entries()) {
    for (const {
      specs: [spec],
      context,
    } of pairedCases({ ...scenario, baseline: candidate, candidate }, seed, runs)) {
      const { map, opponent } = context;
      const key = JSON.stringify([map, opponent]);
      if (!groups.has(key)) groups.set(key, { map, opponent, ranking: [] });
      const { ranking } = groups.get(key);
      const score = (ranking[index] ??= {
        index,
        wins: 0,
        losses: 0,
        timeouts: 0,
        draws: 0,
        taken: 0,
        winTicks: 0,
      });
      const { result: r } = sim.run(spec);
      if (r.winner === 'hero') {
        score.wins++;
        score.winTicks += r.ticks;
      } else if (r.winner) score.losses++;
      else if (r.reason === 'timeout') score.timeouts++;
      else score.draws++;
      score.taken += r.units.find((u) => u.team === 'hero').taken;
      battles++;
    }
  }
  const replays = [];
  for (const group of groups.values()) {
    group.ranking.sort(order);
    const [best] = group.ranking;
    const check = {
      baseline: builds[0],
      candidate: builds[best.index],
      maps: [group.map],
      opponents: [group.opponent],
      seconds: scenario.seconds,
    };
    const heldOut = (seed + runs) >>> 0;
    group.check = [];
    for (const { specs, context } of pairedCases(check, heldOut, 1)) {
      const recorded = specs.map((s) => sim.run(s, { replay: true }).replay);
      for (const r of recorded) assert.deepEqual(r.result, sim.run(r.spec).result);
      const results = recorded.map((r) => r.result);
      group.check.push({ context, results });
      // Retain one pair per matchup. Prefer a counterexample to the training rank.
      if (!group.replay || (results[0].winner === 'hero' && results[1].winner !== 'hero')) {
        group.replay ??= [replays.length, replays.length + 1];
        recorded.forEach((r, i) => {
          replays[group.replay[i]] = r;
        });
      }
    }
  }
  return { builds, battles, groups: [...groups.values()], replays };
}
