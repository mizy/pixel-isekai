import { hitWindows, measureDuel, weaponDuel } from '../../scripts/simulation/weapon-trial.mjs';
import { firstDifference } from '../../scripts/simulation/evidence.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { bosses, elites, species } from '../../scripts/simulation/units.mjs';
import { maps, createArena } from '../../scripts/simulation/arena.mjs';
import { strikeTrack, motion } from '../../tools/replay/strikes.mjs';
import { world, chars, data, combat } from '../../scripts/simulation/rules.mjs';
import { decode, sampler, followView } from '../../tools/replay/decoder.mjs';

const sim = createSimulator();
const duel = (type = 'wolf_king', player = {}, monster = {}, seconds = 3) => ({
  seconds,
  seed: 1,
  units: [
    { team: 'A', type: 'hero', ai: 'dummy', at: [240, 160], ...player },
    { team: 'B', type, at: [277, 160], ...monster },
  ],
});
const play = (spec) => sim.run(spec, { replay: true }).replay;

test('同场对照只计实伤附近的活跃时间，跨边界截断，重叠命中去重，同帧受伤扣除', () => {
  assert.deepEqual(hitWindows(120, 60, [], [30]), { output: 0, safe: 0 });
  assert.deepEqual(hitWindows(120, 60, [60, 60, 70], [90]), { output: 70, safe: 30 });
  assert.deepEqual(hitWindows(120, 60, [1, 120], [120]), { output: 61, safe: 31 });
  assert.deepEqual(hitWindows(12, 60, [4], [4]), { output: 12, safe: 0 });
  assert.throws(() => hitWindows(60, 60, [61], []));
});

test('各族武器用同一满血首领和有效习惯，按真实回放核实伤害、耗时与无伤输出', () => {
  for (const weapon of ['apprentice_sword', 'traveler_spear', ...data.HUNT_WEAPONS]) {
    const spec = weaponDuel('slime_king', weapon, 1, false);
    const replay = play(spec), [hero, boss] = decode(replay).seek(0);
    assert.equal(hero.hp, chars.playerMaxHp(2, true));
    assert.equal(boss.hp, data.FIELD_BOSSES.slime_king.hp);
    assert.equal(Math.hypot(hero.x - boss.x, hero.y - boss.y), 80);
    const row = measureDuel(replay);
    assert.equal(row.dealt, boss.hp - row.remaining);
    assert.equal(row.taken, hero.hp - row.hp);
    assert.equal(row.live, replay.frames.at(-1).clock / data.SIMULATION_HZ);
    assert.ok(row.distance > 0 && row.finishers > 0);
    assert.ok(row.safe > 0 && row.safe <= row.output && row.output <= row.live);
    const pauses = replay.frames.filter((f, t) => t > 0 && f.clock === replay.frames[t - 1].clock).length;
    assert.equal(row.live, (replay.result.ticks - pauses) / data.SIMULATION_HZ);
    // The bow's arrows do not trigger melee contact freeze.
    if (data.weaponFamily(weapon) === 'bow') assert.equal(row.live, row.seconds);
    else assert.ok(row.live < row.seconds);
    assert.equal(row.hits, replay.result.units[0].hits);
  }
  const spec = weaponDuel('slime_king', 'hunting_bow', 1, true);
  assert.ok(spec.units[0].at[0] > spec.units[1].at[0]);
  assert.equal(measureDuel(play({ ...spec, seconds: 1 })).end, 'timeout');
  assert.throws(() => weaponDuel('slime_king', 'missing', 1, false));
});

