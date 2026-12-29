// Reapply the three observed critical flags as controlled RNG rolls. The two
// combatants have separate clocks, no shared memory and the same starting gear.
import { strict as assert } from 'node:assert';
import { createFighter, data as D } from '../../scripts/simulation/rules.mjs';

export function compareChain({ info, hits, contacts }) {
  const noop = () => {};
  const damage = [],
    stages = [],
    feedback = [];
  const target = { x: 24, y: 0, kind: 'forest_wolf', wolfKing: info.king, dead: false };
  const build = {
    x: 0,
    y: 0,
    level: info.level,
    weapon: D.WEAPON_BY_ID[info.name],
    skillSlots: [],
    brush: false,
    ranks: { power: info.power, slash: info.slash },
  };
  let rolls = 0;
  const fighter = createFighter(build, {
    activeCollision: () => ({
      isSolidAt: () => false,
      moveWithCollision(p, dx, dy) {
        p.x += dx;
        p.y += dy;
      },
    }),
    activeMonsters: () => [target],
    damageMonster(m, n, source) {
      assert.equal(m, target);
      assert.equal(source, 'sword');
      damage.push(n);
      return n;
    },
    entities: {},
    flight: {},
    rng: { combat: () => (contacts[rolls++].id.critical ? 0 : 0.999999), effects: () => 0.5 },
    audio: { play: noop, battle: noop },
    spawnSlashArc: noop,
    addShake: noop,
    onRelease: noop,
    onSwing: (i) => stages.push(i),
  });
  try {
    const dt = 1 / D.SIMULATION_HZ;
    for (let i = 0; i < D.SIMULATION_HZ * 3 && damage.length < 3; i++) {
      if (fighter.read().freeze > 0) {
        fighter.resume(dt);
        continue;
      }
      fighter.step(dt, { action: 'attack', aim: target, target });
      if (damage.length > feedback.length) {
        const { contactAt, critical, credit } = fighter.read();
        feedback.push([contactAt, critical, credit]);
      }
    }
    assert.deepEqual(stages, [0, 1, 2]);
    assert.deepEqual(
      damage,
      hits.slice(0, 3).map((h) => h[1]),
    );
    assert.deepEqual(
      feedback,
      contacts.slice(0, 3).map(({ id }) => [id.elapsed, id.critical, id.freeze]),
    );
    console.log('Chrome ↔ headless', damage, feedback);
  } finally {
    fighter.dispose();
  }
}
