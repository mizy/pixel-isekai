import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { data } from '../../scripts/simulation/rules.mjs';
import { assemble, json } from '../../scripts/art-factory/build.mjs';
import { creatureDuels, checkShardPair, checkWingPair, checkRingPair } from '../../scripts/art-factory/duels.mjs';
import { drill } from '../../.agents/skills/pixel-art-factory/preview/cues.mjs';
import { decode } from '../../tools/replay/decoder.mjs';

test('245 两个真实对局同锁向，静止全程安全，侧移只吃首轮一枚石片',()=>{
  const sim=createSimulator(),kind='ruin_acolyte';
  for(const duelOffset of [undefined,[-36,0],[0,84],[36,0]]){
    const {center,duel}=creatureDuels(sim,{kind,simulationType:kind,duelOffset});
    const shards=center.frames[58].shots;
    assert.equal(Math.hypot(shards[0][0]-shards[1][0],shards[0][1]-shards[1][1]),38);
    assert.equal(Math.hypot(shards[0][4],shards[0][5]),72);
    assert.equal(center.events.some(e=>e.kind==='hit'),false);
    const hits=duel.events.filter(e=>e.kind==='hit');
    assert.deepEqual(hits.map(e=>e.value),[8]);
    const reader=decode(duel),a=reader.seek(0)[0],b=reader.seek(34)[0];
    assert.ok(Math.abs(Math.hypot(a.x-b.x,a.y-b.y)-19.2)<.01);
    assert.throws(()=>checkShardPair(center,center),/No hit in duel/);
    assert.throws(()=>checkShardPair(duel,duel),/Unsafe acolyte center/);
    const bad=structuredClone(duel);
    bad.frames[58].shots.pop();
    assert.throws(()=>checkShardPair(center,bad),/trajectories differ/);
    if(!duelOffset)console.log('245',a.x,a.y,b.x,b.y,hits[0]);
  }
  const bat=creatureDuels(sim,{kind:'cave_bat',simulationType:'cave_bat'});
  assert.equal(bat.center,undefined);
  assert.ok(bat.duel.events.some(e=>e.kind==='hit'));
});

test('248 墨蛾锁后贴近并横移，静止中线安全，只有原生首击扣血', () => {
  const sim = createSimulator(),
    kind = 'ink_moth';
  for (const duelOffset of [undefined, [0, 12], [26, 0], [0, -18], [-36, 0], [60, 60]]) {
    const { center, duel } = creatureDuels(sim, { kind, simulationType: kind, duelOffset });
    assert.ok(center, 'missing stationary control');
    const lock = center.events.find((e) => e.kind === 'lock');
    const control = decode(center),
      moved = decode(duel);
    assert.equal(center.hz, 60);
    assert.equal(center.frames.length, 301);
    assert.equal(
      center.events.some((e) => e.kind === 'hit'),
      false,
    );
    const [hero, moth] = control.seek(lock.tick);
    const [advance, side, release] = duel.events.filter((e) => e.kind === 'move');
    assert.ok(advance.tick > lock.tick);
    assert.ok(side.tick > advance.tick && release.tick > side.tick);
    assert.deepEqual(release.value, [0, 0]);
    const hits = duel.events.filter((e) => e.kind === 'hit');
    const impact = lock.tick + 54;
    assert.deepEqual(hits, [{ tick: impact, kind: 'hit', actor: 1, target: 0, value: 6 }]);
    assert.ok(release.tick < impact);
    const a = moved.seek(side.tick - 1)[0],
      b = moved.seek(impact - 1)[0];
    const zone = data.wildZone(kind, moth);
    assert.equal(zone.shape, 'wings');
    assert.equal(data.wildContact(zone, hero), false);
    assert.equal(data.wildContact(zone, a), false);
    assert.ok(Math.abs(Math.hypot(a.x - moth.x, a.y - moth.y) - 5) < 0.41);
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - 16) < 1e-6);
    assert.ok(Math.abs((a.x - moth.x) * (b.x - a.x) + (a.y - moth.y) * (b.y - a.y)) < 1e-6);
    assert.ok(data.wildContact(zone, b));
    assert.equal(moved.seek(impact)[0].hp, hero.hp - 6);
    assert.equal(control.seek(300)[0].hp, hero.hp);
    if (!duelOffset) {
      console.log('248', hero.x, hero.y, a.x, a.y, b.x, b.y, hits[0]);
      assert.deepEqual(sim.run(duel.spec, { replay: true }).replay, duel);
      assert.deepEqual(sim.run(center.spec, { replay: true }).replay, center);
    }
  }
});

