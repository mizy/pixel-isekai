import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { data as D } from '../../scripts/simulation/rules.mjs';

// Workbench CLI shares the arena adapter. A scripted actor is a fully taught test subject.
export function proveSkills(id) {
  const sim=createSimulator();
  if(id && !D.isActiveSkillId(id))throw Error('未知技能 ID');
  return (id?[id]:D.ACTIVE_SKILL_IDS).map(skill=>{
    const def=D.ACTIVE_SKILL_BY_ID[skill];
    const skillSlots=[...new Set([skill,'fire','dodge','parry'])].filter(s=>s!=='rewrite').slice(0,3);
    const {replay}=sim.run({seconds:Math.max(2,Math.ceil(def.windup+1)),seed:10,units:[
      {type:'hero',team:'A',at:[240,160],level:Math.max(3,def.level??1),practice:{from:1,encounters:0,recent:[]},weapon:'apprentice_sword',
        skillSlots,brush:skill==='rewrite',input:[[1,0,0,skill]]},
      {type:'goblin',team:'B',ai:'dummy',at:[240+(def.action?.kind==='launch'?60:def.action?.kind==='pulse'?Math.min(36,def.action.radius-2):36),160]},
    ]},{replay:true});
    const events=replay.events.filter(e=>e.actor===0);
    const release=events.find(e=>e.kind==='release'&&e.value===skill);
    if(!release||events.some(e=>e.kind==='rejected'))throw Error('施放未通过 '+skill);
    return {skill,release:release.tick,contacts:events.filter(e=>e.kind==='hit'||e.kind==='crit')
      .map(({tick,value})=>({tick,damage:value}))};
  });
}
