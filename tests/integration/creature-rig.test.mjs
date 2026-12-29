import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
import { preset, validateCreature } from '../../scripts/art-factory/creatures.mjs';
const { sampleCreature, creaturePose } = await load('animation');
const { WILD } = await load('data');
const make = () => preset('scorpion', WILD.cave_scorpion.windup).rig;

test('creature binding rejects disconnected joints, moving roots, ambiguous tracks and invalid IK', () => {
  for (const edit of [
    (r) => (r.views.right[1].parent = 'head'),
    (r) => (r.views.down[1].parent = 'missing'),
    (r) => (r.views.up[0].x = 1),
    (r) => (r.views.right[1].part = 'not-bound'),
    (r) => r.clips[0].keys.push(r.clips[0].keys[0]),
    (r) => (r.clips[0].keys[0].bone = 'root'),
    (r) => (r.clips[0].keys[0].frame = 16),
    (r) => (r.clips[0].keys[0].angle = NaN),
    (r) => r.clips.pop(),
    (r) => (r.reach.mid = 'head'),
    (r) => (r.reach.span = 15),
    (r) => (r.parts.tail.pivotY = -1),
  ]) {
    const rig = make();
    edit(rig);
    assert.throws(() => validateCreature(rig), /Creature/);
  }
});

test('creature loop, mirror, quarter-frame interpolation and independent layers', () => {
  for (const form of ['bat', 'scorpion']) {
    const { rig } = preset(form, 0.5);
    validateCreature(rig);
    const read = (dir, frame) => sampleCreature(rig, { clip: 'walk', dir, frame });
    assert.deepEqual(read('down', 0), read('down', 16));
    assert.notDeepEqual(read('down', 0), read('down', 0.25));
    for (let f = 0; f < 16; f += 0.5) {
      const left = read('left', f);
      read('right', f).forEach((n, i) => {
        assert.equal(left[i].x, -n.x);
        assert.equal(left[i].y, n.y);
        assert.equal(left[i].rotation, -n.rotation);
      });
    }
  }
});

test('locked stinger lands at every bearing without snapping or following an evading player', () => {
  const rig = make(),
    spec = WILD.cave_scorpion;
  for (let i = 0; i < 360; i++) {
    const r = (i * Math.PI) / 180,
      x = (spec.reach - spec.radius) * Math.cos(r),
      y = (spec.reach - spec.radius) * Math.sin(r);
    const dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
    let prev;
    for (let t = 0; t <= 24; t++) {
      const m = {
        kind: 'cave_scorpion',
        x: 40,
        y: 50,
        dir,
        targetX: 40 + x,
        targetY: 50 + y,
        castT: 0,
        attackT: t === 24 ? 0 : (24 - t) / 60,
        hurtT: 0,
      };
      const pose = creaturePose(rig, m, 0);
      const tip = sampleCreature(rig, pose).find((n) => n.bone.id === 'tip');
      if (t === 18) assert.ok(Math.hypot(tip.x - x, tip.y - y) < 1e-9);
      if (prev)
        assert.ok(Math.hypot(tip.x - prev.x, tip.y - prev.y) < 16, 'snap at bearing ' + i + ' tick ' + t);
      prev = tip;
    }
  }
});

test('native cast and contact clocks survive hurt, transition and seek', () => {
  for (const [kind, form] of [
    ['cave_bat', 'bat'],
    ['cave_scorpion', 'scorpion'],
  ]) {
    const { rig } = preset(form, WILD[kind].windup);
    const clock = (castT, attackT, hurtT = 0.12) =>
      creaturePose(
        rig,
        { kind, castT, attackT, hurtT, x: 0, y: 0, targetX: 18, targetY: 0, dir: 'right' },
        0,
      );
    assert.equal(clock(WILD[kind].windup / 2, 0).frame, 8);
    assert.deepEqual(
      sampleCreature(rig, clock(1e-12, 0)).map((n) => Math.round(n.x * 100)),
      sampleCreature(rig, clock(0, 0.4)).map((n) => Math.round(n.x * 100)),
    );
    assert.equal(clock(0, 0.1).frame, 12);
    assert.equal(clock(0, 0).clip, 'hurt');
    assert.equal(clock(0, 0, 0).clip, 'idle');
  }
});