test('248 单纯横移、贴中线、假命中、错时或转锁不能作为侧翼命中证据', () => {
  const sim = createSimulator(),
    kind = 'ink_moth';
  const { center, duel } = creatureDuels(sim, { kind, simulationType: kind });
  const replay = (input) => {
    const spec = structuredClone(center.spec);
    spec.units[0].input = input;
    return sim.run(spec, { replay: true }).replay;
  };
  // Spawn separation exceeds the disk radius. Closing in only and
  // strafing only must both miss; the combined input must hit.
  const [advance, side, release] = duel.spec.units[0].input;
  for (const miss of [center, replay([side, release]), replay([advance, [side[0], 0, 0]])]) {
    assert.equal(
      miss.events.some((e) => e.kind === 'hit'),
      false,
    );
    assert.throws(() => checkWingPair(center, miss), /No hit in duel ink_moth/);
  }
  assert.throws(() => checkWingPair(duel, duel), /Unsafe ink_moth center/);
  const invalid = (change, expected) => {
    const bad = structuredClone(duel);
    change(bad);
    assert.throws(() => checkWingPair(center, bad), expected);
  };
  invalid((r) => r.events.find((e) => e.kind === 'hit').value++, /No hit in duel/);
  invalid((r) => r.events.find((e) => e.kind === 'hit').tick++, /No hit in duel/);
  invalid((r) => r.events.find((e) => e.kind === 'lock').tick++, /Mismatched paired/);
  invalid((r) => (r.events.find((e) => e.kind === 'move').tick = 1), /post-lock/);
  invalid((r) => r.frames.slice(20).forEach((f) => f.clock--), /wing clock/);
  invalid((r) => r.frames[24].changes.push([1, r.keys.indexOf('targetX'), 230]), /wing lock/);
  assert.doesNotThrow(() =>
    checkWingPair(JSON.parse(JSON.stringify(center)), JSON.parse(JSON.stringify(duel))),
  );
});

test('253 沙漏锁在主角脚下，静止安全，锁后走入沙环在首击扣八点', () => {
  const sim = createSimulator(),
    kind = 'hourglass';
  for (const duelOffset of [undefined, [-22, 0], [0, 22], [36, 48], [0, -84]]) {
    const { center, duel } = creatureDuels(sim, { kind, simulationType: kind, duelOffset });
    assert.ok(center, 'missing stationary control');
    const lock = center.events.find((e) => e.kind === 'lock');
    const control = decode(center),
      moved = decode(duel);
    const [hero, sand] = control.seek(lock.tick);
    const zone = data.wildZone(kind, sand);
    assert.deepEqual(zone, { shape: 'ring', x: hero.x, y: hero.y, inner: 10, radius: 24 });
    assert.equal(center.hz, 60);
    assert.equal(center.frames.length, 301);
    assert.equal(
      center.events.some((e) => e.kind === 'hit'),
      false,
    );
    const [move, stop] = duel.events.filter((e) => e.kind === 'move');
    const impact = lock.tick + 72;
    assert.ok(move.tick > lock.tick && stop.tick < impact);
    const [feet] = moved.seek(impact - 1);
    assert.ok(Math.abs(Math.hypot(feet.x - hero.x, feet.y - hero.y) - 16.8) < 1e-6);
    assert.ok(data.wildContact(zone, feet));
    assert.deepEqual(
      duel.events.filter((e) => e.kind === 'hit'),
      [{ tick: impact, kind: 'hit', actor: 1, target: 0, value: 8 }],
    );
    assert.equal(control.seek(300)[0].hp, hero.hp);
    assert.equal(feet.hp, hero.hp);
    assert.equal(moved.seek(impact)[0].hp, hero.hp - 8);
    if (duelOffset?.[0] === -22) {
      assert.equal(impact, 73);
      assert.deepEqual(sim.run(center.spec, { replay: true }).replay, center);
      assert.deepEqual(sim.run(duel.spec, { replay: true }).replay, duel);
    }
  }
});

