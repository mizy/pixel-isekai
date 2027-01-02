import {rulesDigest} from '../../../../scripts/simulation/evidence.mjs';
import { runSuite } from './runner.mjs';
if (process.argv[2] === "scenes") {
  const {runScenes}=await import("./scenes.mjs");
  await runScenes(process.argv.slice(3));
} else if (process.argv[2] === "character-motion") {
  const {audit}=await import('./standard-motion.mjs');
  const {trials}=await import('../../pixel-character-factory/scripts/standard/outfits.mjs');
  const {mkdirSync,writeFileSync}=await import('node:fs');
  const result=await audit(trials);
  mkdirSync('.verify/trio/v2',{recursive:true});
  writeFileSync('.verify/trio/v2/motion.json',JSON.stringify(result,null,2)+'\n');
  console.log(result.rows.length,'clips',result.samples,'samples',result.failures.length,'failures','.verify/trio/v2/motion.json');
  if(result.failures.length){console.table(result.failures.slice(0,20));process.exitCode=1;}
} else if (process.argv[2] === "crowd") {
  const {runCrowd}=await import('./crowd.mjs');
  await runCrowd(process.argv.slice(3));
} else if (process.argv[2] === "characters") {
  const {runCharacters}=await import('./characters.mjs');
  await runCharacters(process.argv.slice(3));
} else if (process.argv[2] === "atoms") {
  const { benchmarkAtoms } = await import("./atoms.mjs");
  const [name, ...options] = process.argv.slice(3);
  let profile='quick',targets=[],gate=false,cache=false,bodyScope=['male','female'];
  for(const option of options){
    if(['quick','batch','full'].includes(option))profile=option;
    else if(option.startsWith('--asset='))targets.push(...option.slice(8).split(',').filter(Boolean));
    else if(option==='--gate')gate=true;
    else if(option==='--cache')cache=true;
    else if(option.startsWith('--bodies='))bodyScope=option.slice(9).split(',');
    else throw Error('Unknown atoms option: '+option);
  }
  if(new Set(targets).size!==targets.length)throw Error('Duplicate atom target');
  if(cache){
    if(!name||!targets.length)throw Error('--cache requires a named targeted run');
    const started=performance.now();
    const {cacheFingerprint,restoreTargetCache,saveTargetCache}=await import('./atom-cache.mjs');
    const key=cacheFingerprint(targets,profile,bodyScope);
    if(!restoreTargetCache(name,key,{gate,started})){
      await benchmarkAtoms(name,profile,{targets,gate,bodyScope});
      saveTargetCache(name,key);
    }
  }else await benchmarkAtoms(name,profile,{targets,gate,bodyScope});
} else {
const before=rulesDigest();
const { createSimulator }=await import('../../../../scripts/simulation/engine.mjs');
const { battle }=await import('./battle.mjs');
const { systems }=await import('./world.mjs');
const { scale }=await import('./scale.mjs');

const {entities}=await import('./entities.mjs');
const {rules}=await import('./rules.mjs');
const {lifeTrials}=await import('./life.mjs');
const {residentTrials}=await import('./resident-trials.mjs');
const goals=[
  ['PHY-004','击飞撞墙与连撞伤害','缺少角色二次冲击配对场景'],
  ['ENV-004','雨天降低火势、冰封河流形成通路','缺少天气、地表与通行联动测量'],
  ['CBT-006','反伤链有界、吸血排除过杀','缺少可编组的反伤和吸血对照'],
].map(([id,title,gap])=>({id,title,gap,status:'UNKNOWN',scope:'理想目标'}));
const all=[...battle,...systems,...residentTrials,...lifeTrials,...entities,...rules,...scale,...goals];
const args=process.argv.slice(2);
if(['matrix','gaps','status','regression','snapshot'].includes(args[0])){
  const {dashboard}=await import('./dashboard.mjs');
  await dashboard(all,args,before);
  process.exitCode??=0;
}else{
if(args[0]==='physics')args[0]='--physics';
else if(args[0]&&(/^[A-Z]+-\d{3}$/.test(args[0])||['all','quick','ai','life','perf','rules','entities','list'].includes(args[0])))args[0]='--'+args[0];
const profile=args[0]?.startsWith('--')?args.shift().slice(2):'all';
const profiles={
  all:()=>true,
  physics:t=>t.id.startsWith("PHY-"),
  quick:t=>!['MIC','PER'].includes(t.id.split('-')[0]),
  entities:t=>/^(ECS|MIC|GRD|CCD)-/.test(t.id),
  rules:t=>/^(EQP|ENV|FX|PHY|CBT)-/.test(t.id),
  life:t=>t.id.startsWith('LIFE-'),
  ai:t=>/^(AI|NPC|LIFE|WRD|SIM)-/.test(t.id),
  legacy:t=>['PER-008','PER-004','PER-005'].includes(t.id),
  perf:t=>/^(MIC|PER)-/.test(t.id),
};
if(profile==='list'){
  console.table(all.map(({id,title,scope})=>({id,title,scope})));
  process.exit(0);
}
const tests=Object.hasOwn(profiles,profile)?all.filter(profiles[profile]):all.filter(t=>t.id===profile);
if(profile==='legacy')tests.sort((a,b)=>['PER-008','PER-004','PER-005'].indexOf(a.id)-['PER-008','PER-004','PER-005'].indexOf(b.id));
if(!tests.length||args.length>2||args.some(x=>x.startsWith('--')))throw Error('使用 --list 查看组别和 ID');
const [folder='.verify/arena-bench/'+(profile==='all'?'latest':profile),baseline]=args;
const report=await runSuite(tests,createSimulator(),folder,baseline,before);
if(profile==='legacy'){
  for(const {metrics:{units,elapsedMs,hits},reason,status} of report.rows){
    if(status==='FAIL')console.error(reason);
    else console.log(JSON.stringify({units,elapsedMs,hits}));
  }
}else{
  console.table(report.rows.map(({id,title,status})=>({id,title,status})));
  console.log(report.counts,folder+'/report.md');
}
if(report.changed)console.error('运行期间规则源码变化，请重跑');
if(report.changed||report.counts.FAIL||report.counts.REGRESSION)process.exitCode=1;
}
}
