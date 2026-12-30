// V2 groups by the inputs to each pure rule. No Cartesian sampling or simulated loot.
import assert from 'node:assert/strict';
import {
  builds, chars, combat, data as D, equipmentSpeed, fire, forged,
  levels, powerOf, range, rank, restoreKit,
} from '../../../../scripts/balance/runtime.mjs';

const caps = D.HUNT_LIMITS;
const keys = Object.keys(caps);
const quality = ['普通','精良','稀有','史诗','传奇'];
const axis = ([lo,hi]) => [0,...range(hi-lo).map(i=>i+lo)];
const full = { attack:2, haste:10, critical:6 };
function pair(name) {
  return restoreKit({
    items: ['甲','戒'].map((suffix,i)=>({style:name+suffix,traits:full,rank:2,slot:i+1})),
    armor:1,ring:2,marks:0,
  });
}
const silver=pair('银鬃'), ember=pair('星火');
const practiced = i => D.practiceGrowth({from:7, encounters:1, recent:[[0,1,2].map(n=>Number(n===i))]},levels);

function* variants() {
  for (const attack of axis(caps.attack))
    for (const haste of axis(caps.haste))
      for (const critical of axis(caps.critical))
        for (const finisher of axis(caps.finisher))
          yield {attack,haste,critical,finisher};
}

// Visit every reachable single-affix transition. Rank, serial and payment are checked by the equipment tests.
function transitions(piece,traits,normalize,tier) {
  let count=0;
  for (const opt of D.reforgeOptions(piece)) {
    assert.ok(traits[opt.key]>0);
    const n=1+(opt.high-opt.low)/opt.step;
    for (let i=0;i<n;i++) {
      const value = D.reforgeValue(opt,(i+.5)/n);
      assert.equal(value,opt.low+i*opt.step);
      const after={...traits,[opt.key]:value};
      assert.ok(normalize(after));
      assert.equal(tier(after),tier(traits));
      count++;
    }
  }
  assert.equal(D.reforgeOptions({...piece,locked:true}).length,0);
  return count;
}

function reforgeProof(){
  let hunt=0,tune=0,other=0;
  const counts=quality.map(()=>0);
  for(const roll of variants()){
    const size=keys.filter(k=>roll[k]).length;
    counts[size]++;
    assert.equal(D.huntQuality(roll),quality[size]);
    const options=D.reforgeOptions({hunt:roll});
    assert.equal(options.length,size);
    for(const o of options)assert.deepEqual([o.low,o.high],caps[o.key]);
    hunt+=transitions({hunt:roll},roll,D.readHuntRoll,D.huntQuality);
    for(const key of keys) {
      const improved=D.tuneHunt(roll,key);
      if(!roll[key]||roll[key]===caps[key][1]) { assert.equal(improved,undefined);continue; }
      assert.ok(D.readHuntRoll(improved));
      assert.equal(D.huntQuality(improved),quality[size]);
      assert.ok(improved[key]>roll[key]);
      assert.deepEqual({...improved,[key]:roll[key]},roll);
      tune++;
    }
  }
  for(const [,traits] of forged){
    for(const style of [undefined,...D.KIT_STYLES]){
      const item={traits,style};
      const count=D.forgeQuality(traits)==='传奇'?0:Object.values(traits).filter(Boolean).length;
      assert.equal(D.reforgeOptions(item).length,count);
      other+=transitions(item,traits,D.readTraits,D.forgeQuality);
    }
  }
  for(const roll of D.SPEAR_ROLLS){
    const opts=D.reforgeOptions({roll:roll.id});
    assert.equal(opts.length,roll.id==='fang'?0:1);
    for(const opt of opts)for(const i of [0,1,2]) {
      const n=D.reforgeValue(opt,(i+.5)/3);
      const key=opt.key==='attack'?'attack':'speed';
      assert.ok(D.SPEAR_ROLLS.some(next=>next.id!=='fang' && next[key]===n));
      other++;
    }
  }
  return {hunt,tune,other,counts};
}

function luckyProof() {
  const rows=[];
  for(const source of ['boss','elite'])for(let luck=0;luck<=3;luck++){
    const buckets=quality.map(()=>0);
    for(const i of range(99)) {
      let draws=0;
      const roll=D.rollHuntWeapon(source,()=>draws++ ? .5 : (i+.5)/100,luck);
      const q=quality.indexOf(D.huntQuality(roll));
      buckets[q]++;
      assert.equal(draws,1+q*2);
    }
    assert.deepEqual(buckets,source==='boss'?[0,20,45-luck,30+luck,5]:[20,40,30-luck,9+luck,1]);
    rows.push({source,luck,buckets});
  }
  return rows;
}

function* hunters() {
  const base={iron_sword:0,gale_dualblade:0};
  const serial=D.HUNT_START;
  const original=D.defaultWeaponLevels();
  for (const hunt of variants()) for (const id of D.HUNT_WEAPONS) for(const refine of range(D.MAX_REFINE)) {
    const input={id,hunt,serial,rank:refine};
    const copy=D.weaponCopies({base,selected:serial,items:[input]},[id],id);
    assert.equal(copy.selected,serial);
    const item=copy.items[0];
    assert.deepEqual(item,input);
    const stats=D.resolveWeaponStats(id,original,undefined,item);
    const weapon=D.WEAPON_BY_ID[id];
    assert.equal(stats.atkBonus,weapon.atkBonus+hunt.attack+refine);
    assert.equal(Math.round(stats.speed*100),Math.round(weapon.speed*100)+hunt.haste);
    assert.equal(Math.round(stats.crit*100),Math.round(weapon.crit*100)+hunt.critical);
    yield {id,refine,stats};
  }
}