test('253 自定义摇杆相对实际首次锁定，短停在孔内或越过外沿均拒收', () => {
  const sim = createSimulator();
  const kind = 'hourglass';
  const run = (ticks, duelOffset = [-22, 0]) =>
    creatureDuels(sim, {
      kind,
      simulationType: kind,
      duelOffset,
      duelAfterLock: [
        [4, 0, 1],
        [4 + ticks, 0, 0],
      ],
    });
  for (const ticks of [12, 31]) {
    assert.throws(() => run(ticks), /No hit in duel hourglass/);
  }
  for (const ticks of [13, 21, 30]) {
    const { center, duel } = run(ticks, [-84, 0]);
    const lock = center.events.find((e) => e.kind === 'lock');
    assert.ok(lock.tick > 25);
    assert.deepEqual(duel.spec.units[0].input, [
      [lock.tick + 4, 0, 1],
      [lock.tick + 4 + ticks, 0, 0],
    ]);
    const d = decode(duel);
    const [hero] = d.seek(lock.tick),
      [feet] = d.seek(lock.tick + 71);
    assert.ok(Math.abs(feet.y - hero.y - 0.8 * ticks) < 1e-6);
    assert.equal(feet.x, hero.x);
    assert.equal(d.seek(lock.tick + 72)[0].hp, hero.hp - 8);
  }
  assert.throws(() => run(21, [120, 120]), /No hit in duel hourglass/);
});

test('253 不接收后续轮补命中、伪造事件、移走的锁点或不一致的战斗时钟', () => {
  const sim = createSimulator(),
    kind = 'hourglass';
  const { center, duel } = creatureDuels(sim, { kind, simulationType: kind, duelOffset: [-22, 0] });
  assert.throws(() => checkRingPair(center, center), /No hit in duel hourglass/);
  assert.throws(() => checkRingPair(duel, duel), /Unsafe hourglass center/);
  const second = center.events.filter((e) => e.kind === 'lock')[1].tick;
  const spec = structuredClone(center.spec);
  spec.units[0].input = [
    [second + 4, 0, 1],
    [second + 25, 0, 0],
  ];
  const later = sim.run(spec, { replay: true }).replay;
  assert.equal(later.events.find((e) => e.kind === 'hit').tick, second + 72);
  assert.throws(() => checkRingPair(center, later), /No hit in duel hourglass/);
  const invalid = (edit, expected) => {
    const bad = structuredClone(duel);
    edit(bad);
    assert.throws(() => checkRingPair(center, bad), expected);
  };
  invalid((r) => r.events.find((e) => e.kind === 'hit').value++, /No hit in duel/);
  invalid((r) => (r.events.find((e) => e.kind === 'move').tick = 1), /post-lock/);
  invalid((r) => r.frames[28].changes.push([1, r.keys.indexOf('targetY'), 170]), /hourglass lock/);
  invalid((r) => r.frames.slice(56).forEach((f) => f.clock--), /hourglass clock/);
  assert.doesNotThrow(() =>
    checkRingPair(JSON.parse(JSON.stringify(center)), JSON.parse(JSON.stringify(duel))),
  );
});