test('factory IDs agree with actual simulator rosters, including distinct goblin variants',async()=>{
  const {creatureId,simulationCreature,isCreatureId,FIELD_BOSSES}=await load('data');
  const {createSimulator}=await import('../../scripts/simulation/engine.mjs');
  const {decode}=await import('../../tools/replay/decoder.mjs');
  const sim=createSimulator();
  for(const id of ['goblin','slime','forest_wolf','goblin_king','eraser','rift_claw_wolf','bandit_leader','forest_giant_goblin','valley_guard','wolf_king',...Object.keys(FIELD_BOSSES)]){
    assert.ok(isCreatureId(id));
    const {replay}=sim.run({seed:13,map:'open',seconds:3,units:[
      {type:'hero',team:'A',ai:'dummy',at:[218,150]},
      {type:simulationCreature(id),team:'B',at:[236,150]},
    ]},{replay:true});
    const enemy=decode(replay).seek(0)[1];
    assert.equal(creatureId(enemy),id,id);
  }
  assert.equal(creatureId({kind:'goblin',elite:true,name:'未知'}),undefined);
  assert.equal(creatureId({kind:'slime',fieldBoss:'broken_thread_knight'}),undefined);
  assert.equal(isCreatureId('constructor'),false);
});

test('第二扑仅由真实锁点状态触发，取消与缺片都能回退；骑士、精英使用各自时钟',()=>{
  const rig=make();
  const m={kind:'forest_wolf',wolfKing:true,secondPounce:true,castT:.4,attackT:0,hurtT:0,
    moving:false,animT:0,dir:'down',targetX:0,targetY:18,x:0,y:0};
  const pose=fields=>creaturePose(rig,{...m,...fields},0);
  assert.equal(pose({}).clip,'windup');
  for(const id of ['windup','attack'])rig.clips.push({...rig.clips.find(c=>c.id===id),id:'second_'+id});
  assert.equal(pose({}).clip,'second_windup');
  assert.equal(pose({}).frame,8);
  assert.equal(pose({castT:0,attackT:.1}).clip,'second_attack');
  assert.equal(pose({castT:0,secondPounce:false}).clip,'idle');
  assert.equal(pose({secondPounce:false}).clip,'windup');
  assert.equal(pose({wolfKing:false,kind:'goblin',castT:.325,fieldBoss:'broken_thread_knight'}).frame,8);
  assert.equal(pose({wolfKing:false,kind:'goblin',castT:0,eliteWindup:.45}).frame,8);
});

test('骑士盾反失衡按眩晕时钟推进，刺空按恢复时钟推进，不循环、不跨下一次锁向',async()=>{
  const rig=make();
  const {FIELD_BOSSES}=await load('data');
  const recovery=FIELD_BOSSES.broken_thread_knight.recovery;
  const pose=fields=>creaturePose(rig,{kind:'goblin',fieldBoss:'broken_thread_knight',
    x:0,y:0,dir:'down',castT:0,attackT:0,attackCd:recovery,animT:0,hurtT:0,moving:false,
    thrustResult:'parried',stunT:.35,...fields},0);
  assert.equal(pose({}).clip,'idle');
  for(const id of ['parried','miss'])rig.clips.push({...rig.clips.find(c=>c.id==='hurt'),id,loop:false,fps:20,frames:10});
  assert.deepEqual(pose({}),{clip:'parried',dir:'down',frame:0});
  assert.ok(Math.abs(pose({stunT:.2}).frame-3)<1e-6);
  assert.equal(pose({stunT:0,attackCd:recovery-.2}).clip,'idle');
  const miss=pose({thrustResult:'miss',stunT:0,attackCd:recovery-.1});
  assert.equal(miss.clip,'miss');assert.ok(Math.abs(miss.frame-2)<1e-6);
  assert.equal(pose({castT:.65}).clip,'windup');
  assert.equal(pose({thrustResult:undefined}).clip,'idle');
});
