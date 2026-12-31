import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { resolve } from 'node:path';
import { firstDifference, rulesDigest } from '../../../../scripts/simulation/evidence.mjs';

const json = (path, data) => writeFile(path, JSON.stringify(data)+'\n');
const escape = s => String(s).replaceAll('|','/').replaceAll('\n',' ');

export async function evaluate(test, sim, dir, rules) {
  const { id, title, scope, gap, run } = test;
  const row = {id,title,scope,metrics:{},evidence:[]};
  if (!run) return {...row,status:test.status??'UNKNOWN',reason:gap};
  const recordings=[],inputs=[];
  const attempt=spec=>{inputs.push(structuredClone(spec));return sim.run(spec).result};
  const ctx={
    metrics:row.metrics,
    play(spec) {
      inputs.push(structuredClone(spec));
      const r=sim.run(spec,{replay:true}).replay;
      recordings.push(r);
      return r;
    },
    compare(a,b) {
      const diff=firstDifference(a,b);
      if(diff) throw Error('回放分歧 '+JSON.stringify(diff));
      if(!isDeepStrictEqual(a.bodyEvents,b.bodyEvents)){
        const i=(a.bodyEvents??[]).findIndex((e,i)=>!isDeepStrictEqual(e,b.bodyEvents?.[i]));
        throw Error('物理事件分歧 '+(i<0?(a.bodyEvents?.length??0):i));
      }
    },
    simulate:attempt, reject:attempt,
  };
  try {
    const result=await run(ctx);
    const reason=result?.reason??gap;
    row.status=result?.status??(reason?'PARTIAL':'PASS');
    if(reason)row.reason=reason;
  } catch(error) {
    row.status='FAIL';
    row.reason=error.message;
    row.stack=error.stack;
    row.inputs=inputs;
    if(inputs.length){
      row.reproduce=id+'.inputs.json';
      await json(resolve(dir,row.reproduce),inputs);
    }
    if(!recordings.length&&scope==='无渲染压力'&&inputs.length){
      try{ctx.play(inputs[0])}catch(e){row.recordingError=e.message}
    }
  }
  if(row.status==='FAIL'||test.sample){
    for(const [i,replay] of recordings.entries()){
      const file=id+'-'+i+'.replay.json';
      await json(resolve(dir,file),{...replay,rules});
      row.evidence.push(file);
    }
  }
  return row;
}

export function compare(rows, previous=[]) {
  const old=new Map(previous.map(r=>[r.id,r]));
  const results=rows.map(r=>{
    const prior=old.get(r.id);
    old.delete(r.id);
    const regression=prior && (prior.status==='PASS'||prior.status==='REGRESSION') && r.status!=='PASS';
    return regression?{...r,status:'REGRESSION',observed:r.status}:r;
  });
  for(const row of old.values()) if(['PASS','REGRESSION'].includes(row.status))
    results.push({id:row.id,title:row.title,scope:row.scope,status:'REGRESSION',reason:'基准用例缺失'});
  return results;
}

export async function suiteDigest(tests){
  const fingerprint=createHash('sha256');
  for(const name of ['battle','resident-trials','world','scale','entities','rules','run','runner'])
    fingerprint.update(await readFile(new URL('./'+name+'.mjs',import.meta.url)));
  return fingerprint.update(JSON.stringify(tests.map(t=>t.id))).digest('hex');
}
export async function runSuite(tests,sim,folder,baseline,before=rulesDigest()) {
  const suite=await suiteDigest(tests);
  if(baseline&&resolve(baseline)===resolve(folder,'report.json'))throw Error('输出不能覆盖基线');
  const previous=baseline?JSON.parse(await readFile(baseline,'utf8')):null;
  if(previous && (previous.suite!==suite||previous.changed||previous.version!==1||!Array.isArray(previous.rows))) throw Error('基准报告版本、用例或测量口径不一致，不能比较');
  const ids=new Set();
  for(const t of tests) {
    if(!/^[A-Z]+-\d{3}$/.test(t.id)||ids.has(t.id)||(!t.run&&!t.gap))throw Error('Invalid case '+t.id);
    ids.add(t.id);
  }
  const dir=resolve(folder);
  await mkdir(dir,{recursive:true});

  const rows=[];
  for(const test of tests) rows.push(await evaluate(test,sim,dir,before));
  const results=compare(rows,previous?.rows);
  for(const row of results) {
    const old=previous?.rows.find(r=>r.id===row.id);
    if(old?.metrics?.elapsedMs && row.metrics?.elapsedMs)
      row.metrics.deltaMs=Number((row.metrics.elapsedMs-old.metrics.elapsedMs).toFixed(2));
  }
  const counts={};
  for(const r of results)counts[r.status]=(counts[r.status]??0)+1;
  const changed=before!==rulesDigest();
  const report={version:1,suite,rules:before,changed,node:process.version,platform:process.platform,arch:process.arch,
    baseline:previous?.rules??null,counts,rows:results};
  await json(resolve(dir,'report.json'),report);
  const summary={};
  for(const r of results){
    const group=r.id.split('-')[0];
    const totals=summary[group]??={};
    totals[r.status]=(totals[r.status]??0)+1;
  }
  const lines=['# 竞技场能力 Benchmark','',JSON.stringify(counts),'',
    '环境 '+[report.platform,report.arch,report.node].join(' / '),'',
    '## 按能力分组','',...Object.entries(summary).map(([k,v])=>'- '+k+' '+JSON.stringify(v)),'',
    '## 需要跟进','',...results.filter(r=>r.status!=='PASS').map(r=>'- '+r.status+' '+r.id+' '+escape(r.reason??'')),'',
    '## 明细','',
    '规则摘要 `'+before+'`',changed?'运行期间源码改变，请重新运行。':'','',
    '| 用例 | 范围 | 目标 | 结果 | 数据 | 缺口与证据 |','|---|---|---|---|---|---|'];
  for(const r of results){
    const files=(r.evidence??[]).map(f=>'[回放]('+f+')').join(' ')+(r.reproduce?' [输入]('+r.reproduce+')':'');
    lines.push('| '+[r.id,r.scope,r.title,r.status,JSON.stringify(r.metrics??{}), (r.reason??'')+' '+files].map(escape).join(' | ')+' |');
  }
  await writeFile(resolve(dir,'report.md'),lines.join('\n')+'\n');
  return report;
}
