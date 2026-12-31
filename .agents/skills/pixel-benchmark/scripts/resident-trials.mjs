import assert from 'node:assert/strict';
import { decode } from '../../../../tools/replay/decoder.mjs';
import { world, createResidentSystem, planCompanionGift } from '../../../../scripts/simulation/rules.mjs';

export function habitTrial({ play, metrics }) {
  const input = [1, 45, 94, 150, 204, 270, 320, 400, 450, 530].map((i) => [i, 0, 0, i < 200 ? 'parry' : 'attack']);
  const switched = play({
    seed: 1,
    seconds: 10,
    units: [
      { type: 'hero', ai: 'human', style: 'adaptive', team: 'A', at: [210, 155], skillSlots: [] },
      { type: 'hero', level: 10, team: 'B', at: [254, 155], skillSlots: ['parry', 'dodge', 'fire'], input },
    ],
  });
  const reactions = switched.events.filter((e) => e.kind === 'tactic' && e.actor === 0);
  const bait = reactions.find((e) => e.value === 'drawGuard');
  const space = reactions.find((e) => e.value === 'space');
  assert.ok(bait && space && space.tick > bait.tick && space.tick > 200);
  metrics.switched = [bait.tick, space.tick];
  for (const signal of ['attack', 'parry', null]) {
    const input = [1, 45, 94, 150, 270].map((i) => [i, 0, 0, signal]);
    const r = play({
      seed: 1,
      seconds: 7,
      units: [
        { type: 'hero', ai: 'human', style: 'adaptive', team: 'A', at: [210, 155] },
        { type: 'hero', team: 'B', at: [254, 155], skillSlots: ['parry', 'dodge', 'fire'], input },
      ],
    });
    const reaction = r.events.find(
      (e) => e.kind === 'tactic' && e.actor === 0 && ['space', 'drawGuard'].includes(e.value),
    );
    if (!signal) {
      assert.equal(reaction, undefined);
      continue;
    }
    assert.equal(reaction?.value, signal === 'attack' ? 'space' : 'drawGuard');
    const cursor = decode(r);
    const here = cursor.seek(reaction.tick - 1)[0];
    const later = cursor.seek(reaction.tick + 2)[0];
    const distance = Math.hypot(here.x - later.x, here.y - later.y);
    assert.ok(distance > 0);
    metrics[signal] = { tick: reaction.tick, response: reaction.value, distance };
  }
}

export const residentTrials = [
  {
    id: 'AI-008',
    title: 'L8 自主利用落石诱敌',
    scope: '竞技场',
    sample: true,
    run({ play, metrics, compare }) {
      const spec = {
        seed: 1,
        seconds: 4,
        props: [{ kind: 'stone', x: 178, y: 155 }],
        units: [
          { type: 'npc:bain', ai: 'expert', style: 'adaptive', team: 'A', at: [210, 155], skillSlots: [] },
          { type: 'goblin', team: 'B', at: [272, 155] },
        ],
      };
      const r = play(spec);
      compare(r, play(spec));
      const bait = r.events.find((e) => e.kind === 'tactic' && e.value === 'lureStone');
      const strike = r.events.find((e) => e.actor === 0 && ['kick', 'throw'].includes(e.kind));
      const impact = r.bodyEvents?.find((e) => e.kind === 'impact');
      assert.ok(bait && strike && impact && bait.tick < strike.tick && strike.tick < impact.frame);
      const [actor, foe] = decode(r).seek(strike.tick);
      assert.ok(actor.x < 210 && foe.x < 272);
      assert.ok(
        r.events.some((e) => e.actor === 0 && e.target === 1 && e.kind === 'hit' && e.tick === impact.frame),
      );
      const control = play({ ...spec, props: [] });
      assert.ok(!control.events.some((e) => e.value === 'lureStone' || e.kind === 'kick' || e.kind === 'throw'));
      metrics.steps = [bait.tick, strike.tick, impact.frame];
      metrics.positions = [actor.x, foe.x];
    },
  },
  {
    id: 'NPC-004',
    title: '收礼后自主配装',
    scope: '实体仿真与竞技场',
    sample: true,
    run({ play, metrics }) {
      const item = (id, traits, links = {}) => ({ id, space: 'town', x: 0, y: 0, traits, links });
      const saved = {
        tick: 0,
        rows: [
          item('player', {}),
          item('friend', { companion: true }, { equipped: 'bow' }),
          item('bow', { weapon: 'hunting_bow' }, { owner: 'friend' }),
          item('gift', { weapon: 'traveler_spear' }, { owner: 'player' }),
        ],
      };
      for (const preferred of ['spear', 'bow']) {
        const sim = world.createEntitySimulation(saved);
        const profile = {
          families: ['spear', 'bow'],
          preferred,
          level: 5,
          mana: 20,
          learned: ['crescent', 'parry', 'dodge', 'fire'],
        };
        const plan = planCompanionGift(sim.read(), 'player', 'friend', 'gift', profile);
        assert.ok(plan);
        const after = sim.step(sim.read(), plan.edits);
        assert.equal(planCompanionGift(after, 'player', 'friend', 'gift', profile), undefined);
        const copy = world.createEntitySimulation(JSON.parse(JSON.stringify(sim.snapshot())));
        const f = copy.read(),
          c = f.get('friend');
        assert.equal(f.related('gift', 'owner'), c);
        const weapon = f.related(c.id, 'equipped').traits.weapon;
        const skillSlots = [c.traits.skill1, c.traits.skill2, c.traits.skill3];
        assert.equal(weapon, preferred === 'spear' ? 'traveler_spear' : 'hunting_bow');
        assert.equal(skillSlots.includes('crescent'), preferred === 'spear');
        const r = play({
          seed: 5,
          seconds: 4,
          units: [
            {
              type: preferred === 'spear' ? 'npc:bain' : 'npc:ranger',
              ai: 'expert',
              team: 'A',
              at: [200, 160],
              weapon,
              skillSlots,
            },
            { type: 'goblin', team: 'B', at: [250, 160], ai: 'dummy' },
          ],
        });
        assert.ok(r.result.units[0].hits > 0);
        metrics[preferred] = { weapon, skillSlots, hits: r.result.units[0].hits };
        copy.dispose();
        sim.dispose();
      }
    },
  },
];

