import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
import { preset, validateCreature } from '../../scripts/art-factory/creatures.mjs';

const { createCpuArena } = await load('memory');
const { createMonsterRoster, spawnMonster, monsterTurn } = await load('characters');
const { creaturePose } = await load('animation');
const { creatureId, FIELD_BOSSES, fieldZones } = await load('data');
const rng = { behavior: () => .5, effects: () => .5 };
const lane = { moveWithCollision(p, dx, dy) { p.x += dx; p.y += dy; } };
const base = preset('bat', 1).rig;
const names = ['slam', 'ring', 'volley', 'charge', 'fist', 'sword', 'bow', 'staff', 'phase2', 'phase2_bow'];
// A timing probe, never a registered character. Deliberately wrong fps to detect wall-clock sampling.
const extras = [...names.flatMap(name => [name + '_windup', name + '_attack']),
  'melee_attack', 'summon', 'phase_roar', 'charge_stop', 'recovery', 'stagger', 'echo']
  .map(id => ({ ...base.clips.find(c => c.id === 'attack'), id, fps: 2 }));
const full = { ...base, clips: [...base.clips, ...extras] };
const pose = (m, rig = full) => creaturePose(rig, m, 31);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' vs ' + expected);
function scene(id, range, imitation) {
  const r = createMonsterRoster(createCpuArena(8192), 2);
  const spec = FIELD_BOSSES[id];
  const m = r.attach(spawnMonster(rng, spec?.kind ?? 'goblin_king', 0, 0, spec ? 'normal' : 'boss',
    spec ? { elite: true, fieldBoss: id, imitation } : {}));
  const p = { x: range, y: 0, invulnT: 0 };
  const act = r.actions(m);
  const step = () => {
    r.advanceTimers(m, 1 / 60, 'world');
    if (r.consumeStun(m, 1 / 60)) return false;
    const turn = monsterTurn(m, p, 1 / 60, rng, () => false);
    assert.ok(act.worldTurn(turn, lane));
    return turn.hit;
  };
  return { r, m, p, act, step };
}

test('265 uses the original lock even when the target crosses 18 during windup or impact', () => {
  for (const [at, into, prefix, hits] of [[17.999, 31, 'slam', 0], [18, 17, 'ring', 0],
    [17, 30, 'slam', 1], [18, 18, 'ring', 1], [48, 54, 'ring', 1], [36, 54.001, 'ring', 0]]) {
    const { m, p, step } = scene('stone_guardian', at);
    step();
    p.x = into;
    assert.equal(pose(m).clip, prefix + '_windup');
    near(pose(m).frame, 0);
    assert.equal(pose(m, base).clip, 'windup');
    let dealt = 0;
    for (let i = 1; i <= 84; i++) {
      if (step()) { dealt++; assert.equal(i, 78); }
      if (i === 30) near(pose(m).frame, 8);
      if (i >= 60 && i < 84) {
        assert.equal(pose(m).clip, prefix + '_attack');
        assert.equal(pose(m, base).clip, 'attack');
        near(pose(m).frame, (i - 60) * 16 / 24);
      }
    }
    assert.equal(dealt, hits);
    assert.equal(pose(m).clip, 'recovery');
    assert.equal(pose(m, base).clip, 'idle');
  }
});