test('可复算同一局，读取关键帧前后、终局与中途召唤', () => {
  const spec = duel('goblin_king', { ai: 'aggressive', weapon: 'iron_sword', level: 5 }, {}, 20);
  const replay = play(spec);
  assert.deepEqual(play(spec), replay);
  assert.deepEqual(replay.result, sim.run(spec).result);
  assert.ok(replay.events.find((e) => e.kind === 'summon'));
  const copy = JSON.parse(JSON.stringify(replay));
  const reader = decode(copy);
  const last = reader.seek(replay.result.ticks);
  assert.deepEqual(
    last.map((m) => m.hp),
    replay.result.units.map((m) => m.hp),
  );
  assert.equal(reader.seek(0).length, 2);
  const seq = decode(copy);
  const sample = [0, 59, 60, 61, 117, 120, 121].map((t) => seq.seek(t));
  for (const i of [5, 2, 6, 1, 0, 3, 4])
    assert.deepEqual(reader.seek([0, 59, 60, 61, 117, 120, 121][i]), sample[i]);
  assert.deepEqual(reader.seek(replay.result.ticks), last);
  assert.throws(() => decode({ ...copy, version: 999 }));
  assert.equal(firstDifference(copy, structuredClone(copy)), null);
  const changed = structuredClone(copy);
  changed.frames[61].changes = [];
  if (!copy.frames[61].changes.length) changed.frames[61].changes.push([0, 0, 0]);
  assert.deepEqual(firstDifference(copy, changed), { field: 'frame', tick: 61 });
  copy.frames[60].changes[0] = [0, 1, 2];
  assert.throws(() => decode(copy));
});
test('真实狼王锁点、落地、护体无敌阈值与移动闪避', () => {
  const replay = play(duel()),
    reader = decode(replay);
  const first = replay.events.find((e) => e.kind === 'hit');
  assert.equal(first.tick, 68);
  assert.equal(first.value, 16);
  assert.equal(reader.seek(67)[0].hp, chars.playerMaxHp(5, false));
  assert.equal(reader.seek(68)[1].x, 240);
  assert.equal(replay.events.filter((e) => e.kind === 'lock').length, 2);
  assert.equal(play(duel('wolf_king', { ward: 2 })).events.filter((e) => e.kind === 'lock').length, 2);
  const dodge = play(
    duel('wolf_king', {
      input: [
        [10, 0, 1],
        [37, 0, 0],
        [90, 0, -1],
        [117, 0, 0],
      ],
    }),
  );
  assert.equal(dodge.result.units[0].taken, 0);
  assert.equal(dodge.events.filter((e) => e.kind === 'lock').length, 2);
});
test('正中安全区与偏轴命中均实算，群攻不伤队友', () => {
  for (const [type, off] of [
    ['ink_moth', [260, 176]],
    ['ruin_acolyte', [240, 179]],
    ['hourglass', [240, 176]],
  ]) {
    const spec = duel(type, {}, {}, 2);
    spec.units.push(
      { team: 'A', type: 'hero', ai: 'dummy', at: off },
      { team: 'B', type: 'hero', ai: 'dummy', at: [240, 144] },
    );
    const forced = createSimulator({ selectTarget: (a, others) => (a.team === 'B' ? 0 : others[0].id) });
    const { result } = forced.run(spec);
    assert.equal(result.units[0].taken, 0, type);
    assert.ok(result.units[2].taken > 0, type);
    assert.equal(result.units[3].taken, 0, type);
  }
});
test('所有实装家族、首领、精英及居民可独立出战', () => {
  assert.deepEqual(new Set(bosses),new Set(['goblin_king','wolf_king','moon_water_demon',
    'stone_guardian','slime_king','broken_thread_knight','faceless_puppet','chroma_devourer','unfinished_self']));
  assert.deepEqual([bosses.length, elites.length, species.length], [9, 4, 22]);
  assert.ok(sim.residents.includes('npc:vera') && sim.residents.includes('npc:nico'));
  for (const type of [...bosses, ...elites, ...species, ...sim.residents]) {
    const replay = play(duel(type));
    assert.ok(replay.result.units.every((u) => Number.isFinite(u.hp + u.distance)));
    assert.equal(replay.roster[1].type, type);
    if (type.startsWith('npc:')) {
      assert.equal(replay.result.units[1].damage, 0);
      assert.ok(replay.result.units[1].distance > 0);
    } else if (!['ink_moth', 'ruin_acolyte', 'hourglass'].includes(type))
      assert.ok(replay.result.units[1].damage > 0, type);
  }
});
test('多英雄同武器、阵营、治疗、画笔与混战', () => {
  const party = duel('goblin_king', {}, {}, 6);
  party.units.push({ type: 'npc:vera', team: 'A', ai: 'healer', weapon: 'hunting_bow', at: [205, 156] });
  const result = play(party);
  assert.ok(result.result.units[2].healing > 0);
  assert.ok(
    result.events
      .filter((e) => e.kind === 'hit')
      .every((e) => result.roster[e.actor].team !== result.roster[e.target].team),
  );
  const rewrite = play(duel('wolf_king', { rewrite: 1 }, {}, 5));
  assert.ok(rewrite.events.some((e) => e.kind === 'block'));
  const ffa = play({
    ffa: true,
    seconds: 2,
    units: [
      { type: 'hero', count: 3, weapon: 'hunting_bow', hunt: { attack: 3, haste: 12, critical: 8, finisher: 30 } },
    ],
  });
  assert.equal(new Set(ffa.roster.map((u) => u.team)).size, 3);
  assert.ok(ffa.events.some((e) => e.kind === 'launch'));
});
test('真实地图与标准场地均生成合法落点，掩体后不会直接挨箭', () => {
  const region = world.prepareWorld().query();
  for (const map of maps) {
    const replay = play({ map, seconds: 1, ffa: true, units: [{ type: 'hero' }, { type: 'slime' }] });
    const arena = createArena(map, region);
    const r = decode(replay);
    for (let i = 0; i <= replay.result.ticks; i++)
      for (const actor of r.seek(i)) assert.ok(!arena.blocked(actor.x, actor.y, 4), map);
  }
  const wall = duel(
    'hero',
    { ai: 'ranged', weapon: 'hunting_bow', at: [156, 120] },
    { ai: 'dummy', at: [224, 120] },
    1,
  );
  assert.ok(sim.run(wall).result.units[1].taken > 0);
  assert.equal(sim.run({ ...wall, map: 'pillars' }).result.units[1].taken, 0);
});
test('拒绝非法配置及越权选目标，超时独立记录', () => {
  for (const spec of [
    duel('fake'),
    duel('slime', { level: -1 }),
    duel('goblin', { at: [0, 0] }),
    duel('hero', { weapon: 'fake' }),
    duel('hero', { team: 'B' }),
    duel('hero', { input: [[0, 1, 0]] }),
    duel('hero', { count: 1001 }),
  ])
    assert.throws(() => sim.run(spec));
  assert.throws(() => createSimulator({ selectTarget: (a) => a.id }).run(duel()), /Invalid strategy/);
  const { result } = sim.run(duel('hero', {}, { ai: 'dummy' }));
  assert.equal(result.reason, 'timeout');
  assert.equal(result.ticks, 3 * data.SIMULATION_HZ);
});

