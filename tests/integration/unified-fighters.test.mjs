import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { combat, data } from '../../scripts/simulation/rules.mjs';
import { decode, sampler } from '../../tools/replay/decoder.mjs';

const sim = createSimulator();
function duel(player = {}, boss = 'wolf_king', gap = 37, seconds = 8) {
  return sim.run(
    {
      seconds,
      seed: 1,
      units: [
        { type: 'hero', team: 'A', ai: 'human', at: [240, 160], ...player },
        { type: boss, team: 'B', at: [240 + gap, 160] },
      ],
    },
    { replay: true },
  ).replay;
}
const actions = (t, kind) => t.events.filter((e) => e.actor === 0 && e.kind === kind);
const json = (t) => JSON.parse(JSON.stringify(t));
const build = ['parry', 'dodge', 'crescent'];

test('同一震地在空栏、盾反、强化盾反下分别结算，合法盾反只反击一次', () => {
  const trial = (player) => duel(player, 'slime_king', 14, 2);
  const bare = trial({ skillSlots: [] });
  assert.equal(actions(bare, 'skill').length, 0);
  const landing = bare.events.find((e) => e.target === 0 && e.kind === 'hit');
  assert.equal(landing.value, 11);
  for (const rank of [0, 1, 2]) {
    const t = trial({ skillSlots: build, skillRanks: { parry: rank } });
    const p = actions(t, 'parry');
    const press = actions(t, 'skill').find((e) => e.value === 'parry');
    assert.equal(p.length, 1);
    assert.equal(p[0].tick, landing.tick);
    assert.ok(press.tick < p[0].tick && (p[0].tick - press.tick) / t.hz < combat.PARRY_SECONDS);
    assert.deepEqual(
      actions(t, 'hit')
        .filter((e) => e.tick === landing.tick)
        .map((e) => e.value),
      [12 + 4 * rank],
    );
    assert.equal(t.result.units[0].taken, 0);
    const r = decode(t);
    assert.equal(r.seek(press.tick)[0].shield, 'parry');
    assert.equal(r.seek(p[0].tick)[0].shield, null);
    assert.ok(r.seek(p[0].tick)[0].invulnT > 0);
  }
});

test('真人策略按前摇释放，命中后缓存接段，回放直接保留三段、顿帧与闪避状态', () => {
  const t = duel();
  const reader = decode(json(t));
  assert.deepEqual(t.roster[0].skillSlots, build);
  const { tick } = actions(t, 'skill')[0];
  assert.equal(reader.seek(tick)[0].pending, 'crescent');
  assert.equal(reader.seek(tick)[0].mp, t.roster[0].maxMp - data.ACTIVE_SKILL_BY_ID.crescent.mp);
  const release = actions(t, 'release')[0];
  assert.equal(release.value, 'crescent');
  assert.ok(release.tick > tick);
  const chain = actions(t, 'swing').slice(0, 3);
  assert.deepEqual(
    chain.map((e) => e.value),
    [0, 1, 2],
  );
  for (const e of chain) {
    const hit = t.events.find((h) => h.actor === 0 && h.tick >= e.tick && ['hit', 'crit'].includes(h.kind));
    const p = reader.seek(hit.tick)[0];
    assert.equal(p.attackStage, e.value);
    assert.equal(p.contactAt, p.attackElapsed);
    assert.ok(p.credit > 0);
    assert.equal(reader.seek(hit.tick + 1)[0].attackElapsed, p.attackElapsed);
    assert.equal(t.frames[hit.tick].clock, t.frames[hit.tick + 1].clock);
    assert.ok(actions(t, 'shake').some((x) => x.tick === hit.tick));
    assert.ok(actions(t, 'battle').some((x) => x.tick === hit.tick && x.value.material === 'fur'));
  }
  const dodge = actions(t, 'release').find((e) => e.value === 'dodge');
  const actor = reader.seek(dodge.tick)[0];
  assert.equal(actor.defense, 'dodge');
  assert.ok(actor.invulnT > 0);
  const mid = sampler(reader)(dodge.tick + 1.5)[0];
  assert.ok(mid.defenseProgress > 0 && mid.defenseProgress < 1);
  const end = reader.seek(dodge.tick + 12)[0];
  assert.ok(Math.hypot(end.x - actor.x, end.y - actor.y) > 25);
  assert.equal(end.defense, null);
  assert.ok(actions(t, 'parry').length);
  assert.equal(actions(t, 'rejected').length, 0);
  assert.deepEqual(t, duel());
  assert.deepEqual(t.result, sim.run(t.spec).result);
});

