import { load } from './load.mjs';
const { createSession } = await load('application');
function replay(show) {
  const game = createSession(72, 1024);
  let damage = 0,
    drops = 0,
    progress = 0;
  game.advance(0.1, () => {
    if (show) game.streams.effects();
    damage += Math.round(game.streams.combat() * 100);
    if (game.streams.loot() > 0.5) drops++;
    if (damage > 100) progress++;
  });
  game.dispose();
  return { damage, drops, progress };
}
export function run(scenario) {
  const game = createSession(72, 1024);
  let grants = 0,
    coinsSpent = 0,
    materialsSpent = 0;
  const grant = { valid: () => grants === 0, apply: () => grants++, rollback: () => grants-- };
  try {
    switch (scenario) {
      case 'fullInventory':
        game.commit([
          { valid: () => true, apply: () => coinsSpent++, rollback: () => coinsSpent-- },
          { valid: () => true, apply: () => materialsSpent++, rollback: () => materialsSpent-- },
          grant,
          {
            valid: () => false,
            apply: () => {
              throw Error('Full');
            },
            rollback() {},
          },
        ]);
        return { coinsSpent, materialsSpent, rewardsClaimed: grants };
      case 'duplicateReward': {
        game.commit([grant]);
        game.commit([grant]);
        const saved = JSON.stringify(game.snapshot(() => ({ grants })));
        return { grants, persistedGrants: JSON.parse(saved).grants };
      }
      case 'pause': {
        let worldSteps = 0,
          attacks = 0;
        game.enqueue('attack');
        game.pause(true);
        game.advance(0.1, (_, dt, intents) => {
          worldSteps++;
          attacks += intents.length;
        });
        return { worldSteps, attacks };
      }
      case 'presentationOff': {
        const a = replay(true),
          b = replay(false);
        return {
          sameDamage: a.damage === b.damage,
          sameDrops: a.drops === b.drops,
          sameQuestProgress: a.progress === b.progress,
        };
      }
      case 'multiStep': {
        let castCount = 0,
          snapshotsDuringCommit = 0,
          steps = 0;
        game.enqueue('cast');
        game.advance(0.1, (_, dt, intents) => {
          steps++;
          castCount += intents.filter((i) => i === 'cast').length;
          game.commit([
            { valid: () => true, apply: () => game.snapshot(() => ++snapshotsDuringCommit), rollback() {} },
          ]);
        });
        if (steps !== 5) throw Error('Incorrect catch-up');
        return { castCount, snapshotsDuringCommit };
      }
      default:
        throw Error(scenario);
    }
  } finally {
    game.dispose();
  }
}