residentTrials.push({
  id: 'NPC-006',
  title: '八向接近、撤离、隔墙与脱险恢复对照',
  scope: '居民仿真',
  run({ metrics }) {
    const size = 21,
      center = 168;
    const yard = (wall) =>
      world.createWorldSpace({
        id: 'yard',
        w: size,
        h: size,
        start: [10, 10],
        placed: [],
        rows: Array.from({ length: size }, (_, y) =>
          Array.from({ length: size }, (_, x) =>
            wall && Math.max(Math.abs(x - 10), Math.abs(y - 10)) === 2 ? '#' : '.',
          ).join(''),
        ),
      });
    const clear = yard(false),
      blocked = yard(true);
    const outcome = { approach: 0, withdraw: 0, occluded: 0, recover: 0 };
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4,
        dx = Math.cos(angle),
        dy = Math.sin(angle);
      const at = (d) => ({ space: 'yard', x: center + d * dx, y: center + d * dy });
      for (const [condition, d, space] of [
        ['approach', 70, clear],
        ['withdraw', 56, clear],
        ['occluded', 70, blocked],
      ]) {
        const rule = createResidentSystem(space, () => 12);
        const sim = world.createEntitySimulation(
          {
            tick: 0,
            rows: [
              { id: 'walker', ...at(0), traits: { resident: true, mobile: true, faceX: dx, faceY: dy } },
              { id: 'hazard', ...at(d), traits: { threat: true } },
            ],
          },
          [rule],
        );
        try {
          const first = sim.step(sim.read(), [{ id: 'hazard', position: at(63) }]);
          const second = sim.step(first, [{ remove: 'hazard' }]).get('walker');
          const movement = (second.x - center) * dx + (second.y - center) * dy;
          if (condition === 'approach') {
            assert.equal(first.get('walker').traits.activity, 'watch');
            assert.equal(second.traits.activity, 'evade');
            assert.ok(movement < -2);
          } else {
            assert.equal(second.traits.activity, 'routine');
            assert.equal(second.x, center);
            assert.equal(second.y, center);
            if (condition === 'occluded') assert.equal(second.traits.alarmId, undefined);
          }
          outcome[condition]++;
          const safe = sim.step(sim.read()).get('walker');
          assert.equal(safe.traits.activity, 'routine');
          assert.equal(safe.traits.alarmId, undefined);
          outcome.recover++;
        } finally {
          sim.dispose();
        }
      }
    }
    Object.assign(metrics, outcome);
  },
});
