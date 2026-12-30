import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { createArena } from '../../scripts/simulation/arena.mjs';
import { data, world } from '../../scripts/simulation/rules.mjs';
import { creatureDuels } from '../../scripts/art-factory/duels.mjs';
import { checkBossDuel, validateDuelCase } from '../../scripts/art-factory/boss-duels.mjs';
import { decode } from '../../tools/replay/decoder.mjs';

const simulator = createSimulator();
function battle(kind, duelCase) {
  const item = {kind, duelCase, simulationType:kind};
  const { duel } = creatureDuels(simulator,item);
  const { seek } = decode(duel);
  const impacts = duel.events.filter(e => e.kind==='hit' && e.actor===1 && e.target===0);
  const reject = (mutate, pattern) => {
    const copy = structuredClone(duel);
    mutate(copy);
    assert.throws(() => checkBossDuel(copy,item), pattern);
  };
  return { duel, seek, impacts, reject };
}

test('named encounters reject ambiguous movement, different bosses and unrecognised moves', () => {
  const item = {kind:'stone_guardian',duelCase:'slam'};
  for(const changes of [
    {duelAfterLock:[[2,0,1],[32,0,0]]}, {duelOffset:[-17,0]}, {duelCase:null},
    {duelCase:'summon'}, {kind:'goblin_king'}, {kind:'toString'}, {kind:['stone_guardian']},
  ]) assert.throws(() => validateDuelCase({...item,...changes}), /Invalid duelCase/);
  const {duel} = creatureDuels(simulator,{kind:'stone_guardian',simulationType:'stone_guardian',duelOffset:[-22,0]});
  assert.equal(duel.map.name,'open');
  assert.equal(decode(duel).seek(0)[0].x,214);
});

test('265 the same real hit window tests both sides of the inclusive ring boundary', () => {
  for (const [duelCase, distance] of [['slam',17],['ring',18]]) {
    const {duel, seek, impacts} = battle('stone_guardian',duelCase);
    const [p,m] = seek(0);
    assert.equal(Math.hypot(p.x-m.x,p.y-m.y),distance);
    const {tick,value} = impacts[0];
    assert.deepEqual([tick,value],[79,15]);
    assert.equal(seek(tick-1)[0].hp-seek(tick)[0].hp,15);
    assert.throws(()=>checkBossDuel(duel,{kind:'stone_guardian',duelCase:distance===18?'slam':'ring'}),
      /Wrong stone lock/);
  }
});

test('267 one native three-phase fight proves all four moves, including actual joins and both volleys', () => {
  const {duel,seek,impacts,reject} = battle('goblin_king','phases');
  const byKind = kind => duel.events.filter(e=>e.actor===1 && e.kind===kind);
  assert.deepEqual([...new Set(byKind('summon').map(e=>seek(e.tick)[1].bossPhase))],[2,3]);
  const launch = byKind('launch');
  for (const [phase,count] of [[2,8],[3,12]]) {
    const {tick} = launch.find(e=>seek(e.tick)[1].bossPhase===phase);
    assert.equal(launch.filter(e=>e.tick===tick).length,count);
    assert.equal(seek(tick-1)[1].bossMove,'volley');
    assert.equal(seek(tick)[1].wildReaction,'volley_attack');
  }
  assert.ok(impacts.some(e=>seek(e.tick)[1].bossSlamT>0));
  const charge = impacts.find(e=>e.value===14 && seek(e.tick)[1].bossChargeT>0);
  assert.ok(charge);
  let stop = charge.tick;
  while (stop<duel.result.ticks && seek(stop)[1].bossChargeT>0) stop++;
  assert.equal(seek(stop)[1].wildReaction,'charge_stop');
  reject(r=>r.events.forEach(e=>{ if(e.actor===1&&e.kind==='hit')e.actor=2; }), /No hit in duel/);
  for(const kind of ['launch','summon']){
    reject(r=>{r.events=r.events.filter(e=>e.kind!==kind)},/Unverified reinforcements/);
  }
});

