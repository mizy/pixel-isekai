import assert from 'node:assert/strict';
import test from 'node:test';
import {
  builds, baseBuilds,
  scenes,
  levels,
  rank,
  checkSave,
  fire,
  replay,
  range,
  powerOf,
  data,
  combat,
  levelBoundary,
} from '../../scripts/balance/runtime.mjs';
import { coverage, kill, rolls, measure } from '../../scripts/balance/metrics.mjs';
import { compare, percentile } from '../../scripts/balance/scan.mjs';

const fang = builds.find((b) => b.refine === 2 && b.roll === 'fang');
const far = scenes.find((s) => s.key === 'far');
const king = scenes.find((s) => s.key === 'king');
test('平衡分析只生成规范化后不变的武器、强化与全部词条', () => {
  assert.equal(new Set(baseBuilds.map((b) => b.key)).size, 31);
  assert.equal(new Set(builds.map(b=>b.key)).size, 199);
  assert.deepEqual([levels, rank], [99, 3]);
  builds.forEach(checkSave);
  assert.throws(() => checkSave({ ...fang, refine: data.MAX_REFINE + 1 }));
  assert.throws(() => checkSave({ ...fang, roll: 'invalid' }));
  assert.equal(levelBoundary()[1], levels);
});

test('真实连段命中帧、暴击门槛、二次取整和强制收招与分析器一致', () => {
  for (const b of builds) {
    const atk = powerOf(b, 10, 3, 3);
    const trace = (roll) => replay(b, king, { roll, level: 10, power: 3, slash: 3 });
    const base = trace(0.99),
      crit = trace(0);
    assert.equal(base.period, crit.period);
    assert.ok(base.period < replay(b, king, { blocked: true }).period);
    for (const i of range(2)) {
      const v = rolls(b, i, atk);
      assert.equal(v.lo, base.hits[i].damage);
      assert.equal(v.hi, crit.hits[i].damage);
      const extra=b.affix==='2-10-6'?(b.id==='iron_sword'?(i===2?4:0):(i===1?3:0)):0;
      assert.equal(v.hi, Math.round((v.lo-extra) * 1.5)+extra);
      const at = (r) => combat.swingImpact(i, data.weaponStage(b.stats, i), b.stats, atk, r).options.crit;
      assert.ok(at(v.p - 1e-8) && !at(v.p));
    }
  }
});

test('72px 狼牙静态边界、前踏、画笔失效和墙体负例', () => {
  const mask = (scene, opts) =>
    replay(fang, scene, opts)
      .hits.slice(0, 3)
      .map((h) => !!h.damage);
  const between = {...far,x:fang.stats.reach*36*1.95};
  assert.deepEqual(mask(far), [true, true, false]);
  assert.deepEqual(mask(between), [false, true, false]);
  assert.deepEqual(mask(between,{brush:0}), [true, true, false]);
  assert.deepEqual(mask(far, { approach: true }), [true, true, true]);
  assert.deepEqual(mask(far, { brush: 0 }), [true, true, false]);
  assert.deepEqual(mask(far, { blocked: true, brush: 3 }), [false, false, false]);
  const ink = replay(fang, between, { brush: 3 });
  assert.equal(ink.hits[ink.prefix].damage, 0);
  assert.equal(coverage(fang, false).all, 6);
  const extended=36*2*fang.stats.reach+18;
  const center=combat.targetCenterY(0,false);
  assert.equal(coverage(fang,true).any,Math.floor(Math.sqrt(extended**2-center**2))-data.WOLF_POUNCE.reach);
  assert.equal(replay(fang, { ...king, x: 60 }, { approach: true }).hits[0].distance < 58, true);
});

test('击杀时间以死亡首达概率计算，短时可击杀不等于保证击杀', () => {
  const values = [{ lo: 2, hi: 3, p: 0.25, mean: 2.25 }];
  const h = { frame: 1, stage: 0, damage: 2 };
  const trace = { hits: [h], prefix: 0, hz: 1, period: 1 };
  assert.deepEqual(kill(trace, values, 3), { min: 1, mean: 1.75, max: 2, killChance: 1 });
  const miss = { ...h, frame: 2, damage: 0 };
  assert.deepEqual(kill({ ...trace, prefix: 1, hits: [h, miss] }, values, 3), {
    min: 1,
    mean: null,
    max: null,
    killChance: 0.25,
  });
  assert.equal(measure({ ...trace, hits: [miss] }, values, 3).ttk.killChance, 0);
  assert.deepEqual(measure(trace, values, 3).five, { lo: 10, mean: 11.25, hi: 15 });
});

