import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const { WEAPONS, HUNT_WEAPONS, WEAPON_BY_ID, weaponStage, defaultWeaponLevels } = await load('data');
const { inSwordArc, swingImpact } = await load('combat');
const { quoteAction } = await load('economy');
const { createEquipment, weaponCandidates, nextWeaponId } = await load('equipment');
const { defaultSave, parseSaveJson } = await load('saves');

const sword = WEAPON_BY_ID.apprentice_sword;
const spear = WEAPON_BY_ID.traveler_spear;

test('existing three sword families retain phase tables, spear commits to slower narrow opening and sweep', () => {
  const dur = [0.34, 0.36, 0.52], hitAt = [0.1, 0.11, 0.17];
  for (const id of ['apprentice_sword', 'iron_sword', 'gale_dualblade']) {
    for (let i = 0; i < 3; i++) {
      const stage = weaponStage(WEAPON_BY_ID[id], i);
      assert.equal(stage.dur, dur[i]);
      assert.equal(stage.hitAt, hitAt[i]);
      assert.equal(stage.thrustWidth, undefined);
      assert.ok(Object.isFrozen(stage));
    }
  }
  const a = weaponStage(spear, 0), b = weaponStage(spear, 1), c = weaponStage(spear, 2);
  assert.ok(a.dur > dur[0] && b.dur > dur[1] && c.dur > dur[2]);
  assert.ok(a.hitAt < a.dur && b.hitAt < b.dur && c.hitAt < c.dur);
  assert.equal(a.thrustWidth, 8);
  assert.equal(b.thrustWidth, 9);
  assert.equal(c.thrustWidth, undefined);
  assert.ok(c.heavy && !a.heavy && !b.heavy);
});

test('same combat geometry lets longer stab reach a forward enemy, not the close flank or rear', () => {
  const shape = (weapon, stage) => {
    const base = weaponStage(weapon, stage);
    const { range } = swingImpact(stage, base, weapon, 10, 1);
    return { x: 0, y: 10, aimX: 1, aimY: 0, range, dot: base.dot, ...(base.thrustWidth ? { thrustWidth: base.thrustWidth } : {}) };
  };
  const cut = shape(sword, 0), jab = shape(spear, 0), sweep = shape(spear, 2);
  const hit = (strike, x, centerY, boss = false) => inSwordArc(strike, { x, centerY, boss });
  assert.equal(hit(cut, 50, 0), false);
  assert.equal(hit(jab, 50, 0), true);
  assert.equal(hit(jab, jab.range, 0), false);
  assert.equal(hit(jab, 20, 8), false);
  assert.equal(hit(jab, 20, 7.99), true);
  assert.equal(hit(jab, -4, 0), false);
  assert.equal(hit(jab, 0, 1), false);
  assert.equal(hit(cut, -4, 0), true);
  assert.equal(hit(sweep, -4, 0), true);
  assert.equal(hit(jab, jab.range + 5, 0, true), true);
  assert.equal(inSwordArc(jab, { x: 30, centerY: 0, dead: true }), false);
});

