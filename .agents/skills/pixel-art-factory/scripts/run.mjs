import { plan } from './generate/plan.mjs';
import { mkdirSync, existsSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { id, inventory, verify } from './validation/checks.mjs';
import { assemble, json } from './generate/build.mjs';
import { templates } from './rigging/actors.mjs';
import { review } from './validation/browser.mjs';

const [op, batch = 'sample', file = 'scripts/art-factory/batch.json'] = process.argv.slice(2);
const dir = join('.verify/art-factory', id(batch));
if (op === 'plan') {
  console.log(JSON.stringify(plan(batch,file,process.argv.slice(5)),null,2));
} else if (op === 'build') {
  mkdirSync('.verify/art-factory', { recursive: true });
  mkdirSync(dir);
  const items = await assemble(file, dir);
  if (items.some((item) => item.type === 'rig')) {
    const { createSimulator } = await import('../../../../scripts/simulation/engine.mjs');
    const { replay } = createSimulator().run(
      {
        seed: 13,
        map: 'open',
        seconds: 6,
        units: [
          { type: 'hero', team: 'A', ai: 'aggressive', weapon: 'iron_sword', at: [216, 160] },
          { type: 'goblin_king', team: 'B', at: [260, 160] },
        ],
      },
      { replay: true },
    );
    json(join(dir, 'duel.json'), replay);
  }
  for (const item of items.filter((i) => i.type === 'creature' && i.kind)) {
    const { createSimulator } = await import('../../../../scripts/simulation/engine.mjs');
    const { creatureDuels } = await import('./motion/duels.mjs');
    const { center, duel } = creatureDuels(createSimulator(), item);
    if (center) json(join(dir, item.id, 'duel-center.json'), center);
    json(join(dir, item.id, 'duel.json'), duel);
  }
  const proof = await review(batch, dir, items);
  json(join(dir, 'receipt.json'), { accepted: true, proof, files: inventory(dir) });
  console.log(JSON.stringify(proof), dir);
} else if (op === 'stage-creatures') {
  const {stageCreatures}=await import('./export/stage-creatures.mjs');
  console.log(stageCreatures(dir));
} else if (op === 'verify') {
  console.log(verify(dir).proof);
} else if (op === 'collect') {
  verify(dir);
  const target = join('art-source/factory', id(batch));
  if (existsSync(target)) throw Error('Existing library entry');
  cpSync(dir, target, { recursive: true, force: false, errorOnExist: true });
  verify(target);
  console.log(target);
} else if (op === 'templates') console.log(templates);
else
  console.log(
    'pnpm art:factory plan <name> <recipe.json> [item-id ...] | build <new-batch> [recipe.json] | verify <batch> | collect <batch> | stage-creatures <batch> | templates',
  );
