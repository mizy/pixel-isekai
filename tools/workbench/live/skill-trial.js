import { skillRelease } from '../../../src/effects/index.ts';
import { createFighter } from '../../../src/application/index.ts';
import { createBattlePhysics, resolveMonsterHit } from '../../../src/combat/index.ts';
import { WEAPON_BY_ID, SIMULATION_HZ, ACTIVE_SKILL_BY_ID as catalog } from '../../../src/data/index.ts';

// Each replay owns a fresh fighter and world. Controls change the input, never the result.
export function runSkillTrial(id, { rank=0, distance, angle=0, blocked=false, interrupt=false,
  learned=true, level=3, practice={from:1,encounters:0,recent:[]}, candidate, boss=false }={}) {
  const def=catalog[id];
  if (!def?.action || !Number.isInteger(rank) || rank<0 || rank>3) throw Error('技能或强化等级无效');
  distance ??= def.action.kind==='pulse'?36:60;
  const dt=1/SIMULATION_HZ, x=200, y=200;
  const target={x:x+Math.cos(angle)*distance, y:y+Math.sin(angle)*distance,
    kind:boss?'goblin_king':'goblin', dead:false,hp:100};
  const wall=(a,b)=>blocked && (a-x)*Math.cos(angle)+(b-y)*Math.sin(angle)>12;
  const physics=createBattlePhysics(), frames=[], hits=[], terrain=[];
  physics.on(event=>{if(['impact','destroyed','rest'].includes(event.kind))terrain.push({tick,event});});
  let tick=0, release=null, result, fighter;
  function hit(amount,source,options) {
    const {applied:damage}=resolveMonsterHit(target,{x,y},source,amount,options);
    const {stun=0,physical}=options;
    const part=physical?.part;
    target.hp-=damage;
    target.dead=target.hp<=0;
    hits.push({tick,damage,stun,part,...(physical && {physical})});
  }
  const noop=()=>{};
  try {
    fighter=createFighter({
      x,y,level,practice,weapon:WEAPON_BY_ID.apprentice_sword,brush:false,
      initial:{hp:60,mp:1e5,exp:0,dir:'right',fireLearned:false,lessons:learned?[id]:[]},
      skillSlots:[id,'parry','dodge'], ranks:{[id]:rank},
      candidate:candidate?{...candidate,id}:undefined,
    },{
      physics,physicsOwner:0,activeMonsters:()=>[target],
      activeCollision:()=>({isSolidAt:wall,moveWithCollision:noop}),
      damageMonster:(_,raw,source,options)=>hit(fighter.outgoingDamage(source,raw,options.practice),source,options),
      audio:{play:noop,battle:noop},onSwing:noop,onRelease:()=>{release=tick;},
      addShake:noop,spawnSlashArc:noop,
    });
    const before=fighter.read().mp;
    const duration=(candidate?.windup??def.windup)+(def.action.kind==='pulse'?1.8+rank*.2:1.23);
    for(tick=1;tick<=Math.ceil(duration*SIMULATION_HZ);tick++){
      physics.track([target],true);
      const accepted=fighter.step(dt,{aim:target,target,action:tick===1?id:undefined});
      if(tick===1){
        result=accepted;
        if(interrupt)fighter.interrupt();
      }
      physics.advance(dt,[target],wall,()=>true,(_,m,contact,damage)=>hit(damage,'physical',{physical:contact}));
      const {mp,pending}=fighter.read();
      frames.push({tick,mp,pending,hp:target.hp,cooldown:fighter.cooldown(id),
        props:physics.read().map(({x,y,z,trailAngle})=>({x,y,z,trailAngle,appearance:'stone'}))});
    }
    const releaseCue=release?skillRelease({x,y},candidate?.radius??def.action.radius,wall):undefined;
    return {id,result,release,releaseCue,hits,terrain,frames,hz:SIMULATION_HZ,spent:before-frames[0].mp,x,y,target};
  } finally {
    fighter?.dispose();
    physics.dispose();
  }
}
