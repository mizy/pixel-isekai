import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';
import { readSave, combatSave, savedBuild } from '../../scripts/simulation/saved.mjs';
import { withAdventure } from '../../scripts/simulation/adventure.mjs';
import { firstDivergence, validatePlan, playTape } from '../../scripts/simulation/mission.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { sweep } from '../../scripts/simulation/challenge.mjs';
import { decode } from '../../tools/replay/decoder.mjs';

const { defaultSave, createMemorySlots } = await load('saves');
const sim = createSimulator();
const save = defaultSave();
Object.assign(save.player, { x: 2296, y: 2992, hp: 37, mp: 11, dir: 'up', level: 5 });
Object.assign(save, {
  prologueSeen: true,
  prologueMode: 'skipped',
  lessons:['dodge','parry'],
  skillSlots: ['fire', 'dodge', 'parry'],
  skillCooldowns: { dodge: 2 },
});
Object.assign(save.equipment, { sword: true, weapon: 'apprentice_sword' });
const text = JSON.stringify(save);
const saved = combatSave(readSave(text));
function mission(spec) {
  const plan = validatePlan(spec);
  return withAdventure(text, plan.seed, (port) => playTape({ plan }, port));
}
function fight(hero, seconds = 2) {
  return sim.run(
    {
      seconds,
      units: [
        { type: 'hero', team: 'a', at: [150, 160], ...hero },
        { team: 'b', ai: 'dummy', type: 'goblin', at: [300, 160] },
      ],
    },
    { replay: true, diagnose: true },
  );
}
test('存档按正式规则迁移，内存槽互相独立，不公开探索和居民记录', () => {
  const first = createMemorySlots(save),
    other = createMemorySlots(save);
  first.deleteSlot(0);
  assert.equal(first.readSlot(0), null);
  assert.equal(other.readSlot(0).player.hp, 37);
  assert.throws(() => readSave('{"version":999}'));
  assert.throws(() => readSave('bad'));
  assert.equal('garden' in saved || 'explored' in saved, false);
  assert.equal(savedBuild(saved).initial.hp, 37);
  assert.throws(() => fight({ saved, weapon: 'hunting_bow' }), /override/);
  assert.throws(() => savedBuild(defaultSave()), /weapon/);
});
test('残血、方向、蓝量、冷却、未学魔法和未装技能在首步前生效', () => {
  const { replay, diagnosis } = fight({
    saved,
    input: [
      [1, 0, 0, 'fire'],
      [2, 0, 0, 'dodge'],
      [3, 0, 0, 'frost'],
    ],
  });
  decode(replay);
  const first = (k) => replay.frames[0].changes[0][1][replay.keys.indexOf(k)];
  assert.deepEqual(['hp', 'mp', 'dir'].map(first), [37, 11, 'up']);
  assert.deepEqual(
    diagnosis.refusals.map((r) => r.result),
    ['locked', 'cooldown', 'invalid'],
  );
  assert.equal(diagnosis.cause, 'commands-rejected');
  assert.equal(
    replay.events.some((e) => e.kind === 'release'),
    false,
  );
  assert.deepEqual(sim.run(JSON.parse(JSON.stringify(replay.spec))).result, replay.result);
});
test('连按起跳和空中攻击、长按盾与释放经战斗指令消费', () => {
  const { replay } = fight({
    saved,
    input: [
      [1, 0, 0, 'jump'],
      [4, 0, 0, 'jump_attack'],
      [67, 0, 0, 'parry', true],
      [109, 0, 0],
    ],
  });
  for (const k of ['jump', 'jump_attack']) assert.ok(replay.events.some((e) => e.kind === k));
  const shield = replay.keys.indexOf('shield');
  assert.ok(
    replay.frames.some((f) =>
      f.changes.some(
        ([id, ...parts]) => id === 0 && parts.some((v, i) => v === shield && parts[i + 1] === 'guard'),
      ),
    ),
  );
  assert.equal(replay.frames[120].changes[0][1][shield], null);
  assert.throws(() => fight({ input: [[1, 0, 0, 'debug']] }));
});
test('任务从存档走正式交互，前置不符零步退出，奖励只能领一次', () => {
  const plan = {
    ticks: 30,
    inputs: [
      { tick: 1, down: ['e'] },
      { tick: 2, up: ['e'] },
      { tick: 5, down: ['e'] },
    ],
  };
  const first = mission({ ...plan, require: [['items.herb', '=', 99]] });
  assert.equal(first.status, 'precondition');
  assert.equal(first.tick, 0);
  const success = mission({
    ...plan,
    goal: [
      ['items.herb', '>=', 1],
      ['quest.herbsPicked', '>=', 1],
    ],
  });
  assert.equal(success.status, 'success');
  assert.equal(success.tick, 1);
  const repeated = mission({ ...plan, goal: [['items.herb', '>=', 2]] });
  assert.equal(repeated.status, 'timeout');
  assert.equal(repeated.missing[0].actual, 1);
  assert.equal(globalThis.document, undefined);
  let closed;
  withAdventure(text, 99173, (g) => {
    closed = g;
  });
  assert.throws(() => closed.advance(), /Closed/);
});
test('拒绝篡改、虚构指令、越界时间、失配的松键和未定义条件', () => {
  for (const input of [
    { tick: 1, x: 7 },
    { tick: 2, down: ['god'] },
    { tick: 1, axis: [2, 0] },
    { tick: 1, up: ['j'] },
    { tick: 3 },
  ]) {
    assert.throws(() => validatePlan({ ticks: 2, inputs: [input] }));
  }
  assert.throws(() => validatePlan({ ticks: 5, goal: [['quest.stage', '+=', 3]] }));
  assert.throws(() =>
    validatePlan({
      ticks: 5,
      inputs: [
        { tick: 1, down: ['j'] },
        { tick: 2, down: ['j'] },
      ],
    }),
  );
});
test('首差精确到参与者与嵌套字段，检查出生、缺步及结算', () => {
  const a = mission({ ticks: 6, inputs: [{ tick: 2, axis: [1, 0] }] });
  const b = structuredClone(a);
  assert.equal(firstDivergence(a, b), null);
  b.frames[4].actors.hero.hp = 2;
  b.frames[3].actors.hero.cooldowns.fire = 9;
  assert.deepEqual(firstDivergence(a, b), {
    tick: 3,
    actor: 'hero',
    field: 'cooldowns.fire',
    game: 0,
    simulation: 9,
  });
  const id = Object.keys(a.frames[1].actors).find((k) => k.startsWith('monster/'));
  delete b.frames[1].actors[id];
  assert.equal(firstDivergence(a, b).actor, id);
  assert.equal(firstDivergence(a, { ...a, frames: a.frames.slice(0, 2) }).tick, 2);
  assert.equal(firstDivergence(a, { ...a, status: 'timeout' }).field, 'status');
});
test('撞墙和静止等待分开诊断，观察器不改变结果', () => {
  const spec = {
    seconds: 3,
    units: [
      { team: 'a', type: 'hero', at: [8, 160], input: [[1, -1, 0]] },
      { team: 'b', type: 'goblin', at: [240, 160], ai: 'dummy' },
    ],
  };
  const { result, diagnosis } = sim.run(spec, { diagnose: true });
  assert.equal(diagnosis.cause, 'stuck');
  assert.deepEqual(sim.run(spec).result, result);
  assert.equal(fight({ ai: 'dummy' }, 3).diagnosis.cause, 'no-contact');
});
test('真实地图与两种桥态共用种子和编队，每场都能载入既有回放', () => {
  const plan = {
    seconds: 2,
    maps: ['world', 'valley', 'valley-broken', 'dungeon', 'studio-finale'],
    seeds: [0, 7],
  };
  const report = sweep(plan, readSave(text), (_, replay) => decode(replay));
  assert.equal(report.rows.length, 10);
  assert.ok(report.rows.every((row) => row.result.ticks <= 120));
  assert.throws(() => sweep({ ...plan, maps: ['bad'] }));
  assert.throws(() => sweep({ ...plan, seeds: [1, 1] }));
});
test('条件满足才发送操作，等待期间保留原有输入间距，时限内未满足能定位', () => {
  const p = {
    ticks: 30,
    inputs: [
      { tick: 1, axis: [1, 0] },
      { tick: 2, when: [['hero.x', '>=', 2300]], axis: [0, 0], down: ['j'] },
      { tick: 4, up: ['j'] },
    ],
  };
  const a = mission(p);
  assert.ok(a.executed[1].tick > 2);
  assert.equal(a.executed[2].tick - a.executed[1].tick, 2);
  const b = mission({ ...p, ticks: 4 });
  assert.equal(b.status, 'timeout');
  assert.equal(b.waitingFor[0].field, 'hero.x');
  assert.equal(b.executed.length, 1);
});
test('归因到实际致命者和受害者，静止落败不能报卡死', () => {
  const { result, diagnosis } = sim.run(
    {
      seconds: 6,
      units: [
        {
          type: 'hero',
          team: 'a',
          ai: 'dummy',
          saved: { ...saved, player: { ...saved.player, hp: 1 } },
          at: [200, 160],
        },
        { type: 'wolf_king', team: 'b', at: [220, 160] },
      ],
    },
    { diagnose: true },
  );
  assert.equal(result.winner, 'b');
  assert.equal(diagnosis.stalls.length, 0);
  assert.deepEqual(diagnosis.deaths, [{ tick: result.ticks, actor: 1, target: 0 }]);
});

test('法杖动作由遗物与当前法术共同决定，回放跳帧和技能结束不会串招',()=>{
  for(const [id,magic] of [['fire','fire'],['frost','ice']]){
    for(const equipped of [false,true]){
      const {replay}=fight({level:5,skillSlots:['fire','frost','dodge'],gear:{relics:equipped?['staff']:[]},input:[[1,0,0,id]]});
      const reader=decode(replay);
      const release=replay.events.find(e=>e.kind==='release'&&e.actor===0);
      assert.ok(release);
      const at=t=>reader.seek(t)[0].starStaff??null;
      assert.equal(at(release.tick),equipped?magic:null);
      assert.equal(at(25),null);
      assert.equal(at(2),equipped?magic:null);
      assert.equal(at(0),null);
    }
  }
});