test('多个种子能改变暴击采样，重复种子不会受前一局影响', () => {
  const spec = duel('goblin_king', { ai: 'aggressive', weapon: 'gale_dualblade' }, { ai: 'dummy' }, 6);
  const before = play(spec);
  const damage = new Set(
    Array.from(
      { length: 20 },
      (_, seed) => play({ ...spec, seed }).events.find((e) => e.kind === 'crit' || e.kind === 'hit').value,
    ),
  );
  assert.ok(damage.size > 1);
  assert.deepEqual(play(spec), before);
});

test('拟人策略以延迟观察行动，不能取消已经开始的挥击，同种子可复现', () => {
  for (const [ai, min, max] of [
    ['novice', 24, 36],
    ['human', 14, 21],
    ['expert', 9, 13],
  ]) {
    const spec = duel('wolf_king', { ai }, {}, 8);
    const replay = play(spec);
    assert.deepEqual(replay, play(spec));
    assert.deepEqual(replay.result, sim.run(spec).result);
    const events = replay.events.filter((e) => e.actor === 0 && e.kind === 'decision');
    assert.ok(events.some((e) => e.value.action === 'evade'));
    assert.ok(events.some((e) => e.value.action === 'attack'));
    const reader = decode(replay);
    for (const e of events) {
      assert.ok(e.value.delay >= min && e.value.delay <= max);
      assert.equal(e.tick - e.value.observed, e.value.delay);
      assert.ok(reader.seek(e.tick - 1)[0].attackT <= 1 / 60 + 1e-8);
    }
    assert.equal(reader.seek(min)[0].x, 240);
    assert.equal(reader.seek(min)[0].y, 160);
  }
});

test('墙后目标不泄漏给拟人策略，不能靠全局选敌回调抢先行动', () => {
  const spec = {
    ...duel('hero', { ai: 'human', at: [155, 120] }, { at: [225, 120], ai: 'dummy' }, 1),
    map: 'pillars',
  };
  const isolated = createSimulator({
    selectTarget() {
      throw Error('omniscient target lookup');
    },
  });
  const { replay } = isolated.run(spec, { replay: true });
  assert.ok(!replay.events.some((e) => e.kind === 'target' || e.kind === 'swing'));
  assert.ok(play({ ...spec, map: 'open' }).events.some((e) => e.kind === 'target'));
  assert.throws(() => sim.run(duel('wolf_king', {}, { ai: 'human' })));
  assert.throws(() => sim.run(duel('hero', { ai: 'expert', input: [[1, 0, 1]] })));
});

