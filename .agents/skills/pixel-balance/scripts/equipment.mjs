import { equipmentV2Proof } from './v2.mjs';
import { kitProof } from './kit.mjs';
import assert from 'node:assert/strict';
import {
  builds, chars, combat, data, fire, levels, powerOf, range, rank, replay, scenes,
  BOOTS_SPEED_BONUS, createBattleControls, createPlayerCreation, createRelics,
} from '../../../../scripts/balance/runtime.mjs';

const close = (a,b) => assert.ok(Math.abs(a-b)<1e-9, a+' != '+b);
const flags = [false,true];
const word = 2**32;
const ranks = range(rank);

// For j/2^32, j*2400 < 2^44, so the multiplication and bucket edges are exact.
export function distribution() {
  const rows = {};
  for (let k=0;k<2400;k++) {
    const start = Math.ceil(k*word/2400), end = Math.ceil((k+1)*word/2400);
    const t = data.forgeTraits(start/word);
    assert.deepEqual(data.forgeTraits((end-1)/word),t);
    const quality = data.forgeQuality(t);
    const row = rows[quality] ??= {buckets:0,words:0,variants:{}};
    const key = [t.attack,t.haste,t.critical].join('-');
    row.buckets++;
    row.words+=end-start;
    row.variants[key]=(row.variants[key]??0)+1;
  }
  assert.equal(Object.values(rows).reduce((a,b)=>a+b.words,0),word);
  for (const [quality,odds] of Object.entries(data.FORGE_ODDS)) {
    assert.equal(rows[quality].buckets,24*odds);
    assert.equal(new Set(Object.values(rows[quality].variants)).size,1);
  }
  return rows;
}

export function passiveProof() {
  const hp=[],speed=[],mp=[],staff=[];
  for (const cloak of flags) for (const outfitBought of flags) for(const outfit of data.OUTFITS) {
    assert.equal(outfit.hpBonus,outfit.id==='adventurer'?10:0);
    const port={equipment:{cloak,outfit:outfit.id}, flags:{outfitBought}};
    Object.assign(port,createPlayerCreation(port));
    assert.equal(port.currentOutfit(),outfit.id==='adventurer'&&(cloak||outfitBought)?'adventurer':'civil');
    for(let l=1;l<=levels;l++){
      const n=port.maxHpAt(l);
      assert.equal(n,60+15*(l-1)+((cloak||outfitBought)?10:0));
      hp.push(n);
    }
  }
  for(const amulet of flags){
    const rate=createPlayerCreation({equipment:{amulet}}).mpRegenRate();
    close(rate,1.6+Number(amulet)*0.4);
    mp.push(rate);
  }
  for(const step of ranks) for(const sprint of flags) for(const attacking of flags) for(const boots of flags){
    const stepBonus=createBattleControls({skills:{step}}).stepBonus();
    const mod={sprint,attacking,stepBonus,boots:boots?BOOTS_SPEED_BONUS:0};
    const {vx,vy}=chars.playerStep(3,4,mod,1/60);
    const v=Math.hypot(vx,vy)*60;
    close(v,(sprint?48:24)*(1+Number(boots)*0.1+step*0.06)*(attacking?0.55:1));
    speed.push({step,sprint,attacking,boots,v});
  }
  for(let l=1;l<=levels;l++) for(const r of ranks) if(r<l){
    const shots=fire(90,l,r,{staff:true});
    const expected=Math.ceil((7+Math.floor((l-1)/2)+2*r)*0.52);
    assert.deepEqual(shots,[expected,expected,expected]);
    staff.push(expected);
  }
  const limits=a=>[Math.min(...a),Math.max(...a)];
  return {hp:limits(hp),mp,speed,staff:limits(staff)};
}

