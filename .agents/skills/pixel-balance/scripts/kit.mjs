import assert from 'node:assert/strict';
import {data,chars,builds,combat,createPlayerCreation,fire,powerOf,restoreKit,levels,rank} from '../../../../scripts/balance/runtime.mjs';

// Factor by the only inputs consumed by each downstream calculation.
export function kitProof(){
  const rolls=new Map();
  for(let i=0;i<2400;i++){
    const t=data.forgeTraits((i+0.5)/2400);
    rolls.set(JSON.stringify(t),t);
  }
  assert.equal(rolls.size,28);
  const steps=t=>t.haste===10?0:7-t.attack-t.haste/4-t.critical/3;
  for(const t of rolls.values()){
    const choices=new Set();
    for(let i=0;i<6;i++){
      const v=data.polish(t,(i+0.5)/6);
      assert.ok(rolls.has(JSON.stringify(v)));
      assert.equal(steps(v),Math.max(0,steps(t)-1));
      for(const k of ['attack','critical','haste'])assert.ok(v[k]>=t[k]);
      choices.add(JSON.stringify(v));
    }
    assert.equal(choices.size,Math.max(1,[t.attack<2,t.haste<8,t.critical<6].filter(Boolean).length));
  }
  const armor=[null],ring=[null];
  for(const style of data.KIT_STYLES)for(const traits of rolls.values())for(const rank of [0,1,2]){
    const body=data.armorStyle(style);
    (body?armor:ring).push({style,traits,rank,slot:body?1:2});
  }
  const attacks=new Map(),spells=new Map(),pairs={};
  let states=0;
  for(const a of armor)for(const b of ring){
    const items=[a,b].filter(Boolean);
    const raw={items,marks:0,...(a?{armor:1}:{}),...(b?{ring:2}:{})};
    const kit=restoreKit(raw);
    assert.deepEqual(kit,items.length?raw:undefined);
    const silver=items.filter(i=>data.garments[i.style].tone==='silver').length,ember=items.length-silver;
    const sum=f=>items.reduce((s,i)=>s+f(i.traits),0);
    const attack=sum(t=>t.attack)+(b?1+b.rank:0)+(silver===2?2:0);
    const spell=sum(t=>Math.ceil(t.haste/4))+(ember===2?3:0);
    const guard=a?1+a.rank:0,mana=sum(t=>t.critical)/30;
    const luck=b?1+b.rank:0;
    const hp=a?4*(a.rank+1):0;
    const bonus=data.kitBonus(kit);
    assert.deepEqual(bonus,{attack,spell,guard,mana,silver,ember,vitality:guard,hp,luck,movement:luck/100});
    assert.deepEqual(data.equipmentAttributes(kit),{strength:attack,agility:0,intellect:spell,vitality:guard,luck});
    const reference=createPlayerCreation({equipment:{kit},hasAdventurerOutfit:()=>true});
    assert.equal(reference.maxHpAt(levels),60+15*(levels-1)+10+hp);
    const {vx}=chars.playerStep(1,0,{sprint:true,attacking:false,boots:bonus.movement,stepBonus:0},1/60);
    assert.ok(Math.abs(vx*60-(48+48*luck/100))<1e-9);
    for(const amulet of [true,false]){
      const regen=createPlayerCreation({equipment:{amulet,kit}}).mpRegenRate();
      assert.ok(Math.abs(regen-(amulet?2:1.6)-mana)<1e-9);
    }
    if(a&&b){
      const key=silver===2?'silver':ember===2?'ember':'mixed';
      const group=pairs[key]??={count:0,attack:0,spell:0};
      group.attack=Math.max(group.attack,attack);
      group.spell=Math.max(group.spell,spell);
      group.count++;
    }
    attacks.set(attack,kit);spells.set(spell,kit);states++;
  }
  assert.deepEqual([states,attacks.size,spells.size],[armor.length*ring.length,10,10]);
  let peak=0;
  for(const [atk,kit] of attacks)for(const b of builds){
    const s=b.stats;
    const max=powerOf(b,levels,rank,rank,kit);
    assert.equal(max,4+Math.floor((levels-1)/2)+3*rank+s.atkBonus+atk);
    for(let p=4+s.atkBonus+atk;p<=max;p++)for(const i of [0,1,2]){
      const stage=data.weaponStage(s,i);
      const n=Math.floor((p*Math.round(stage.dmg*100)*Math.round(s.comboScale[i]*100)+5000)/10000);
      const extra=b.affix!=='2-10-6'?0:b.id==='iron_sword'&&i===2?4:b.id==='gale_dualblade'&&i===1?3:0;
      const hit=r=>combat.swingImpact(i,stage,s,p,r).damage;
      assert.equal(hit(1),n+extra);
      assert.equal(hit(0),Math.floor((3*n+1)/2)+extra);
      peak=Math.max(peak,hit(0));
    }
  }
  for(const [bonus,kit] of spells)for(let l=1;l<=levels;l++)for(let r=0;r<=rank&&r<l;r++){
    const dmg=7+Math.floor((l-1)/2)+2*r+bonus;
    assert.equal(fire(90,l,r,{kit}).amount,dmg);
    assert.deepEqual(fire(90,l,r,{kit,staff:true}),Array(3).fill(Math.ceil(dmg*0.52)));
  }
  assert.equal(peak,402);
  return {states,peak,pairs,variants:armor.length+ring.length-2};
}
