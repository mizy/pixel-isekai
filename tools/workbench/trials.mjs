import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { withAdventure } from '../../scripts/simulation/adventure.mjs';
import { validatePlan, playTape, firstDivergence } from '../../scripts/simulation/mission.mjs';
import { load } from './frames.mjs';
export async function trials(out) {
  const { defaultSave } = await load('saves');
  const save = defaultSave();
  Object.assign(save.player, { x: 2296, y: 2992, hp: 37, mp: 11, dir: 'up', level: 5 });
  Object.assign(save, { prologueSeen: true, prologueMode: 'skipped' });
  const start = JSON.stringify(save);
  const play = (goal, inputs) => {
    const plan = validatePlan({ ticks: 45, seed: 41, inputs, goal });
    return withAdventure(start, plan.seed, (port) => playTape({ plan }, port));
  };
  const input = [
    { tick: 1, down: ['e'] },
    { tick: 2, up: ['e'] },
    { tick: 5, down: ['e'] },
  ];
  const goal = [
    ['items.herb', '>=', 1],
    ['quest.herbsPicked', '>=', 1],
  ];
  const success = play(goal, input),
    bad = play(goal, []),
    duplicate = play([['items.herb', '>=', 2]], input);
  assert.equal(success.status, 'success');
  assert.equal(bad.status, 'timeout');
  assert.equal(duplicate.missing[0].actual, 1);
  const divergence = firstDivergence(success, bad);
  assert(divergence);
  const fights = [];
  for (const seed of [41, 42, 43])
    for (const style of ['pressure', 'cautious', 'adaptive']) {
      const spec = {
        map: 'open',
        seed,
        seconds: 15,
        units: [
          { type: 'hero', team: 'A', ai: 'human', style, weapon: 'iron_sword', at: [200, 160] },
          { type: 'hero', team: 'B', ai: 'human', style: 'pressure', at: [260, 160], weapon: 'iron_sword' },
        ],
      };
      const { result, replay } = createSimulator().run(spec, { replay: true });
      const check = createSimulator().run(spec, { replay: true });
      assert.deepEqual(check.replay.frames, replay.frames);
      assert.deepEqual(check.result, result);
      const tactics = replay.events.filter((e) => e.kind === 'tactic' && e.actor === 0);
      fights.push({
        seed,
        style,
        winner: result.winner,
        ticks: result.ticks,
        hits: result.units[0].hits,
        tactics: tactics.map((t) => t.value),
      });
      writeFileSync(join(out, seed + '-' + style + '.json'), JSON.stringify(replay));
    }
  // Same input and seed for both styles. Opponent starts attacking on tick 73.
  const changes = ['pressure', 'adaptive'].map((style) => {
    const spec = {
      map: 'open', seconds: 12, seed: 43,
      units: [
        { type: 'hero', team: 'A', level: 8, ai: 'human', style, weapon: 'iron_sword', skillSlots: [], at: [200, 160] },
        { type: 'hero', team: 'B', level: 8, weapon: 'iron_sword', at: [242, 160],
          input: Array.from({ length: 18 }, (_, i) => [1 + 24 * i, -0.3, 0, i < 3 ? null : 'attack']) },
      ],
    };
    const { replay } = createSimulator().run(spec, { replay: true });
    const events = replay.events.filter((e) => e.kind === 'tactic' && e.actor === 0);
    writeFileSync(join(out, 'change-' + style + '.json'), JSON.stringify(replay));
    return { style, events };
  });
  assert(!changes[0].events.some((e) => e.value === 'withdraw'));
  assert(changes[1].events.some((e) => e.tick > 73 && e.value === 'withdraw'));
  const report = {
    changes,
    success: success.status,
    duplicate: duplicate.missing,
    missing: bad.missing,
    divergence,
    fights,
  };
  writeFileSync(join(out, 'trials.json'), JSON.stringify(report));
  return report;
}
