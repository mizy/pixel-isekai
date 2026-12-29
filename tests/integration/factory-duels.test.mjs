import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { creatureDuels, checkShardPair } from '../../scripts/art-factory/duels.mjs';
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