test('对抗策略保持独立的观察状态，能看到副目标的威胁并在安全区反击', () => {
  const spec = duel('wolf_king', { ai: 'human' }, {}, 6);
  spec.units.push({ team: 'B', type: 'hero', ai: 'dummy', at: [259, 160] });
  const replay = play(spec);
  assert.ok(replay.events.some((e) => e.kind === 'decision' && e.target === 2 && e.value.action === 'evade'));
  const archers = play({
    ffa: true,
    seconds: 6,
    units: [
      { type: 'npc:nico', ai: 'human', weapon: 'hunting_bow' },
      { type: 'hero', ai: 'expert', weapon: 'hunting_bow' },
    ],
  });
  for (const actor of [0, 1]) assert.ok(archers.events.some((e) => e.kind === 'launch' && e.actor === actor));
});

test('震地前先出剑会错过撤离窗口，先看见预警则连续撤步脱离', () => {
  const spec = duel('slime_king', { ai: 'human', skillSlots: [] }, { at: [254, 160] }, 2);
  const committed = play(spec);
  const direct = play({ ...spec, seed: 2 });
  const first = (r) => r.events.find((e) => e.kind === 'decision').value.action;
  assert.equal(first(committed), 'attack');
  assert.equal(first(direct), 'evade');
  const hit = committed.events.find((e) => e.kind === 'hit' && e.target === 0);
  assert.ok(hit);
  const [actor, boss] = decode(direct).seek(hit.tick);
  assert.ok(Math.hypot(actor.x - boss.x, actor.y - boss.y) > 36);
  assert.equal(direct.result.units[0].taken, 0);
});

test('慢放只插值连续移动，跳转和逐帧保留原始伤害、召唤和死亡时点', () => {
  const frames = [
    [{ x: 2, y: 5, hp: 5 }],
    [
      { x: 4, y: 6, hp: 2 },
      { x: 0, y: 0, hp: 8 },
    ],
    [
      { x: 6, y: 6, hp: 0 },
      { x: 90, y: 50, hp: 8 },
    ],
  ];
  const sample = sampler({ seek: (i) => frames[i] });
  assert.deepEqual(sample(0.5), [{ x: 3, y: 5.5, hp: 5 }]);
  assert.deepEqual(sample(1.5), frames[1]);
  assert.deepEqual(sample(2), frames[2]);
  assert.deepEqual(sample(0), [{ x: 2, y: 5, hp: 5 }]);
  assert.deepEqual(sample(1), frames[1]);
});

test('跟随镜头平滑缩放，按时间推进，直接跳转立即定位', () => {
  const a = { x: 0, y: 0, scale: 1 },
    b = { x: 100, y: 10, scale: 2 };
  const mid = followView(a, b, 16);
  assert.ok(mid.x > 0 && mid.x < 20 && mid.scale > 1 && mid.scale < 1.1);
  assert.ok(Math.abs(followView(mid, b, 16).x - followView(a, b, 32).x) < 1e-8);
  assert.deepEqual(followView(a, b, 0), b);
});

test('五类武器依照真实出招时间播放，挥空不产生火花，跳转重放不累积受击位移', () => {
  for (const weapon of ['iron_sword', 'traveler_spear', 'oak_staff', 'boxing_gloves', 'hunting_bow']) {
    const r = play(duel('goblin_king', { ai: 'aggressive', weapon }, { ai: 'dummy' }, 5));
    const reader = decode(r);
    const sample = strikeTrack(r, reader.fork(), combat.targetCenterY);
    const def = data.WEAPON_BY_ID[weapon];
    const swing = r.events.find((e) => e.kind === 'swing');
    const start = reader.seek(swing.tick);
    const move = sample(swing.tick, start).attacks.get(0);
    const t = move.contact,
      stage = data.weaponStage(def, move.stage);
    const pose = motion(move, t, def, stage);
    assert.equal(pose.age, 0);
    assert.equal(pose.tip, 1);
    assert.equal(pose.rotation, 0);
    const hit = r.events.find((e) => e.kind === 'hit' || e.kind === 'crit');
    assert.ok(hit, weapon);
    assert.equal(sample(hit.tick - 0.1, reader.seek(hit.tick - 1)).hits.length, 0);
    const actual = sample(hit.tick, reader.seek(hit.tick));
    assert.equal(actual.hits[0].age, 0);
    assert.equal(actual.hits[0].target, hit.target);
    sample(0, reader.seek(0));
    assert.deepEqual(sample(hit.tick, reader.seek(hit.tick)), actual);
    const miss = strikeTrack({ ...r, events: [swing] }, reader.fork(), combat.targetCenterY);
    assert.equal(miss(t, reader.seek(t)).hits.length, 0);
  }
});