export function relicProof(max) {
  const ids=['blade','brush','staff','ring','cloak'];
  for(const mask of range(31)){
    const has=id=>!!(mask & (1<<ids.indexOf(id)));
    const relics=createRelics(has,()=>{});
    assert.equal(relics.list().length,ids.filter(has).length);
    assert.equal(relics.setBonus(),has('blade')&&has('brush')?2:0);
    for(const [id,action,cd] of [['staff',relics.split,5],['ring',relics.rescue,90]]){
      assert.equal(action(),has(id));
      relics.tick(cd-0.125);
      assert.equal(action(),false);
      relics.tick(0.125);
      assert.equal(action(),has(id));
    }
    for(const copy of flags) {
      const enabled=has(copy?'brush':'blade'), cd=copy?8:1.6;
      for(let damage=1;damage<=max;damage++){
        relics.reset();
        const target={kind:'goblin'};
        relics.queue(target,damage,copy);
        relics.queue(target,damage+100,copy);
        assert.equal(relics.tick(0.375),undefined);
        const hit=relics.tick(0.006);
        assert.equal(hit?.damage,enabled?Math.max(1,Math.round(damage*(copy?0.75:0.36))):undefined);
        relics.queue(target,damage,copy);
        assert.equal(relics.tick(cd),undefined);
        relics.queue(target,damage,copy);
        target.dead=true;
        assert.equal(relics.tick(0.4),undefined);
      }
    }
  }
  return 32;
}

export function proveBuild(b){
  const {stats:s,refine:r,id}=b;
  const t=s.traits, mod=data.SPEAR_ROLLS.find(m=>m.id===b.roll);
  const base=data.WEAPON_BY_ID[id];
  const add=id==='iron_sword'?2*r:id==='traveler_spear'?r:0;
  assert.equal(s.atkBonus,base.atkBonus+add+(t?.attack??mod?.attack??0));
  close(s.crit,base.crit+(id==='gale_dualblade'?0.08*r:0)+(t?.critical??0)/100);
  close(s.speed,base.speed+(t?.haste??mod?.speed??0)/100);
  close(s.reach,b.roll==='fang'?1.25:base.reach);
  const powers=new Set(),jump=[],crescent=[];
  for(let l=1;l<=levels;l++){
    const n=Math.floor((l-1)/2)+s.atkBonus;
    for(const a of ranks) if(a<l){
      const skill={rank:a,level:l,atkBonus:s.atkBonus};
      const j=combat.planJumpSlash({x:0,y:0},{x:1,y:0},null,skill);
      assert.equal(j.dmg,10+n+a*3);
      jump.push(j.dmg);
      if(l>=2){
        const c=combat.planCrescent(skill,s.knockback);
        assert.equal(c.dmg,11+n+a*4);
        close(c.impact.kb,16*s.knockback);
        crescent.push(c.dmg);
      }
      for(const p of ranks) if(a+p<l){
        const power=powerOf(b,l,a,p);
        assert.equal(power,4+n+2*a+p);
        powers.add(power);
      }
    }
  }
  const trace=replay(b,scenes[1]);
  const stages=range(2).map(i=>{
    const stage=data.weaponStage(s,i);
    for(const f of [stage.dmg,s.comboScale[i]])assert.equal(Math.round(100*f)/100,f);
    assert.equal(s.arcDot[i],stage.dot);
    const chance=s.crit+(i===2?0.08:0);
    assert.ok(chance>0&&chance<1&&s.speed>0&&stage.hitAt<stage.dur);
    const hit=(p,x,shield=0)=>combat.swingImpact(i,stage,s,p,x,shield);
    const off=hit(1,1),on=hit(1,1,1);
    close(off.range,(i===2?44:36)*stage.reach*s.reach);
    close(on.range-off.range,s.family==='spear'&&i<2?18:0);
    assert.equal(on.stroke?.kind==='circle',id==='gale_dualblade'&&i===2);
    close(off.options.kb,stage.kb*s.knockback);
    assert.equal(off.options.stun,i===2?0.45:0);
    const stop=combat.createBattleActions();
    stop.stop(stage.heavy?0.075:0.036,s.stagger);
    close(stop.freeze,Math.min(0.05,((stage.heavy?0.075:0.036)+s.stagger)*0.48));
    const freeze=stop.freeze;
    stop.dispose();
    const critWords=Math.ceil(chance*word);
    assert.ok(hit(1,(critWords-1)/word).options.crit&&!hit(1,critWords/word).options.crit);
    const extra=t?.haste===10?(id==='iron_sword'?(i===2?4:0):(i===1?3:0)):0;
    const exceptions=[];
    let lo=Infinity,hi=0;
    for(const p of [...powers].sort((a,b)=>a-b)){
      const normal=hit(p,1).damage,critical=hit(p,0).damage;
      const exact=Math.floor((p*Math.round(stage.dmg*100)*Math.round(s.comboScale[i]*100)+5000)/10000);
      const legacy=Math.round(p*stage.dmg*s.comboScale[i]);
      if(legacy!==exact) exceptions.push({p,legacy,exact});
      assert.equal(normal,exact+extra);
      assert.equal(critical,Math.floor((3*exact+1)/2)+extra);
      assert.ok(critical>=hi&&normal>=1);
      lo=Math.min(lo,normal);
      hi=critical;
      for(const d of [normal,critical,normal+2,critical+2]){
        const beetle={x:0,y:0,targetX:1,targetY:0,castT:1,kind:'shell_beetle'};
        assert.equal(combat.shellDamage(beetle,{x:1,y:0},d),Math.ceil(d/2));
        assert.equal(combat.shellDamage(beetle,{x:-1,y:0},d),d);
      }
    }
    return {lo,hi,extra,chance,critWords,exceptions,range:off.range,shield:on.range,knockback:off.options.kb,
      stun:off.options.stun,freeze,frame:trace.hits[i].frame,duration:stage.dur/s.speed,
      hitAt:stage.hitAt/s.speed,thrustWidth:stage.thrustWidth,dot:stage.dot,lunge:stage.lunge};
  });
  const limits=a=>[Math.min(...a),Math.max(...a)];
  return {key:b.key,name:b.label??s.name,attack:s.atkBonus,speed:s.speed,critical:s.crit,
    power:limits([...powers]),jump:limits(jump),crescent:limits(crescent),period:trace.period,stages};
}

