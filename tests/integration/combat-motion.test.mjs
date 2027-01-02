import { test } from 'node:test';
import assert from 'node:assert/strict';
import { animation, assets, FAKE_ASSETS, scenes } from './visual-fixtures.mjs';

const feet = { x: 100, y: 130 };
const pose = { dir: 'right', time: 0, stride: 0.1, phase: 0, moving: false, weapon: 'iron_sword' };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b);
function setup(t) {
  const original = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }),
  };
  t.after(() => {
    if (original) globalThis.document = original;
    else delete globalThis.document;
  });
  const sheet = { width: 384, height: 384, complete: true };
  const skins = [assets.bindHero(sheet), assets.bindHero(sheet)];
  for (const id of [2, 6]) skins[id] = assets.bindResidentLibrary(skins[0])[id];
  const actors = { ...FAKE_ASSETS.actors, hero: sheet, royal: sheet, skill: sheet, royalSkill: sheet, skins };
  return (id, fields) =>
    animation.sampleActorRig(actors, id, { ...pose, ...fields }, feet, scenes.WORLD_ACTOR_SCALE);
}

test('three strike tracks cross contact in the requested direction for every outfit and resident', (t) => {
  const rig = setup(t);
  for (const cell of [0, 1, 2, 6])
    for (const [dir, x, y] of [
      ['left', -1, 0],
      ['right', 1, 0],
      ['up', 0, -1],
      ['down', 0, 1],
    ]) {
      for (const stage of [0, 1, 2]) {
        const sample = (strike) => rig(cell, { strike, dir, stage }).live;
        const current = sample(0);
        const blade = current.layers.find((b) => b.name === 'near-blade');
        close(blade.x, current.nearHand.x);
        close(blade.y, current.nearHand.y);
        close(current.tip.x - blade.x, x * blade.scaleY * blade.part.tipLength);
        close(current.tip.y - blade.y, y * blade.scaleY * blade.part.tipLength);
        assert.equal(current.echoes.length, 3);
        assert.equal(sample(1).echoes.length, 0);
        for (let i = -20; i <= 20; i++) {
          const frame = sample(i / 20);
          assert.ok(frame.tip.y <= feet.y, 'blade under terrain');
          for (const bone of frame.layers) assert.ok(Number.isFinite(bone.rotation) && bone.scaleY > 0);
        }
        const initial = rig(cell, { dir }).live;
        for (const phase of [-1, 1]) {
          close(sample(phase).tip.x, initial.tip.x);
          close(sample(phase).tip.y, initial.tip.y);
        }
      }
    }
});

test('first cuts down, second rises, third loads deeper and follows through', (t) => {
  const rig = setup(t);
  for (const cell of [0, 2, 6]) {
    const swing = (stage, strike) => rig(cell, { stage, strike }).live;
    assert.ok(swing(0, -0.12).tip.y < swing(0, 0.12).tip.y);
    assert.ok(swing(1, -0.12).tip.y > swing(1, 0.12).tip.y);
    assert.ok(swing(2, -0.31).joints.hips.y < swing(0, -0.31).joints.hips.y);
    assert.ok(swing(2, 0.3).joints.hips.y > swing(0, 0.3).joints.hips.y);
  }
});

test('guard and dodge pose inputs are reversible, isolated from attack and never change gameplay position', (t) => {
  const rig = setup(t);
  for (const cell of [0, 2, 6]) {
    const initial = rig(cell, {}).live;
    const defend = (kind, progress) => rig(cell, { strike: 0, defense: { kind, progress } }).live;
    const guard = defend('guard', 1);
    assert.ok(guard.tip.y < guard.nearHand.y);
    assert.deepEqual(guard.echoes, []);
    assert.ok(defend('dodge', 0.5).head.x < initial.head.x);
    for (const frame of [defend('dodge', 1), defend('guard', 0), rig(cell, {}).live]) {
      close(frame.tip.x, initial.tip.x);
      close(frame.tip.y, initial.tip.y);
    }
  }
  assert.deepEqual(feet, { x: 100, y: 130 });
  assert.equal(rig(3, { strike: 0 }), null);
  assert(rig(2, { weapon: undefined, moving: true }).live.layers.some(l=>l.name==='head'));
});

test('spear thrusts share live rig and contact clock while retaining straight tip and sweep distinction', t => {
  const rig = setup(t);
  for (const [dir, x, y] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
    const thrust = phase => rig(0, { weapon: 'traveler_spear', dir, stage: 0, strike: phase }).live;
    const second = phase => rig(0, { weapon: 'traveler_spear', dir, stage: 1, strike: phase }).live;
    const first = thrust(0), contact2 = second(0);
    for (const frame of [first, contact2]) {
      const blade = frame.layers.find(b => b.name === 'near-blade');
      assert.equal(blade.part.x, 720);
      close(frame.tip.x - blade.x, x * blade.scaleY * blade.part.tipLength);
      close(frame.tip.y - blade.y, y * blade.scaleY * blade.part.tipLength);
      assert.ok(frame.tip.y <= feet.y);
    }
    for (const phase of [-1, -0.5, 0, 0.2, 0.6, 1]) {
      const frame = thrust(phase);
      assert.ok(frame.tip.y <= feet.y);
      assert.ok(frame.layers.every(b => Number.isFinite(b.rotation) && b.scaleY > 0));
    }
  }
  const jabAfter = rig(0, { weapon: 'traveler_spear', dir: 'right', stage: 0, strike: 0.2 }).live;
  const sweepAfter = rig(0, { weapon: 'traveler_spear', dir: 'right', stage: 2, strike: 0.2 }).live;
  assert.notEqual(jabAfter.layers.find(b => b.name === 'near-blade').rotation, sweepAfter.layers.find(b => b.name === 'near-blade').rotation);
});

