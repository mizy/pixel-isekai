// Fixed early-game loadouts, production actions and read-only replay measurements.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode } from '../../tools/replay/decoder.mjs';
import { data } from './rules.mjs';
import { createSimulator } from './engine.mjs';
import { distance } from './arena.mjs';

const weapons = ['apprentice_sword', 'traveler_spear', ...data.HUNT_WEAPONS];
const bosses = ['slime_king', 'stone_guardian', 'broken_thread_knight'];
const mean = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;

// Count each live tick at most once, including overlapping attacks. Half a second
// either side of a receipt, clipped to the fight. Do not reward hitstop or idle time.
export function hitWindows(ticks, hz, hits, received) {
  const flags = new Uint8Array(ticks);
  function mark(at, flag) {
    assert.ok(Number.isInteger(at) && at >= 1 && at <= ticks);
    const start = Math.max(0, at - Math.floor(hz / 2));
    const end = Math.min(ticks, at + Math.ceil(hz / 2));
    for (let i = start; i < end; i++) flags[i] |= flag;
  }
  for (const t of hits) mark(t, 1);
  for (const t of received) mark(t, 2);
  let output = 0, safe = 0;
  for (const f of flags) {
    if (f & 1) output++;
    if (f === 1) safe++;
  }
  return { output, safe };
}

export function weaponDuel(boss, weapon, seed, mirror) {
  assert.ok(bosses.includes(boss) && weapons.includes(weapon));
  const hero = {
    type: 'hero', team: 'A', ai: 'human', at: [mirror ? 296 : 216, 160],
    level: 2, gear: { cloak: true }, skillSlots: [], brush: false,
    practice: { from: 1, encounters: 4, recent: Array.from({ length: 4 }, () => [4, 0, 0]) },
    weapon,
    ...(data.isHuntWeapon(weapon) && { hunt: { attack: 1, haste: 0, critical: 0, finisher: 0 } }),
  };
  return { seed, seconds: 40, map: 'open',
    units: [hero, { type: boss, team: 'B', at: [mirror ? 216 : 296, 160] }] };
}

export function measureDuel(replay) {
  const { result, frames, events, hz } = replay;
  const reader = decode(replay);
  assert.equal(result.units.length, 2);
  const [hero, boss] = result.units;
  assert.ok(hero.type === 'hero' && bosses.includes(boss.type));
  const hits = [], received = [], ranges = [];
  let dealt = 0, taken = 0;
  for (const e of events) {
    if (e.kind !== 'hit' && e.kind !== 'crit') continue;
    if (e.value <= 0) continue;
    const at = frames[e.tick].clock;
    if (e.actor === hero.id) {
      hits.push(at);
      dealt += e.value;
      const [p, m] = reader.seek(e.tick);
      ranges.push(distance(p, m));
    } else {
      received.push(at);
      taken += e.value;
    }
  }
  assert.equal(dealt, hero.damage);
  assert.equal(taken, hero.taken);
  const live = frames.at(-1).clock;
  const { output, safe } = hitWindows(live, hz, hits, received);
  const end = result.winner === hero.team ? 'win' : result.winner ? 'defeat' : result.reason;
  return {
    seed: result.seed, end, seconds: result.ticks / hz, live: live / hz, dealt, taken, hp: hero.hp,
    remaining: boss.hp, hits: hits.length, distance: mean(ranges), output: output / hz, safe: safe / hz,
    lastInjury: received.length ? received.at(-1) / hz : null,
    finishers: events.filter(e => e.actor === hero.id && e.kind === 'battle' &&
      e.value.kind === 'swing' && e.value.stage === 2).length,
  };
}

async function run() {
  const sim = createSimulator();
  const folder = '.verify/weapon-trial';
  await mkdir(folder, { recursive: true });
  const groups = [];
  for (const boss of bosses) for (const weapon of weapons) {
    const samples = [];
    for (let seed = 1; seed <= 8; seed++) for (const mirror of [false, true]) {
      const spec = weaponDuel(boss, weapon, seed, mirror);
      const { replay } = sim.run(spec, { replay: true });
      const sample = measureDuel(replay);
      samples.push({ ...sample, mirror });
      // Save an inspectable example and every counterexample, playable by the project viewer.
      if ((seed === 1 && !mirror) || sample.end !== 'win') {
        const name = [boss, weapon, seed, mirror ? 'right' : 'left'].join('-');
        await writeFile(folder + '/' + name + '.json', JSON.stringify(replay));
      }
    }
    const wins = samples.filter(s => s.end === 'win');
    const avg = k => mean(samples.map(s => s[k]).filter(x => x !== null));
    groups.push({ boss, weapon, wins: wins.length, count: samples.length,
      secondsToWin: mean(wins.map(s => s.seconds)), taken: avg('taken'), dealt: avg('dealt'),
      safe: avg('safe'), output: avg('output'), distance: avg('distance'), finishers: avg('finishers'), samples });
  }
  const report = { seedRange: [1, 8], mirror: true, potions: 'disabled', groups };
  await writeFile(folder + '/report.json', JSON.stringify(report, null, 2) + '\n');
  console.table(groups.map(({ samples, ...row }) => Object.fromEntries(
    Object.entries(row).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : v]),
  )));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run();