test('normal priced purchase and refinement share gear owner and preserve old save progression', () => {
  const save = defaultSave(1);
  const old = parseSaveJson(JSON.stringify({ ...save, levels: { iron_sword: 0, gale_dualblade: 0 } }), 1);
  assert.equal(old.ok, true);
  assert.equal(old.data.levels.traveler_spear, 0);
  const gear = createEquipment();
  gear.grantWeapon();
  assert.deepEqual(weaponCandidates('apprentice_sword'), ['iron_sword', 'gale_dualblade', 'traveler_spear', ...HUNT_WEAPONS]);
  assert.equal(nextWeaponId('apprentice_sword', 2), 'traveler_spear');
  const economy = { items: { ...save.items, coin: 20, ear: 1, gel: 2 }, levels: defaultWeaponLevels(), ownedWeapons: ['apprentice_sword'], reserve: 0, stage: 4, side: 'idle', pondUnderAttack: false };
  const purchase = quoteAction(economy, { kind: 'buy', id: 'traveler_spear' });
  assert.equal(purchase.error, '');
  assert.equal(purchase.next.items.coin, 2);
  const tx = gear.prepare(purchase.next); assert.equal(tx.valid(), true); tx.apply();
  assert.equal(gear.read().equipment.weapon, 'traveler_spear');
  const upgraded = quoteAction({ ...economy, items: { ...economy.items, coin: 20 }, ...gear.read() }, { kind: 'upgrade', id: 'traveler_spear' });
  assert.equal(upgraded.next.levels.traveler_spear, 1);
  gear.prepare(upgraded.next).apply();
  const recovered = parseSaveJson(JSON.stringify({ ...save, ...gear.read() }), 1);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.data.equipment.weapon, 'traveler_spear');
  assert.equal(recovered.data.levels.traveler_spear, 1);
  assert.deepEqual(recovered.data.ownedWeapons, ['apprentice_sword', 'traveler_spear']);
});

test('狼牙定向首掉独立于普通六词条，复战不重复，攻击距离和屏障按同一武器结算',()=>{
  const gear=createEquipment();
  assert.equal(gear.collectSpear(()=>0,'wolfKing'),undefined);
  gear.grantWeapon();
  const fang=gear.collectSpear(()=>0.99,'wolfKing');
  assert.equal(fang.name,'狼牙·旅者长枪');
  assert.equal(gear.read().equipment.weapon,'apprentice_sword');
  const stage=weaponStage(fang,0);
  const hit=(weapon,shield=0)=>swingImpact(0,stage,weapon,4+weapon.atkBonus,1,shield);
  assert.equal(hit(spear).damage,6);
  assert.equal(hit(fang).damage,7);
  // 狼牙继承基础枪的长度，再应用词条与屏障。加长前的标定同样适用。
  const before={...stage,reach:1.6};
  assert.equal(swingImpact(0,before,fang,4+fang.atkBonus,1,0).range,72);
  assert.equal(swingImpact(0,before,fang,4+fang.atkBonus,1,1).range,90);
  assert.ok(hit(fang).range>72);
  assert.equal(hit(fang,1).range-hit(fang).range,18);
  assert.equal(hit(fang).range/hit(spear).range,1.25);
  for(let i=0;i<6;i++)assert.notEqual(gear.collectSpear(()=>0,'wolfKing').name,fang.name);
  assert.equal(gear.optionCount(),7 + WEAPONS.length - 1);
  assert.equal(gear.collectSpear(()=>assert.fail('exhausted'),'wolfKing'),undefined);
  const other=createEquipment();
  other.grantWeapon();
  for(let i=0;i<6;i++)assert.notEqual(other.collectSpear(()=>0.5).name,fang.name);
  assert.equal(other.collectSpear(()=>0),undefined);
  assert.equal(other.collectSpear(()=>0,'wolfKing').name,fang.name);
});

test('rewrite changes eligible geometry only while the barrier survives to impact', () => {
  for (const weapon of [spear, WEAPON_BY_ID.gale_dualblade, sword]) {
    for (const stage of [0, 1, 2]) {
      const base = weaponStage(weapon, stage);
      for (const roll of [0, 1]) {
        const impact = seconds => swingImpact(stage, base, weapon, 9, roll, seconds);
        const off = impact(0);
        const on = impact(1 / 60);
        assert.deepEqual(impact(-1), off);
        assert.equal(off.stroke, undefined);
        assert.equal(on.damage, off.damage);
        assert.deepEqual(on.options, off.options);
        const line = weapon === spear && stage < 2;
        const circle = weapon === WEAPON_BY_ID.gale_dualblade && stage === 2;
        assert.equal(on.stroke?.kind, line ? 'line' : circle ? 'circle' : undefined);
        assert.equal(on.range, off.range + (line ? 18 : 0));
        const hit = (strike, x) => inSwordArc({
          x: 0, y: 10, aimX: 1, aimY: 0, range: strike.range, dot: base.dot,
          thrustWidth: base.thrustWidth, fullCircle: strike.stroke?.kind === 'circle',
        }, { x, centerY: 0, dead: false });
        if (line || circle) {
          const target = line ? off.range + 9 : -27;
          assert.equal(hit(off, target), false);
          assert.equal(hit(on, target), true);
          assert.equal(hit(on, on.range), false);
        }
      }
    }
  }
});

