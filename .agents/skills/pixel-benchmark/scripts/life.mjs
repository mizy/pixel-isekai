import assert from 'node:assert/strict';
import { chars, data } from '../../../../scripts/simulation/rules.mjs';
const scenario = (id, title, run) => ({ id, title, scope: '生活层生产规则', run });
const actors = [
  { id: 'a', x: 0, y: 0 },
  { id: 'b', x: 24, y: 0 },
];
const open = { day: 1, hour: 10, danger: () => false, blocked: () => false };
const initial = {
  day: 1,
  food: 3,
  hunger: 0,
  energy: 95,
  duty: 50,
  social: 25,
  action: 'wait',
  progress: 0,
  cooldown: 0,
};
function create(outgoing = 90, changes = {}) {
  const base = {
    key: 'town',
    name: '对照',
    seed: 43,
    diligence: 50,
    sociability: 10,
    caution: 60,
    courage: 50,
    curiosity: 40,
    kindness: 95,
  };
  const config = data.readLifeConfig({
    version: 1,
    profiles: [base],
    bindings: {
      a: { profile: 'town', shift: 'day', voice: 'plain', overrides: { sociability: outgoing } },
    },
  });
  const sim = chars.createLife(config);
  sim.restore({ a: { ...initial, ...changes }, b: initial });
  return sim;
}
export const lifeTrials = [
  ...['work', 'eat', 'rest'].map((action, i) =>
    scenario('LIFE-00' + (i + 1), ['完成值勤', '进食消耗唯一口粮', '休息恢复精力'][i], ({ metrics }) => {
      const sim = create(10, [{}, { food: 1, hunger: 95 }, { energy: 10 }][i]);
      const events = [];
      for (let j = 0; j < 36; j++) events.push(...sim.step(actors, 0.5, open));
      const done = events.filter((e) => e.id === 'a' && e.result === 'completed' && e.action === action);
      metrics.finished = done.length;
      assert.ok(done.length > 0);
      const m = sim.snapshot().a;
      if (i === 0) assert.ok(m.duty < 50);
      if (i === 1) {
        assert.equal(m.food, 0);
        assert.equal(done.length, 1);
      }
      if (i === 2) assert.ok(m.energy > 75);
      const blocked = create(10, { food: 0, hunger: 100 });
      blocked.step(actors, 0.5, open);
      assert.notEqual(blocked.action('a'), 'eat');
    }),
  ),
  scenario('LIFE-004', '警报打断交谈，解除后继续活动', ({ metrics }) => {
    const sim = create();
    sim.step(actors, 0.5, open);
    assert.ok(sim.partner('a'));
    const interruption = sim.step(actors, 0.5, { ...open, danger: (id) => id === 'a' });
    assert.equal(sim.action('a'), 'safe');
    assert.equal(sim.partner('b'), undefined);
    metrics.interruptions = interruption.filter((f) => f.result === 'interrupted').length;
    assert.equal(metrics.interruptions, 2);
    sim.step(actors, 0.5, open);
    assert.equal(sim.action('a'), 'work');
  }),
  scenario('LIFE-009', '同岗位只改外向度，遮挡与种子重放对照', ({ metrics }) => {
    function trial(value, blocked, reverse = false) {
      const sim = create(value),
        events = [];
      for (let i = 0; i < 12; i++)
        events.push(
          ...sim.step(reverse ? [...actors].reverse() : actors, 0.5, { ...open, blocked: () => blocked }),
        );
      return { events, save: sim.snapshot() };
    }
    const quiet = trial(20, false),
      warm = trial(90, false);
    assert.equal(quiet.events[0].action, 'work');
    assert.equal(warm.events[0].action, 'chat');
    assert.ok(warm.events.some((e) => e.reply && e.id === 'b'));
    assert.ok(warm.events.some((e) => e.action === 'chat' && e.result === 'completed'));
    assert.equal(
      trial(90, true).events.some((e) => e.action === 'chat'),
      false,
    );
    assert.deepEqual(warm, trial(90, false, true));
    metrics.actions = [quiet.events[0].action, warm.events[0].action];
    metrics.events = warm.events;
  }),
  scenario('LIFE-010', '批量生成、接受、拒绝与目标消失', ({ metrics }) => {
    const sample = (id) => chars.lifeVariant(data.lifeConfig.profiles[0], id, 20);
    const ids = Array.from({ length: 1000 }, (_, i) => 'town.' + i);
    const rows = ids.map(sample);
    assert.deepEqual(rows, [...ids].reverse().map(sample).reverse());
    metrics.count = rows.length;
    metrics.distinct = new Set(rows.map((r) => JSON.stringify(r))).size;
    assert.ok(metrics.distinct > 1);
    const sim = create();
    sim.step(actors, 0.5, open);
    sim.step(actors.slice(0, 1), 0.5, open);
    assert.equal(sim.partner('a'), undefined);
    const declined = create();
    declined.restore({ a: initial, b: { ...initial, energy: 5 } });
    assert.ok(declined.step(actors, 0.5, open).some((f) => f.result === 'refused'));
    assert.equal(declined.partner('a'), undefined);
  }),
];
