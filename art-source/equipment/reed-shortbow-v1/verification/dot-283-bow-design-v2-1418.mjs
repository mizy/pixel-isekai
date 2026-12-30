import {runnerImport} from 'vite';
import {resolve} from 'node:path';
import fs from 'node:fs';
const {weaponStage,WEAPON_BY_ID,attackPower}=(await runnerImport(resolve('src/data/index.ts'),{configFile:false})).module;
const {swingImpact}=(await runnerImport(resolve('src/combat/damage/swing.ts'),{configFile:false})).module;
const base=WEAPON_BY_ID.hunting_bow;
const candidate={...base,id:'reed_shortbow',name:'芦羽短弓',atkBonus:1,speed:1.02,comboScale:[.86,.86,.80],crit:.10};
const rows=[];
for(const [level,slash,power] of [[1,0,0],[4,1,0],[8,2,0],[12,3,2],[20,5,4]]){
 const row={level,slash,power};
 for(const w of [base,candidate]){
  const attack=attackPower(level,slash,power,w.atkBonus),stages=[];
  for(let i=0;i<3;i++){const st=weaponStage(w,i),normal=swingImpact(i,st,w,attack,.999),crit=swingImpact(i,st,w,attack,0),prob=w.crit+(i===2?.08:0);stages.push({stage:i+1,windup:st.hitAt/w.speed,duration:st.dur/w.speed,damage:normal.damage,critical:crit.damage,expected:(1-prob)*normal.damage+prob*crit.damage});}
  row[w.id]={attack,stages,cycleSeconds:stages.reduce((n,s)=>n+s.duration,0),expectedDamage:stages.reduce((n,s)=>n+s.expected,0)};
 }
 rows.push(row);
}
fs.writeFileSync('.verify/dot-283-bow-design-v2-1418.json',JSON.stringify({scope:'untuned design projection using existing damage rules only; same input ranks/no kit/practice/roll, stationary all-hit three-stage, not simulator battle or actual registered weapon; both bows no knockback',candidate:{id:candidate.id,atkBonus:candidate.atkBonus,speed:candidate.speed,comboScale:candidate.comboScale,crit:candidate.crit},rows},null,2)+'\n');
for(const r of rows){const a=r.hunting_bow,b=r.reed_shortbow;console.log(r.level,a.cycleSeconds.toFixed(3),b.cycleSeconds.toFixed(3),a.expectedDamage.toFixed(2),b.expectedDamage.toFixed(2),(a.expectedDamage/a.cycleSeconds).toFixed(2),(b.expectedDamage/b.cycleSeconds).toFixed(2));}