for (const family of ['wind','edge']) {
  test(family + ' drops roll only matching ranks, including duplicates, without consuming RNG on rejection', () => {
    const gear=createEquipment();
    const reject=()=>assert.fail('unexpected loot roll');
    assert.equal(gear.collectSpear(reject,family),undefined);
    gear.grantWeapon();
    let calls=0;
    for (const [value,rank] of [[0,1],[1/3,2],[2/3,3],[0.999999,3],[0.5,2],[0.01,1]]) {
      const found=gear.collectSpear(()=>{calls++;return value;},family);
      const item=gear.read().equipment.finds.instances[0];
      assert.deepEqual(item,{serial:calls,roll:family+rank});
      assert.match(found.name,family==='wind'?/^疾风/:/^锋锐/);
    }
    assert.equal(calls,6);
    const full=gear.read();
    assert.equal(gear.collectSpear(reject,family),undefined);
    assert.equal(gear.read(),full);
    assert.equal(gear.requestRemoval(3),true);
    assert.ok(gear.confirmRemoval(3));
    gear.collectSpear(()=>0.5,family);
    assert.deepEqual(gear.read().equipment.finds.instances[0],{serial:3,roll:family+'2'});
  });
}

test('新武器按原购买与存档规则持有，不虚构强化等级，通用技能搭配保持',()=>{
  for(const id of HUNT_WEAPONS){
    const gear=createEquipment();
    gear.grantWeapon();
    const save=defaultSave(1);
    const price=WEAPON_BY_ID[id].price;
    const economy={...save,...gear.read(),reserve:0,stage:4,side:"idle",pondUnderAttack:false,items:{...save.items,coin:price}};
    const plan=quoteAction(economy,{kind:'buy',id});
    assert.equal(plan.next.items.coin,0);
    const before=gear.read();
    const abandoned=gear.prepare(plan.next);
    assert.equal(abandoned.valid(),true);
    assert.deepEqual(gear.read(),before);
    assert.equal(economy.items.coin,price);
    assert.ok(quoteAction({...economy,items:{...economy.items,coin:price-1}},{kind:'buy',id}).error);
    gear.prepare(plan.next).apply();
    assert.equal(abandoned.valid(),false);
    const raw={...save,...gear.read(),skillSlots:['dodge','parry','fire']};
    const parsed=parseSaveJson(JSON.stringify(raw),1);
    assert.equal(parsed.data.equipment.weapon,id);
    assert.equal(parsed.data.levels[id],undefined);
    assert.deepEqual(parsed.data.skillSlots,raw.skillSlots);
    assert.ok(quoteAction({...economy,...gear.read()},{kind:'buy',id}).error);
  }
});

test('长棍扫及剑外目标，长枪两刺再远一档且不扩大刺宽',()=>{
  const reach=(weapon,i)=>swingImpact(i,weaponStage(weapon,i),weapon,8,1).range;
  const staff=WEAPON_BY_ID.oak_staff;
  assert.ok(reach(staff,0)>reach(sword,0)&&reach(staff,0)>55);
  assert.ok(reach(spear,0)>reach(staff,0)&&reach(spear,0)>68);
  assert.ok(reach(spear,1)>=72);
  assert.ok(reach(spear,2)<reach(spear,0));
  assert.ok(reach(staff,2)>reach(staff,0));
  assert.ok(weaponStage(staff,0).dot<0);
  assert.ok(weaponStage(spear,0).thrustWidth===8);
});
