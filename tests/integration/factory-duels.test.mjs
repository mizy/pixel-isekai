import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { data } from '../../scripts/simulation/rules.mjs';
import { creatureDuels, checkShardPair, checkWingPair } from '../../scripts/art-factory/duels.mjs';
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
