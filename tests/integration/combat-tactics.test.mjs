import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { selectPlan, squadSnapshot } from '../../scripts/simulation/tactics.mjs';
import { data as D,combat as C } from '../../scripts/simulation/rules.mjs';
import { trialPool, search } from '../../scripts/simulation/search.mjs';
import { decode } from '../../tools/replay/decoder.mjs';

const sim = createSimulator();
function duel(hero = {}, type = 'wolf_king', gap = 64, seconds = 10) {
  const spec = {
    seconds,
    seed: 1,
    units: [
      { type: 'hero', team: 'A', ai: 'human', at: [210, 160], ...hero },
      { type, team: 'B', at: [210 + gap, 160] },
    ],
  };
  const { replay } = sim.run(spec, { replay: true });
  assert.deepEqual(sim.run(spec).result, replay.result);
  return replay;
}

test('independent jump takes two inputs, keeps three slots, costs no mana and lands once', () => {
  const r = duel({ tactic: 'duelist' }, 'goblin_king');
  const read = decode(JSON.parse(JSON.stringify(r)));
  const jump = r.events.find((e) => e.kind === 'jump');
  const attack = r.events.find((e) => e.kind === 'jump_attack');
  assert.ok(jump && attack && attack.tick > jump.tick);
  assert.equal(read.seek(jump.tick)[0].mp, read.seek(attack.tick)[0].mp);
  assert.equal(read.seek(jump.tick)[0].invulnT, 0);
  assert.equal(r.roster[0].skillSlots.length, 3);
  assert.ok(!r.roster[0].skillSlots.includes('jump_slash'));
  assert.equal(r.events.filter((e) => e.kind === 'jump_attack' && e.tick < jump.tick + 20).length, 1);
  const landing=jump.tick+Math.ceil(C.JUMP_SECONDS*D.SIMULATION_HZ);
  const strikes=r.events.filter(e=>e.kind==='hit'&&e.actor===0&&e.tick>attack.tick&&e.tick<=landing);
  assert.deepEqual(strikes.map(e=>e.tick),[landing]);
  assert.ok(!r.events.some((e) => e.kind === 'rejected'));
  assert.ok(!duel({ tactic: 'duelist', weapon: 'hunting_bow' }).events.some((e) => e.kind === 'jump'));
});
test('gear uses equipped pieces, mitigation, cloak, two-piece bonuses and per-actor relics', () => {
  const kit = trialPool(1).outfits[0].kit;
  const plain = duel({ ai: 'aggressive' }, 'wolf_king', 22);
  const equipped = duel(
    { ai: 'aggressive', gear: { kit, cloak: true, relics: ['blade', 'brush'] } },
    'wolf_king',
    22,
  );
  const first = (r, id) => r.events.find((e) => e.actor === id && ['hit', 'crit'].includes(e.kind)).value;
  const cloak = duel({ai:'aggressive',gear:{cloak:true}},'wolf_king',22);
  assert.equal(cloak.roster[0].maxHp, plain.roster[0].maxHp + 10);
  const armor=kit.items.find(item=>item.slot===kit.armor);
  assert.equal(equipped.roster[0].maxHp-cloak.roster[0].maxHp, 4*(armor.rank+1));
  assert.equal(decode(JSON.parse(JSON.stringify(equipped))).seek(0)[0].hp, equipped.roster[0].maxHp);
  assert.equal(D.kitBonus(kit).silver, 2);
  assert.equal(D.kitBonus({ ...kit, armor: 3, ring: 4 }).ember, 2);
  assert.ok(first(equipped, 0) > first(plain, 0));
  const tank = duel({ ai: 'dummy', gear: { kit } }, 'wolf_king', 22);
  assert.equal(first(tank, 1), first(duel({ ai: 'dummy' }, 'wolf_king', 22), 1) - D.kitBonus(kit).guard);
  const magic = duel(
    { ai: 'human', gear: { relics: ['staff'] }, skillSlots: ['fire', 'parry', 'dodge'] },
    'wolf_king',
    105,
  );
  const firstCast = magic.events.find((e) => e.actor === 0 && e.kind === 'launch');
  assert.ok(firstCast);
  assert.equal(
    magic.events.filter((e) => e.actor === 0 && e.kind === 'launch' && e.tick === firstCast.tick).length,
    3,
  );
  // The ring needs three seconds of real history. Lv1 dies before the buffer fills.
  const early = duel({ ai: 'dummy', level: 1, gear: { relics: ['ring'] } }, 'goblin_king', 20, 35);
  assert.ok(early.result.ticks < 180 && !early.events.some(e=>e.kind==='heal'));
  const rewind = duel({ ai: 'dummy', level: 2, gear: { relics: ['ring'] } }, 'goblin_king', 20, 35);
  assert.equal(rewind.events.filter((e) => e.kind === 'heal').length, 1);
  for (const gear of [
    { kit: { ...kit, armor: 2 } },
    { boots: 1 },
    { relics: ['staff', 'staff'] },
    { relics: ['invalid'] },
    { attack: 5 },
  ])
    assert.throws(() => duel({ gear }));
  assert.throws(() => duel({ tactic: 'cover', ai: 'native' }));
});
test('cover and focus are based on visible delayed observations only', () => {
  const a = { x: 0, y: 0, team: 'A', meta: {}, tactic: 'cover' };
  const enemies = [10, 60].map((x, id) => ({ x, y: 0, id, hp: 10, maxHp: 10 }));
  const ally = { team: 'A', x: 80, y: 0, hp: 2, maxHp: 10, attackT: 1, meta: { target: 1 } };
  const frame = { enemies, allies: squadSnapshot({ units: [a, ally] }, a, () => true) };
  ally.meta.target = 0;
  ally.x = 0;
  assert.equal(selectPlan(a, frame).reason, 'cover');
  assert.equal(selectPlan(a, frame).b.id, 1);
  a.tactic = 'focus';
  assert.equal(selectPlan(a, frame).reason, 'focus');
  assert.equal(selectPlan(a, { enemies, allies: [] }).b.id, 0);
  assert.equal(selectPlan(a, { ...frame, enemies: [] }), undefined);
  assert.deepEqual(
    squadSnapshot({ units: [a, ally] }, a, () => false),
    [],
  );
});
test('bounded pool ranks only training matches, holds out a new seed with both orders and sides', () => {
  const pool = trialPool(3);
  assert.deepEqual(pool, trialPool(3));
  const { groups, battles, builds, replays } = search(
    sim,
    {
      ...pool,
      weapons: pool.weapons.slice(0, 2),
      outfits: [{}],
      skills: [pool.skills[0]],
      opponents: ['wolf_king'],
    },
    4294967295,
    1,
  );
  assert.equal(battles, 8);
  assert.equal(builds.length, 2);
  assert.equal(groups[0].check.length, 4);
  assert.ok(groups[0].check.every((r) => r.context.seed === 0));
  assert.equal(replays.length, 2);
  assert.ok(groups[0].ranking.every((r) => r.wins + r.losses + r.timeouts + r.draws === 4));
});