test('268 and 270 imitate the actual equipped weapon. Echo is unique and never attacks', () => {
  for (const [move,stance] of [['sword','剑'],['staff','棍'],['bow','弓'],['fist','拳']]) {
    const puppet=battle('faceless_puppet',move);
    assert.equal(puppet.seek(0)[1].imitation,stance);
    assert.equal(puppet.seek(61)[1].fieldBoss,'faceless_puppet');
    assert.equal(puppet.impacts[0].value,15);
    const echoes=puppet.duel.events.filter(e=>e.kind==='echo');
    assert.deepEqual(echoes.map(e=>[e.tick,e.actor,e.target]),[[67,1,2]]);
    assert.equal(puppet.seek(66).length,2);
    const copy=puppet.seek(67)[2];
    assert.deepEqual([copy.x,copy.y,copy.hp,copy.echo,copy.fieldBoss],[180,120,1,true,undefined]);
    assert.equal(puppet.duel.events.some(e=>e.actor===2 && e.kind==='hit'),false);
    puppet.reject(r=>{r.events=r.events.filter(e=>e.kind!=='echo')},/Missing paper double/);
    const first=battle('unfinished_self',move);
    const late=battle('unfinished_self','phase2_'+move);
    for (const [index,trial] of [first,late].entries()) {
      const [hero,boss] = trial.seek(0);
      assert.equal(data.imitationStance(hero.weapon),stance);
      assert.equal(boss.imitation,stance);
      const impact=trial.impacts.find(e=>trial.seek(e.tick)[1].bossPhase===index+1);
      assert.equal(impact.value,20);
      assert.equal(data.fieldZones(boss.fieldBoss,trial.seek(impact.tick)[1]).length,1+index);
    }
    assert.throws(()=>checkBossDuel(first.duel,{kind:'unfinished_self',duelCase:'phase2_'+move}),
      /Missing second phase hit/);
  }
});

test('269 uses the original shrinking hole and a real rewrite interruption before another strike', () => {
  const normal=battle('chroma_devourer','ring');
  const late=battle('chroma_devourer','phase2');
  const stopped=battle('chroma_devourer','stagger');
  for(const [trial,phase,inner,outer] of [[normal,1,26,60],[late,2,16,84]]) {
    const event=trial.impacts.find(e=>trial.seek(e.tick)[1].bossPhase===phase);
    const [zone]=data.fieldZones('chroma_devourer',trial.seek(event.tick)[1]);
    assert.deepEqual([event.value,zone.inner,zone.outer],[19,inner,outer]);
  }
  assert.equal(stopped.seek(5)[1].wildReaction,'stagger');
  assert.equal(stopped.impacts[0].tick,415);
  assert.throws(()=>checkBossDuel(normal.duel,{kind:'chroma_devourer',duelCase:'stagger'}),
    /Missing rewrite opening/);
  normal.reject(r=>r.frames.slice(10).forEach(f=>f.clock--),/Wrong encounter clock/);
});

test('studio simulation reuses native walkability. The real puppet dismisses a living echo without a kill', () => {
  for(const key of ['gallery','deep','finale']) {
    const room=world.createAtelierRoom(key),map=createArena('studio-'+key);
    const start=data.studioChallenge(key);
    for(let y=8;y<room.height;y+=16) for(let x=8;x<room.width;x+=16)
      assert.equal(map.blocked(x,y,5),room.circleBlocked(x,y,5));
    const a={x:start.x,y:start.y}, b={...a};
    for(const [dx,dy] of [[-6,0],[0,6],[6,0],[0,-6]]) for(let i=0;i<60;i++) {
      map.move(a,dx,dy,5);
      room.moveWithCollision(b,dx,dy,5);
      assert.deepEqual(a,b);
    }
  }
  // This isolated damage test starts beyond the puppet, not at the story prompt.
  const run=at=>simulator.run({seed:13,map:'studio-gallery',seconds:12,units:[
    {type:'hero',team:'A',weapon:'hunting_bow',level:8,ai:'aggressive',at},
    {type:'faceless_puppet',team:'B',at:[224,120]},
  ]},{replay:true});
  assert.throws(()=>run([224,168]),/Illegal spawn/);
  const {result,replay}=run([260,120]);
  const dismiss=replay.events.find(e=>e.kind==='dismiss');
  assert.equal(dismiss.actor,1);
  assert.equal(dismiss.target,2);
  assert.equal(dismiss.tick,result.units[1].defeated);
  assert.equal(result.units[0].kills,1);
  assert.equal(result.units[2].hp,0);
  assert.equal(result.winner,'A');
  assert.throws(()=>checkBossDuel(replay,{kind:'faceless_puppet',duelCase:'bow'}), /Wrong studio encounter/);
  const ordinary=run([144,120]).replay;
  assert.equal(ordinary.events.filter(e=>e.kind==='echo').length,1);
  assert.equal(ordinary.events.filter(e=>e.kind==='dismiss').length,0);
  assert.ok(ordinary.events.some(e=>e.kind==='death'&&e.target===2));
});