test('哥布林王普攻与落锤独立结算，闪光和震动只跟随实伤', () => {
  const replay = play(duel('goblin_king', { at: [235, 160] }, { at: [260, 160] }, 4));
  const { seek } = decode(replay);
  const events = (kind) => replay.events.filter((e) => e.kind === kind);
  const hits = events('hit').map((e) => e.tick);
  assert.deepEqual(hits, [1, 76, 122, 151, 194, 226]);
  assert.deepEqual(events('shake').map((e) => e.tick), hits);
  assert.deepEqual(events('arc').map((e) => e.tick), hits);
  assert.deepEqual(events('shake').map((e) => e.value.magnitude), hits.map(t=>seek(t)[1].bossSlamT>0?3:1.95));
  for (const tick of [122, 194]) {
    const before = seek(tick-1);
    const after = seek(tick);
    assert.equal(before[1].bossMove, 'slam');
    assert.equal(after[1].bossMove, null);
    assert.equal(after[1].bossSlamT, 0.25);
    assert.equal(before[0].hp-after[0].hp, 15);
    assert.equal(seek(tick+16)[1].bossSlamT, 0);
  }
});

test('猎装的实例强化在仿真中同样可用，拒绝虚构的等级或无实例强化',()=>{
  const weapon='boxing_gloves',hunt={attack:2,haste:0,critical:0,finisher:0};
  const run=refine=>play(duel('slime',{weapon,hunt,refine,ai:'aggressive'}));
  assert.doesNotThrow(()=>run(2));
  for(const n of [3,-1,1.5])assert.throws(()=>run(n),/Invalid hunt weapon/);
  assert.throws(()=>play(duel('slime',{weapon,refine:1})),/Invalid hunt weapon/);
});

test('画偶与终战用敌方主角的开战武器确定临摹，无英雄则回退基础剑',()=>{
  for(const type of ['faceless_puppet','unfinished_self']){
    for(const [weapon,stance] of [['boxing_gloves','拳'],['oak_staff','棍'],['hunting_bow','弓'],['traveler_spear','剑']]){
      const spec=duel(type,{weapon});
      spec.units.reverse();
      assert.equal(play(spec).roster[0].imitation,stance);
    }
    assert.equal(play(duel(type,{type:'goblin',ai:'native'})).roster[1].imitation,'剑');
  }
});

test('画笔在同场实战中交换屏障和定身时长，回放跳转保持结算',()=>{
  for(const [tone,shield,stun] of [['neutral',4.4,2.6],['shelter',5.6,2],['bind',3.2,3.2]]){
    const replay=play(duel('bristle_boar',{rewrite:1,gear:{tone}}));
    const reader=decode(replay);
    const [a,b]=reader.seek(9);
    assert.ok(Math.abs(a.barrierT-(shield-4/60))<1e-6);
    assert.ok(Math.abs(b.stunT-(stun-5/60))<1e-6);
    reader.seek(0);
    assert.deepEqual(reader.seek(9),[a,b]);
  }
  assert.throws(()=>play(duel('bristle_boar',{rewrite:1,gear:{tone:'unbounded'}})),/Invalid brush tone/);
});

test('hero and NPC reject incompatible bow slots and underlevel brush choices',()=>{
  for(const type of ['hero','npc:nico']){
    const player={type,level:3,brush:true,weapon:'hunting_bow',hunt:{attack:2,haste:0,critical:0,finisher:0}};
    for(const id of ['crescent','jump_slash'])
      assert.throws(()=>play(duel('wolf_king',{...player,skillSlots:['parry','dodge',id]})),/locked skill slots/);
    assert.throws(()=>play(duel('wolf_king',{...player,gear:{tone:'bind'}})),/Locked brush tone/);
    assert.ok(play(duel('wolf_king',{...player,gear:{tone:'shelter'},skillSlots:['parry','dodge','fire']})));
  }
});

test('近敌时启发式 AI 真实施放冰环，低等级拒绝，前摇结束才有伤害', () => {
  const fight = level => play(duel('goblin', {level, ai:'human',skillSlots:['frost','fire','dodge']}, {at:[270,160]}, 2));
  assert.throws(()=>fight(2),/locked skill slots/);
  const {events} = fight(3);
  const cast = events.find(e=>e.kind==='skill' && e.value==='frost');
  const release = events.find(e=>e.kind==='release' && e.value==='frost');
  assert.equal(release.tick-cast.tick, Math.ceil(data.ACTIVE_SKILL_BY_ID.frost.windup * data.SIMULATION_HZ));
  assert.ok(events.some(e=>e.kind==='hit' && e.actor===0 && e.tick===release.tick && e.value===5));
});
