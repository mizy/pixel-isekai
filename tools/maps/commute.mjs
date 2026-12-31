import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import { createEntitySimulation } from './runtime.mjs';

export async function commute(space) {
  const walkers = space.frame.select({ resident: true }).filter((n) => n.links.work);
  if (!walkers.length) return;
  const { createResidentSystem } = (
    await runnerImport(fileURLToPath(new URL('../../src/application/index.ts', import.meta.url)), {
      configFile: false,
    })
  ).module;
  const evidence = [];
  let initial = space.frame;
  for (const [hour, goal] of [
    [12, 'work'],
    [22, 'home'],
  ]) {
    const rules = [createResidentSystem(space, () => hour, 0.25)];
    const sim = createEntitySimulation(initial, rules);
    try {
      const limit = space.walkable * 5 + 2;
      for (let i = 1; i <= limit; i++) {
        const frame = sim.step(sim.read());
        if (walkers.every((n) => frame.get(n.id).traits.activity === goal)) {
          evidence.push({ hour, goal, steps: i });
          break;
        }
        if (i === limit || walkers.some((n) => frame.get(n.id).traits.activity === 'blocked'))
          throw Error('居民无法到达 ' + goal);
      }
      initial = JSON.parse(JSON.stringify(sim.snapshot()));
    } finally {
      sim.dispose();
    }
  }
  return { residents: walkers.length, evidence };
}
