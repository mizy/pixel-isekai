import {load} from '../workbench/frames.mjs';
import {readFileSync,writeFileSync,mkdirSync,renameSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {survey,changes} from './audit.mjs';
const {createWorldQuery,chapterOnePlan,readMapPlan,connectedTiles}=await load('world');
const data=await load('data');
const dir='.verify/maps',active='src/world/generation/chapter-one.json';
mkdirSync(dir,{recursive:true});
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const hash=p=>createHash('sha256').update(JSON.stringify(p)).digest('hex').slice(0,16);
const inspect=p=>survey(createWorldQuery('full',p),p,data,connectedTiles);
const [op,file,expected]=process.argv.slice(2);
const base=inspect(chapterOnePlan);
function serialize({features,...meta}){
  return JSON.stringify(meta,null,2).slice(0,-2)+',\n  "features": [\n'+
    features.map(f=>'    '+JSON.stringify(f)).join(',\n')+'\n  ]\n}\n';
}
function saveCandidate(plan){
  const id=hash(plan),path=dir+'/'+id+'.json';
  if(!existsSync(path))writeFileSync(path,serialize(plan),{flag:'wx'});
  else if(hash(readMapPlan(read(path)))!==id)throw Error('快照已被修改 '+path);
  return path;
}
function patch(input){
  if(input.base!==hash(chapterOnePlan))throw Error('配方底版已改变，请重新核对差异');
  const map=new Map(chapterOnePlan.features.map(f=>[f.id,f]));
  for(const key of input.remove??[])if(!map.delete(key))throw Error('未知操作 '+key);
  const seen=new Set();
  for(const feature of input.upsert??[]){
    if(seen.has(feature.id))throw Error('操作重复 '+feature.id);
    seen.add(feature.id);
    map.set(feature.id,feature);
  }
  return {...chapterOnePlan,name:input.name,features:[...map.values()]};
}
if(!['check','build','patch','adopt'].includes(op))throw Error('用法：node tools/maps/plan.mjs check | build 文件 | patch 文件 | adopt 候选文件 底版');
if(!file&&op!=='check')throw Error('需要配方或补丁文件');
if(op==='adopt'&&expected!==hash(chapterOnePlan))throw Error('请用 check 确认当前底版，adopt 候选文件 底版');
const plan=file?readMapPlan(op==='patch'?patch(read(file)):read(file)):chapterOnePlan;
const result=file?inspect(plan):base;
const diff=changes(base,result);
const path=saveCandidate(plan);
const report={base:hash(chapterOnePlan),path,name:plan.name,changed:diff.reduce((a,b)=>a+b,0),...result.report};
writeFileSync(dir+'/'+hash(plan)+'.report.json',JSON.stringify(report,null,2));
console.log({...report,errors:report.errors.slice(0,12),warnings:report.warnings.slice(0,3),
  errorCount:report.errors.length,warningCount:report.warnings.length});
if(report.errors.length)process.exitCode=1;
else if(op==='adopt'){
  if(!file||hash(readMapPlan(read(active)))!==hash(chapterOnePlan))throw Error('需要候选文件和一致的底版');
  const previous=saveCandidate(chapterOnePlan);
  const temp=active+'.'+process.pid+'.tmp';
  writeFileSync(temp,serialize(plan),{flag:'wx'});
  renameSync(temp,active);
  console.log('回退配方',previous);
}