test('提前按住盾进入格挡，过了短按窗口不再反击', () => {
  const t = duel({ ai: 'novice' });
  const guard = actions(t, 'guard')[0];
  const raised = actions(t, 'release').find((e) => e.value === 'parry');
  assert.ok((guard.tick - raised.tick) / t.hz > combat.PARRY_SECONDS);
  const read = decode(t);
  const before = read.seek(guard.tick - 1)[0];
  assert.equal(before.shield, 'guard');
  assert.equal(before.hp - read.seek(guard.tick)[0].hp, guard.value);
  assert.equal(guard.value, Math.ceil(16 * 0.35));
  assert.equal(actions(t, 'parry').filter((e) => e.tick === guard.tick).length, 0);
});

test('NPC 复用主角的三槽、独立画笔和真实 MP 结算，覆盖所有主动技能', () => {
  const released = new Set();
  for (const skillSlots of [build, ['jump_slash', 'starlight', 'parry'], ['fire', 'gust', 'dodge'], ['frost', 'fire', 'parry'], ['stone', 'parry', 'dodge'], ...data.patternIds.map(id=>[id,'parry','dodge'])]) {
    const gap=skillSlots.includes('halo')?65:37;
    const npc = duel({ type: 'npc:vera', skillSlots },'wolf_king',gap);
    const hero = duel({ skillSlots },'wolf_king',gap);
    assert.deepEqual(npc.frames, hero.frames);
    assert.deepEqual(npc.events, hero.events);
    const t = decode(json(npc));
    for (const action of actions(npc, 'release')) {
      released.add(action.value);
      assert.ok(skillSlots.includes(action.value));
      assert.ok(t.seek(action.tick)[0].mp >= 0);
    }
  }
  const brush = duel({ type: 'npc:nico', skillSlots: build, brush: true });
  const cast = actions(brush, 'release')[0];
  assert.equal(cast.value, 'rewrite');
  assert.ok(decode(brush).seek(cast.tick)[0].barrierT > 0);
  released.add(cast.value);
  assert.deepEqual(released, new Set(data.ACTIVE_SKILL_IDS));
});

test('非法配装在开战前即拒绝，不以默认技能替换', () => {
  for (const player of [
    { skillSlots: ['fire'] },
    { skillSlots: ['fire', 'fire', 'parry'] },
    { skillSlots: ['rewrite', 'parry', 'dodge'] },
    { skillSlots: ['none', 'fire', 'parry'] },
    { level: 1, skillSlots: build },
    { skillSlots: build, skillRanks: { fire: 1 } },
    { skillSlots: build, skillRanks: { parry: -1 } },
    { type: 'goblin', ai: 'native', skillSlots: build },
  ])
    assert.throws(() => duel(player));
  assert.deepEqual(duel({ level: 1 }).roster[0].skillSlots, ['parry', 'dodge', 'jump_slash']);
});

test('损坏的表现事件、时间轴与弹道应在载入时被拒绝', () => {
  const t = json(duel({ skillSlots: ['fire', 'gust', 'dodge'] }));
  for (const corrupt of [
    (x) => (x.events.find((e) => e.kind === 'arc').value.radius = -4),
    (x) => (x.events.find((e) => e.kind === 'shake').value.angle = null),
    (x) => (x.events.find((e) => e.kind === 'battle').value.kind = 'bad'),
    (x) => (x.frames[1].clock = 99),
    (x) => (x.frames.find((f) => f.shots.length).shots[0][4] = 'fast'),
  ]) {
    const copy = structuredClone(t);
    corrupt(copy);
    assert.throws(() => decode(copy), /回放/);
  }
});

test('立柱完全遮挡时先主动搜索，看到目标后才选敌和施法', () => {
  const scenario = (at) =>
    sim.run(
      {
        seed: 1,
        map: 'pillars',
        seconds: 6,
        units: [
          { team: 'A', type: 'hero', ai: 'human', weapon: 'oak_staff', at: [256, 160] },
          { team: 'B', type: 'hero', ai: 'dummy', at },
        ],
      },
      { replay: true },
    ).replay;
  const near = scenario([370, 185]),
    far = scenario([390, 160]);
  const reader = decode(near),
    other = decode(far);
  for (let tick = 0; tick <= 45; tick++) assert.deepEqual(reader.seek(tick)[0], other.seek(tick)[0]);
  for (const t of [near, far]) {
    const seen = actions(t, 'target').find((e) => e.target === 1);
    assert.ok(seen && seen.tick > 45);
    const search = actions(t, 'decision').find((e) => e.value.action === 'search');
    assert.ok(search && search.tick < seen.tick);
    const cast = actions(t, 'skill')[0];
    assert.ok(cast && cast.tick >= seen.tick);
    assert.ok(t.result.units[0].damage > 0);
  }
});