test('配方仅接受已支持的安全区怪物及严格递增、以松手结束的锁后输入', async (t) => {
  const work = mkdtempSync(join(process.cwd(), '.art-test-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const sim = createSimulator(),
    kind = 'hourglass',
    input = [
      [4, 0, -1],
      [25, 0, 0],
    ];
  const row = { id: kind, type: 'creature', form: 'bat', kind, duelOffset: [-22, 0], duelAfterLock: input };
  const file = join(work, 'spec.json');
  json(file, { version: 1, items: [row] });
  const [item] = await assemble(file, work);
  assert.deepEqual(JSON.parse(readFileSync(join(work, 'library.json'))).items[0].duelAfterLock, input);
  const { duel } = creatureDuels(sim, item);
  assert.deepEqual(duel.spec.units[0].input, [
    [5, 0, -1],
    [26, 0, 0],
  ]);
  assert.deepEqual(item.duelAfterLock, input);
  const stop = [2, 0, 0];
  const start = [1, 0, 1];
  const run = (duelAfterLock) => creatureDuels(sim, { ...item, duelAfterLock });
  for (const bad of [
    null, [], [start], [[1, 0, 0], stop], [start, [2, 1, 0]],
    [[0, 1, 0], stop], [[0.5, 1, 0], stop], [[2, 0, 1], stop], [[3, 1, 0], stop],
    [[1, 0, 1.1], stop], [[1, 0, NaN], stop], [[1, 0, 1, 'damage'], stop],
  ]) {
    assert.throws(() => run(bad), /Invalid duelAfterLock/);
  }
  assert.throws(() => run([start, [301, 0, 0]]), /outside duel clock/);
  for (const other of ['cave_bat', undefined]) {
    const recipe = join(work, 'bad-' + other + '.json');
    json(recipe, { version: 1, items: [{ ...row, id: 'unsupported-' + other, kind: other }] });
    await assert.rejects(assemble(recipe, work), /Invalid duelAfterLock/);
  }
});

test('245 和 248 可改走相反一侧，原静止场及首次锁定保持一致', () => {
  const sim = createSimulator();
  for (const [kind, duelAfterLock] of [
    ['ruin_acolyte', [[9, 0, -1], [33, 0, 0]]],
    ['ink_moth', [[4, 1, 0], [20, 0, -1], [40, 0, 0]]],
  ]) {
    const item = { kind, simulationType: kind };
    const original = creatureDuels(sim, item);
    const { center, duel } = creatureDuels(sim, { ...item, duelAfterLock });
    assert.deepEqual(center, original.center);
    const first = (r) => r.events.find((e) => e.kind === 'hit');
    assert.deepEqual(first(duel), first(original.duel));
    const feet = (r) => decode(r).seek(first(r).tick - 1)[0];
    assert.ok(feet(duel).y < 150 && feet(original.duel).y > 150);
  }
});

test('铁剑月弧只复用仿真实际命中时刻，远距离挥空没有接触', () => {
  const sim = createSimulator();
  function run(x) {
    const units = [
      { type: 'hero', team: 'blue', at: [150, 160], weapon: 'iron_sword',
        input: [[1, 0, 0, 'attack'], [27, 0, 0, 'attack'], [56, 0, 0, 'attack']] },
      { type: 'hero', team: 'red', level: 10, ai: 'dummy', at: [x, 160] },
    ];
    const { replay } = sim.run({ seconds: 2, seed: 7, map: 'open', units }, { replay: true });
    const reader = decode(replay);
    assert.equal(replay.events.filter(e => e.kind === 'swing').length, 3);
    return replay.events.filter(e => e.kind === 'hit' || e.kind === 'crit').map(e => {
      const actor = reader.seek(e.tick)[0];
      return { tick: e.tick, stage: actor.attackStage, elapsed: actor.contactAt, critical: actor.critical };
    });
  }
  const hits = run(174);
  assert.equal(hits.length, 3);
  assert.equal(drill.length, hits.length);
  for (const [i, cue] of drill.entries()) {
    assert.equal(hits[i].stage, i);
    assert.equal(hits[i].tick, cue.tick);
    assert.equal(hits[i].critical, cue.critical);
    assert.ok(Math.abs(hits[i].elapsed - cue.elapsed) < 1e-8);
  }
  assert.deepEqual(run(320), []);
});