test('268–270 lock the equipped stance, half-health phase and real downtime independently', () => {
  for (const boss of ['faceless_puppet', 'unfinished_self']) {
    for (const [stance, prefix] of [['拳','fist'],['棍','staff'],['剑','sword'],['弓','bow']]) {
      const { m, step, r } = scene(boss, 18, stance);
      step();
      assert.equal(pose(m).clip, prefix + '_windup');
      r.damage(m, m.maxHp / 2);
      assert.equal(pose(m).clip, prefix + '_windup');
      while (m.castT > 0) step();
      assert.equal(pose(m).clip, prefix + '_attack');
      while (m.attackT > .1) step();
      near(pose(m).frame, 12);
      while (m.attackT > 0) step();
      assert.equal(pose(m).clip, 'recovery');
      const after = Math.round(60 * FIELD_BOSSES[boss].recovery);
      for (let i = 0; i < after + 2 && !m.castT; i++) step();
      assert.ok(m.castT > 0);
      assert.equal(pose(m).clip, boss === 'faceless_puppet' ? prefix + '_windup'
        : stance === '弓' ? 'phase2_bow_windup' : 'phase2_windup');
      assert.equal(fieldZones(boss, m).length, boss === 'faceless_puppet' ? 1 : 2);
    }
  }
  const { m, step, r, act } = scene('chroma_devourer', 42, '弓');
  step();
  r.damage(m, m.maxHp / 2);
  assert.equal(pose(m).clip, 'windup');
  assert.equal(fieldZones(m.fieldBoss,m)[0].inner, 26);
  act.rewrite(.5, false);
  assert.equal(pose(m).clip, 'stagger');
  assert.equal(pose(m, base).clip, 'idle');
  assert.equal(m.castT, 0);
  for (let i = 0; i < 33; i++) assert.equal(step(), false);
  assert.equal(pose(m).clip, 'phase2_windup');
  assert.equal(fieldZones(m.fieldBoss,m)[0].inner, 16);
  while (m.castT > 0) step();
  assert.equal(pose(m).clip, 'phase2_attack');
});

test('267 telegraph, immediate melee, release and real reinforcements do not share a contact clock', () => {
  const {r, m, act} = scene('goblin_king', 0);
  const boss = act.bossActions();
  const delta = { dx: -1, dy: 0 };
  const tick = seconds => r.advanceTimers(m,seconds,'dungeon');
  assert.ok(boss.act({kind:'melee',delta,attack:{duration:.4,cooldown:1.25}}, 1/60,lane));
  assert.equal(pose(m).clip, 'melee_attack');
  near(pose(m).frame, 0);
  tick(.4);
  for (const [move, duration] of [['slam', .62], ['volley', .5], ['charge', .45]]) {
    assert.ok(boss.act({ kind:'windup', delta, move:{ bossMove: move, bossTelegraph:duration,
      bossActT:1.5, bossChargeX:-190, bossChargeY:0 } },1/60,lane));
    assert.equal(pose(m).clip, move + '_windup');
    near(pose(m).frame,0);
    boss.telegraph(duration / 2);
    near(pose(m).frame,8);
    assert.equal(pose(m,base).clip, 'windup');
    boss.telegraph(0);
    if (move==='charge') boss.startCharge(.42);
    boss.finishMove();
    assert.equal(pose(m).clip, move + '_attack');
    near(pose(m).frame, 0);
    if (move==='charge') {
      boss.charge({x:-39.9,y:0,bossChargeT:.21},true);
      near(pose(m).frame,8);
      boss.charge({x:-82,y:0,bossChargeT:-.013},false);
      boss.recover(1);
      assert.equal(pose(m).clip,'charge_stop');
    }
    tick(.5);
  }
  boss.shift(2);boss.resetPhase(1,2);
  assert.equal(pose(m).clip,'summon');
  boss.shift(3);boss.resetPhase(1,0);
  assert.equal(pose(m).clip,'phase_roar');
  act.rewrite(.9,true);
  assert.equal(pose(m).clip,'idle');
  tick(1);
  assert.equal(pose(m).clip,'idle');
  assert.ok(r.defeat(m,true));
  assert.equal(boss.resetPhase(1,2),false);
  assert.equal(m.wildReaction, undefined);
});

test('paper echo is an explicit display identity, never an extra field boss or a role guessed from a name', () => {
  const m=spawnMonster(rng,'goblin',0,0,'normal',{name:'纸影',hp:1,dmg:0,echo:true});
  assert.equal(m.fieldBoss, undefined);
  assert.equal(creatureId(m),'faceless_puppet');
  assert.equal(pose(m).clip,'echo');
  assert.equal(pose(m,base).clip,'idle');
  const normal={...m, echo:undefined};
  assert.equal(creatureId(normal),'goblin');
  assert.equal(pose(normal).clip,'idle');
});

test('factory rejects looping one-shot actions without requiring any optional clips', () => {
  validateCreature(base);
  validateCreature(full);
  for(const c of extras.filter(c=>c.id!=='echo')){
    assert.throws(()=>validateCreature({...base,clips:[...base.clips,{...c,loop:true}]}),/must not loop/);
  }
});
