import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {handoff} from './handoff.mjs';
import {compare,suiteDigest,runSuite} from './runner.mjs';

const snapshot='benchmarks/snapshot.json';
const load=file=>JSON.parse(readFileSync(file,'utf8'));
const clean=s=>String(s??'').replace(/[\r\n|]+/g,' ').trim();
const counts=rows=>rows.reduce((n,r)=>({...n,[r.status]:(n[r.status]??0)+1}),{});
export function validate(r,tests,suite){
  if(r.version!==1||r.suite!==suite||r.changed!==false||!r.rules||
     r.rows?.length!==tests.length||tests.some((t,i)=>t.id!==r.rows[i].id||
      !['PASS','PARTIAL','UNKNOWN','UNSUPPORTED','FAIL','REGRESSION'].includes(r.rows[i].status)))
    throw Error('需要同口径、完整且运行期间规则稳定的全量报告');
}
export function matrix(r){
  const groups=Object.groupBy(r.rows,row=>row.id.split('-')[0]);
  const lines=['# 《像素尽头》能力矩阵','',
    '自动生成，勿手改。执行 `pnpm status` 核对时效。此表只覆盖已登记的场景。','',
    '规则 `'+r.rules+'` · 评测 `'+r.suite+'`','',
    [r.platform,r.arch,r.node].join(' / ')+' · '+r.rows.length+' 项 · '+JSON.stringify(counts(r.rows)),'',
    'PASS 通过 · PARTIAL 部分 · FAIL 失败 · UNKNOWN 未验证 · UNSUPPORTED 缺能力 · REGRESSION 较基线退化','',
    '|分组|达标 / 总数|未达标或未验证|','|---|---|---|',
    ...Object.entries(groups).map(([key,rows])=>{
      const gaps=rows.filter(t=>t.status!=='PASS');
      return '|'+key+'|'+(rows.length-gaps.length)+' / '+rows.length+'|'+gaps.map(t=>t.id).join('、')+'|';
    }),'','## 逐项证据','',
    '|用例|范围|能力|状态|缺口或反例|','|---|---|---|---|---|'];
  for(const row of r.rows)lines.push('|'+[row.id,row.scope,row.title,row.status,row.reason].map(clean).join('|')+'|');
  return lines.join('\n')+'\n';
}
function save(path,data){
  const tmp=path+'.'+process.pid+'.tmp';
  writeFileSync(tmp,data,{flag:'wx'});
  renameSync(tmp,path);
}
const accepted='benchmarks/baselines/accepted.json';
export function assess(report,base){
  if(report.suite!==base.suite||base.changed||base.rows.some(t=>['FAIL','REGRESSION'].includes(t.status)))
    throw Error('基线无效或口径不同');
  const rows=compare(report.rows,base.rows);
  return {...report,rows,counts:counts(rows)};
}
export function promote(report,base){
  const r=assess(report,base);
  if(r.changed||r.counts.FAIL||r.counts.REGRESSION||r.baseline!==base.rules)
    throw Error('禁止失败、退化或未经基线对照的结果覆盖基线');
  return r;
}
export async function dashboard(tests,[op,file,...extra],rules){
  const suite=await suiteDigest(tests);
  if(extra.length||(file&&!['snapshot','accept'].includes(op)))throw Error('仅 snapshot 接受全量报告路径');
  if(op==='status'){
    const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
    console.log(git('branch','--show-current'),git('rev-parse','--short','HEAD'),git('status','--porcelain')?'有本地改动':'工作区干净');
    console.log(readFileSync('STATUS.md','utf8').split('```')[0].trim());
    console.log('任务入口 TODO.md · 目标 ROADMAP.md');
    if(!existsSync(snapshot))return console.log('暂无全量快照');
  }
  if(['snapshot','accept'].includes(op)&&!file)throw Error('指定全量报告 report.json');
  const base=load(accepted);
  let r=load(file??snapshot);
  if(op==='status'&&r.suite!==suite)return console.log('评测口径已变化，需重建快照');
  validate(r,tests,suite);
  validate(base,tests,suite);
  if(op==='regression'){
    const {createSimulator}=await import('../../../../scripts/simulation/engine.mjs');
    const dir='.verify/arena-bench/regression-'+Date.now();
    r=await runSuite(tests,createSimulator(),dir,accepted,rules);
    console.log(dir,r.counts);
    validate(r,tests,suite);
    if(r.counts.FAIL||r.counts.REGRESSION)process.exitCode=1;
  }
  if(['snapshot','accept','regression'].includes(op)){
    if(r.rules!==rules)throw Error('规则已变化，请重新评测');
    r=op==='accept'?promote(r,base):assess(r,base);
    const {rows,...meta}=r;
    const compact={...meta,rows:rows.map(({id,title,scope,status,reason,observed})=>({id,title,scope,status,reason,observed}))};
    if(op==='accept')save(accepted,JSON.stringify(compact,null,2)+'\n');
    const failures=rows.filter(t=>['FAIL','REGRESSION'].includes(t.status));
    if(failures.length){
      save('benchmarks/regressions/'+Date.now()+'.json',JSON.stringify({rules,suite,failures},null,2)+'\n');
      process.exitCode=1;
    }
    save(snapshot,JSON.stringify(compact,null,2)+'\n');
    save('benchmarks/MATRIX.md',matrix(compact));
  }
  console.log(r.rules===rules?'规则摘要一致':'历史快照，规则已变化',counts(r.rows));
  if(op==='gaps')console.table(r.rows.filter(t=>t.status!=='PASS'));
  if(op==='matrix')console.log(matrix(r));
  if(['status','regression','snapshot'].includes(op))handoff(r,r.rules===rules,op!=='status'||process.argv.includes('--handoff'));
  if(op==='status'&&readFileSync('benchmarks/MATRIX.md','utf8')!==matrix(r))console.warn('矩阵与快照不同步');
}