export function equipmentProof(){
  const weapons=builds.map(proveBuild);
  const kit=kitProof();
  return {kit,v2:equipmentV2Proof(),weapons,order:affixOrder(weapons),distribution:distribution(),passive:passiveProof(),relicMasks:relicProof(kit.peak+2)};
}

// Fix skill budget, weapon and refinement when measuring the value of rolling a tier.
export function tierReport(result,distribution){
  const rows=new Map(result.reference.filter(x=>x.brush===0&&x.refine===2).map(x=>[x.key,x]));
  const groups=[];
  for(const id of ['iron_sword','gale_dualblade']){
    let previous;
    for(const [quality,tier] of Object.entries(distribution)){
      const entries=Object.keys(tier.variants).map(a=>rows.get([id,2,a].join('/'))).sort((a,b)=>a.dps-b.dps);
      const first=entries[0],last=entries.at(-1);
      groups.push({id,quality,count:entries.length,lowest:first.name,highest:last.name,min:first.dps,max:last.dps,
        mean:entries.reduce((v,r)=>v+r.dps,0)/entries.length,
        overlap:previous?previous.dps-first.dps:null});
      previous=last;
    }
  }
  return groups;
}

// At point blank, all three stages land. The weapon fixes the cycle, independently
// of power and crit. Group all legal level/skill triples by the unarmed contribution.
export function affixOrder(weapons) {
  const inputs=new Set();
  for(let l=1;l<=levels;l++) for(const a of ranks) for(const p of ranks)
    if(a+p<l) inputs.add(4+Math.floor((l-1)/2)+2*a+p);
  const samples=weapons.map((w,i)=>{
    const b=builds[i];
    const values=[...inputs].map(x=>{
      let sum=0;
      for(const stage of range(2)){
        const hit=r=>combat.swingImpact(stage,data.weaponStage(b.stats,stage),b.stats,x+w.attack,r).damage;
        const n=hit(1);
        sum+=n+(hit(0)-n)*w.stages[stage].chance;
      }
      return 60*sum/w.period;
    });
    return {...w,id:b.id,refine:b.refine,values};
  });
  let comparisons=0,equal=0;
  const drops=[];
  for(const a of samples) for(const b of samples){
    if(a.id!==b.id||a.refine!==b.refine)continue;
    const delta=[a.attack-b.attack,a.speed-b.speed,a.critical-b.critical];
    if(delta.some(d=>d<0)||!delta.some(d=>d>0))continue;
    let i=0;
    for(const input of inputs){
      const diff=a.values[i]-b.values[i++];
      comparisons++;
      if(diff < -1e-9) drops.push({from:b.key,to:a.key,input,diff});
      if(Math.abs(diff)<1e-9)equal++;
    }
  }
  return {inputs:inputs.size,comparisons,equal,drops};
}