test('火球在射程内可命中，墙和寿命限制射程，暴击标记不额外乘算', () => {
  const normal = fire(90, 10, 3),
    crit = fire(90, 10, 3, { roll: 0 });
  assert.deepEqual(normal, { frame: 18, amount: 17, critical: false });
  assert.deepEqual(crit, { ...normal, critical: true });
  assert.equal(fire(90, 10, 3, { blocked: true }), null);
  assert.equal(fire(350, 10, 3), null);
});
test('套装按每次直接伤害结算，延迟斩不递归，运行间状态独立', () => {
  const seq = (relics) => replay(fang, king, { seconds: 2, relics, roll: 0.99 });
  const base = seq([]),
    blade = seq(['blade']),
    set = seq(['blade', 'brush']);
  assert.ok(blade.length > base.length);
  assert.equal(set.length, blade.length);
  assert.equal(set[0].amount, base[0].amount + 2);
  assert.deepEqual(seq([]), base);
});
test('严格支配、弱支配、互有优势与分位数分开', () => {
  assert.deepEqual(compare([3, 3], [2, 2]), { strict: true, pareto: true });
  assert.deepEqual(compare([3, 2], [2, 2]), { strict: false, pareto: true });
  assert.ok(!compare([3, 1], [2, 2]).pareto && !compare([2, 2], [2, 2]).pareto);
  assert.equal(percentile(range(99), 0.99), 98);
});
test('狼牙贴身上下界可由全部暴击分支独立复核，挥空时不复用贴身结果', () => {
  const opts = { level: 10, slash: 3, power: 3 };
  const atk = powerOf(fang, 10, 3, 3);
  const values = range(2).map((i) => rolls(fang, i, atk));
  const trace = replay(fang, king, opts);
  const result = measure(trace, values, king.hp);
  assert.deepEqual([result.burst.lo, result.burst.hi], [89, 134]);
  assert.equal(result.ttk.min, 46 / 60);
  assert.equal(result.ttk.max, 98 / 60);
  let expected = 0;
  for (let bits = 0; bits < 32; bits++) {
    let hp = king.hp,
      prob = 1,
      death = null;
    for (let i = 0; i < 5; i++) {
      const hit = trace.hits[i % 3],
        v = values[hit.stage],
        crit = !!(bits & (1 << i));
      prob *= crit ? v.p : 1 - v.p;
      hp -= crit ? v.hi : v.lo;
      if (hp <= 0 && death === null) death = (hit.frame + (i >= 3 ? trace.period : 0)) / 60;
    }
    assert.notEqual(death, null);
    expected += prob * death;
  }
  assert.ok(Math.abs(result.ttk.mean - expected) < 1e-10);
  assert.ok(result.dps > measure(replay(fang, far, opts), values, king.hp).dps);
});

test('狼王重锁、落地接触与实际扣血分开计数，防围攻不拦同一狼王的第二扑', async () => {
  const { wardMatrix } = await import('../../scripts/balance/ward.mjs');
  const rows = wardMatrix();
  assert.equal(rows.length, (1 + 2 + 3 + 96 * 4) * 3);
  assert.equal(new Set(rows.map(t=>[t.level,t.ward,t.dodge].join('/'))).size, rows.length);
  for (const t of rows) {
    assert.ok(t.ward <= Math.min(t.level-1,3));
    assert.deepEqual(t.locks,[0,73]);
    assert.equal(t.decision.frame,73);
    assert.equal(t.decision.remaining,0);
    assert.deepEqual(t.impacts.map(i=>i.frame),[67,140]);
    assert.deepEqual(t.impacts.map(i=>i.contact),[!t.dodge,t.dodge<2]);
    assert.deepEqual(t.impacts.map(i=>i.loss),t.dodge===2 ? [0,0] : t.dodge===1 ? [0,16] : [16,16]);
    assert.equal(t.rest,146);
    assert.equal(t.cd,1.95);
  }
});