// Only a rounded integer power, catalog multipliers, finisher and legendary flags can change
// damage once the critical result is fixed. Check every integer, including gaps in real progression.
function damageProof() {
  const groups=new Map(), peaks={};
  let hunt=0,checks=0;
  const growth=practiced(0);
  function check(b) {
    const s=b.stats, base=D.WEAPON_BY_ID[s.id], id=s.id;
    const strength=s.atkBonus+9, agility=Math.round((s.speed-base.speed)*100);
    const attrs=D.equipmentAttributes(silver,s);
    assert.deepEqual(attrs,{strength,agility,intellect:6,vitality:3,luck:3});
    const hi=powerOf(b,levels,rank,rank,silver,growth);
    const fresh=powerOf(b,levels,rank,0,silver,growth);
    const lo=powerOf(b,1,0,0);
    assert.equal(hi,4+49+9+strength+6);
    assert.equal(fresh,hi-3);
    assert.equal(lo,4+s.atkBonus);
    const special=s.hunt ? D.huntQuality(s.hunt)==='传奇' : s.traits && D.forgeQuality(s.traits)==='传奇';
    const peak=peaks[id]??={low:Infinity,high:0,normal:0,critical:0,fresh:0,speed:0,chance:0};
    peak.low=Math.min(peak.low,lo); peak.high=Math.max(peak.high,hi);
    peak.speed=Math.max(peak.speed,s.speed);
    for(const i of [0,1,2]){
      const st=D.weaponStage(s,i);
      const chance=s.crit+(i===2 ? .08 : 0);
      assert.ok(chance>0 && chance<1 && st.hitAt<st.dur && st.dur/s.speed>1/60);
      peak.chance=Math.max(peak.chance,Math.round(chance*100));
      const extra=(!special)?0 : id==='iron_sword' && i===2?4 : id==='gale_dualblade' && i===1?3 : s.family==='fist' && i===1?4:0;
      const bonus=i===2?s.hunt?.finisher??0:0;
      const hit=(p,roll,shield=0)=>combat.swingImpact(i,st,s,p,roll,shield);
      const normal=hit(hi,chance),critical=hit(hi,chance-1e-10,1);
      assert.equal(normal.options.crit,false);
      assert.equal(critical.options.crit,true);
      assert.equal(!!critical.spin,!!special && s.family==='staff' && i===2);
      assert.equal(!!critical.split,!!special && s.family==='bow' && i===2);
      assert.equal(normal.stroke,undefined);
      const key=[id,i,s.atkBonus,extra,bonus].join('/');
      if(!groups.has(key)){
        const a=Math.round(st.dmg*100), b=Math.round(s.comboScale[i]*100);
        assert.equal(a/100,st.dmg);assert.equal(b/100,s.comboScale[i]);
        let last=0;
        for(let p=lo;p<=hi;p++){
          const numerator=p*a*b*(100+bonus);
          assert.ok(Number.isSafeInteger(numerator));
          const raw=Math.max(1,Math.floor((numerator+500000)/1000000));
          const n=raw+extra, c=Math.floor((3*raw+1)/2)+extra;
          for(const shield of [0,1]){
            assert.equal(hit(p,1,shield).damage,n);
            assert.equal(hit(p,0,shield).damage,c);
            checks+=2;
          }
          assert.ok(c>=last);last=c;
        }
        groups.set(key,[normal.damage,critical.damage]);
      }
      assert.deepEqual(groups.get(key),[normal.damage,critical.damage]);
      peak.normal=Math.max(peak.normal,normal.damage);
      peak.critical=Math.max(peak.critical,critical.damage);
      peak.fresh=Math.max(peak.fresh,hit(fresh,0).damage);
    }
  }
  for(const b of builds)check(b);
  for(const b of hunters()){check(b);hunt++;}
  return {hunt,other:builds.length,groups:groups.size,checks,peaks};
}

function passiveProof(){
  const guard=practiced(2), caster=practiced(1);
  const max=D.kitBonus(ember);
  const hp=chars.playerMaxHp(levels,true,max.hp);
  const speed=chars.playerStep(1,0,{
    sprint:true,attacking:false,boots:equipmentSpeed(true,ember),stepBonus:D.footworkSpeed(rank),
  },1).vx;
  const defense=D.defense(rank+guard.guard,max.guard);
  const magic=fire(90,levels,rank,{kit:ember,growth:caster}).amount;
  const split=fire(90,levels,rank,{kit:ember,growth:caster,staff:true});
  assert.equal(magic,D.spellPower(levels,rank,ember,caster));
  assert.deepEqual(split,Array(3).fill(Math.ceil(magic*.52)));
  assert.equal(hp,60+15*98+10+12);
  assert.ok(Math.abs(speed-48*(1+.1+.18+.03))<1e-9);
  assert.equal(D.incomingDamage(1,rank+guard.guard,max.guard),1);
  assert.equal(D.incomingDamage(15,rank+guard.guard,max.guard),15-defense);
  return {hp,speed:Math.round(speed*100)/100,defense,magic,split};
}

export function equipmentV2Proof(){
  return {damage:damageProof(),transitions:reforgeProof(),tickets:luckyProof(),passive:passiveProof()};
}