test('踢石时支撑脚不滑，左右腿朝向镜像，收脚回到原站姿', t=>{
  const rig=setup(t);
  for(const dir of ['right','left','up','down']) {
    const sample=kick=>rig(0,{dir,kick}).live;
    const rest=sample(undefined), start=sample(0), end=sample(1);
    assert.deepEqual(start.farFoot,rest.farFoot);
    assert.deepEqual(end.nearFoot,rest.nearFoot);
    assert.ok(start.nearFoot.y<rest.nearFoot.y);
    if(dir==='left'||dir==='right')
      assert.ok((start.nearFoot.x-rest.nearFoot.x)*(dir==='right'?1:-1)>0);
  }
});

test('各武器分段换步、出手、复位；后脚支撑与双手握点逐帧可逆',t=>{
  const rig=setup(t);
  for(const weapon of ['iron_sword','traveler_spear','oak_staff','boxing_gloves','gale_dualblade','hunting_bow','reed_shortbow']){
    const sample=(stage,strike)=>rig(0,{weapon,stage,strike}).live;
    const rest=rig(0,{weapon}).live;
    const signatures=new Set();
    for(let stage=0;stage<3;stage++){
      const wind=sample(stage,-.43);
      signatures.add([wind.chest.x,wind.chest.y,wind.nearHand.x,wind.farHand.y].join(','));
      for(let i=-24;i<=24;i++){
        const s=sample(stage,i/24);
        close(s.farFoot.x,rest.farFoot.x);
        close(s.farFoot.y,rest.farFoot.y);
        for(const side of ['near','far']){
          const layer=s.layers.find(l=>l.name===side+'-blade');
          if(!layer) { assert.equal(side,'far'); continue; }
          close(layer.x,s[side+'Hand'].x);
          close(layer.y,s[side+'Hand'].y);
        }
        if(Math.abs(i)===24){
          close(s.tip.x,rest.tip.x);
          close(s.tip.y,rest.tip.y);
        }
      }
    }
    assert.equal(signatures.size,3,weapon);
  }
});

test('法杖随近手，杖头为施法挂点；冰环落杖与火球前送不同，移除遗物回到徒手',t=>{
  const rig=setup(t);
  for(const dir of ['right','left','up','down']){
    const sample=starStaff=>rig(0,{dir,starStaff,cast:.7});
    for(const kind of ['fire','ice']){
      const r=sample(kind);
      const layer=r.live.layers.find(l=>l.name==='near-blade');
      close(layer.x,r.live.nearHand.x);
      close(layer.y,r.live.nearHand.y);
      close(r.attachment('cast').x,r.live.tip.x);
      close(r.attachment('cast').y,r.live.tip.y);
      assert.ok(r.live.tip.y<=feet.y);
    }
    assert.notDeepEqual(sample('ice').live.tip,sample('fire').live.tip);
    assert.equal(sample(undefined).live.tip,undefined);
  }
});

test('月弧只改变铁剑试演，四向接触轴、握点、落脚与始末姿势稳定', t => {
  const rig = setup(t);
  const sample = (dir, stage, strike, extras = {}) =>
    rig(0, { dir, stage, strike, swordForm: 'crescent', ...extras }).live;
  for (const [dir, x, y] of [['right', 1, 0], ['left', -1, 0], ['up', 0, -1], ['down', 0, 1]]) {
    for (const stage of [0, 1, 2]) {
      const base = strike => sample(dir, stage, strike, { swordForm: undefined });
      for (const end of [-1, 1]) assert.deepEqual(sample(dir, stage, end).layers, base(end).layers);
      const hit = sample(dir, stage, 0);
      assert.notDeepEqual(hit.joints.chest, base(0).joints.chest);
      const length = Math.hypot(hit.tip.x - hit.nearHand.x, hit.tip.y - hit.nearHand.y);
      close(hit.tip.x - hit.nearHand.x, length * x);
      close(hit.tip.y - hit.nearHand.y, length * y);
      for (let i = -30; i <= 30; i++) {
        const frame = sample(dir, stage, i / 30);
        const blade = frame.layers.find(layer => layer.name === 'near-blade');
        close(frame.nearHand.x, blade.x);
        close(frame.nearHand.y, blade.y);
        close(frame.farFoot.y, feet.y);
        assert.ok(frame.tip.y <= feet.y);
      }
    }
  }
  const tipY = (stage, strike) => sample('right', stage, strike).tip.y;
  assert.ok(tipY(1, -.15) > tipY(1, .15));
  assert.ok(tipY(2, -.15) < tipY(2, .15));
  for (const weapon of ['apprentice_sword', 'traveler_spear', 'boxing_gloves']) {
    assert.deepEqual(sample('right', 2, .1, { weapon }).layers,
      sample('right', 2, .1, { weapon, swordForm: undefined }).layers);
  }
});

test('八向徒手火球收掌再推出，挂点跟手，星杖保留杖尖挂点',t=>{
  const rig=setup(t);
  for(let i=0;i<8;i++){
    const aimAngle=i*Math.PI/4;
    const dir=['right','right','down','left','left','left','up','right'][i];
    const at=(cast,starStaff)=>rig(0,{cast,dir,aimAngle,flameCast:true,starStaff});
    const wind=at(.35),release=at(.7),hand=release.live.nearHand;
    const point=release.attachment('cast');
    assert.ok(Math.hypot(point.x-hand.x,point.y-hand.y)<8);
    assert.notDeepEqual(wind.attachment('cast'),point);
    assert.deepEqual(release.live.nearFoot,rig(0,{cast:.7,dir,aimAngle}).live.nearFoot);
    const staff=at(.7,'fire');
    close(staff.attachment('cast').x,staff.live.tip.x);
  }
});