test('装备证明覆盖全部再铸分桶、被动装备、遗物与武器技能边界',async()=>{
  const {equipmentProof}=await import('../../scripts/balance/equipment.mjs');
  const {weapons,order,distribution,passive,relicMasks,kit,v2}=equipmentProof();
  const {damage,transitions}=v2;
  assert.equal(damage.hunt,data.HUNT_WEAPONS.length*3*4*11*8*22);
  assert.equal(damage.other,weapons.length);
  assert.ok(damage.checks>0);
  assert.deepEqual(transitions.counts,[1,41,541,2751,4410]); // [x^k] (1+3x)(1+10x)(1+7x)(1+21x)
  assert.equal(transitions.hunt,3**2*11*8*22+10**2*4*8*22+7**2*4*11*22+21**2*4*11*8);
  assert.equal(transitions.tune,2*11*8*22+9*4*8*22+6*4*11*22+20*4*11*8);
  assert.equal(transitions.other,(1+data.KIT_STYLES.length)*3*2*3*3*2+6*3);
  assert.equal(v2.tickets.length,8);
  // 28 trait combinations × 3 ranks for each independent garment.
  const choices=(slot,tone)=>84*Object.values(data.garments).filter(g=>g.slot===slot&&g.tone===tone).length;
  const pairs=(a,b)=>choices('coat',a)*choices('trousers',b);
  assert.deepEqual(kit.pairs,{
    silver:{count:pairs('silver','silver'),attack:9,spell:6},ember:{count:pairs('ember','ember'),attack:7,spell:9},
    mixed:{count:pairs('silver','ember')+pairs('ember','silver'),attack:7,spell:6},
  });
  const greatest=field=>Math.max(...Object.values(damage.peaks).map(v=>v[field]));
  assert.equal(greatest('high'),4+49+6+3+11+9+6);
  assert.equal(greatest('critical'),Math.round(Math.round(88*1.7*1.9)*1.5)+4);
  assert.equal(greatest('fresh'),Math.round(Math.round(85*1.7*1.9)*1.5)+4);
  assert.equal(greatest('chance'),52);
  assert.equal(greatest('speed'),1.38);
  assert.deepEqual(v2.passive,{hp:60+15*98+10+12,speed:62.88,defense:9,magic:7+49+6+9+6,split:[41,41,41]});
  assert.deepEqual(Object.values(distribution).map(t=>Object.keys(t.variants).length),[1,6,12,8,1]);
  assert.deepEqual(Object.values(distribution).map(t=>t.words),[429496730,2147483648,1288490189,386547057,42949672]);
  assert.equal(order.inputs,59);
  assert.ok(order.comparisons>0);
  assert.equal(order.equal,0); // 传奇双刃第二击追加固定伤害，帧数相同也有收益
  assert.deepEqual(order.drops,[]);
  assert.equal(relicMasks,32);
  assert.deepEqual(passive.hp,[60,1540]);
  assert.deepEqual(passive.mp,[1.6,2]);
  assert.deepEqual(passive.staff,[4,33]);
  assert.equal(passive.speed.length,32);
  assert.equal(weapons.length,199);
  const stages=weapons.flatMap(w=>w.stages);
  const bounds=xs=>[Math.min(...xs),Math.max(...xs)];
  assert.deepEqual(bounds(weapons.flatMap(w=>w.power)),[6,73]);
  assert.deepEqual(bounds(weapons.flatMap(w=>w.jump)),[12,79]);
  assert.deepEqual(bounds(weapons.flatMap(w=>w.crescent)),[13,83]);
  assert.deepEqual(bounds(stages.flatMap(s=>[s.lo-s.extra,s.hi-s.extra])),[6,354]);
  assert.deepEqual(bounds(stages.flatMap(s=>[s.lo,s.hi])),[6,358]);
  assert.deepEqual(bounds(stages.map(s=>s.chance)),[0.1,0.52]);
  assert.equal(Math.max(...stages.map(s=>s.shield)),45*2+18);
  for(const w of weapons) for(const s of w.stages) for(const e of s.exceptions){
    assert.ok(w.key.startsWith('iron_sword/'));
    assert.deepEqual(e,{p:56,legacy:80,exact:81});
  }
});

test('铁剑第二段半点进位再计算暴击，非百分位的自定义倍率不被截断',()=>{
  const iron=data.WEAPON_BY_ID.iron_sword;
  const stage=data.weaponStage(iron,1);
  const damage=(power,roll,base=stage)=>combat.swingImpact(1,base,iron,power,roll).damage;
  assert.deepEqual([55,56,57].map(p=>damage(p,1)),[79,81,82]);
  assert.equal(damage(56,0),122);
  assert.equal(damage(75,1,{...stage,dmg:1.156}),108);
});

test('旧档伪造再铸加成不得通过装备恢复校验，属性相同的锁定副本不叠加',()=>{
  const b=builds.find(x=>x.id==='iron_sword'&&x.refine===2&&x.affix==='2-10-6');
  const item=b.copies.items[0];
  const withItems=items=>({...b,copies:{...b.copies,items}});
  assert.throws(()=>checkSave(withItems([{...item,traits:{...item.traits,attack:99}}])));
  checkSave(withItems([{...item,locked:true},{...item,serial:item.serial+1}]));
});
