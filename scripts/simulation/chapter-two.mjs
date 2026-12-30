// Reproducible paired sample. The open arena isolates loadouts from navigation and quest progression.
import {createSimulator} from './engine.mjs';
import {data} from './rules.mjs';

const simulator=createSimulator();
const rows=[];
const runs=8;
for(const boss of ['broken_thread_knight','faceless_puppet','chroma_devourer','unfinished_self']){
  for(const weapon of ['apprentice_sword','traveler_spear',...data.HUNT_WEAPONS]){
    const hunt=data.isHuntWeapon(weapon)?{attack:2,haste:0,critical:0,finisher:0}:undefined;
    const samples=Array.from({length:runs},(_,i)=>{
      const {result}=simulator.run({seed:i+1,seconds:45,units:[
        {type:'hero',team:'A',ai:'human',level:8,at:[180,140],skillSlots:['fire','gust',data.fitsSkillWeapon('crescent',data.WEAPON_BY_ID[weapon].family)?'crescent':'dodge'],weapon,hunt},
        {type:boss,team:'B',at:[260,140]},
      ]});
      const {taken,damage,hits}=result.units[0];
      return {seed:i+1,ticks:result.ticks,winner:result.winner,reason:result.reason,taken,damage,hits};
    });
    const wins=samples.filter(s=>s.winner==='A');
    rows.push({boss,weapon,wins:wins.length,timeouts:samples.filter(s=>s.reason==='timeout').length,
      winSeconds:wins.length?+(wins.reduce((t,s)=>t+s.ticks,0)/60/wins.length).toFixed(2):null,
      meanTaken:samples.reduce((t,s)=>t+s.taken,0)/runs,samples});
  }
}
console.log(JSON.stringify({runs,rows},null,2));
