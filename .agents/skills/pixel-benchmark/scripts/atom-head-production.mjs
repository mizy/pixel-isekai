// Thin orchestration for actual head-atom production batches: authoritative source
// packing, expression compilation, native targeted validation and portrait diagnostics.
// Does not approve assets or change formal cast/runtime. Global release uses atom-profile-suite.
import {readFileSync,existsSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs';
import {resolve,join,relative,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {gateHeadHoldout} from './atom-head-holdout-gate.mjs';
import {headOutput} from './atom-head-output.mjs';
import {nativeAssetFingerprint} from './atom-profile-suite.mjs';
const safe=/^[a-z0-9_-]+$/i;
const read=p=>JSON.parse(readFileSync(p,'utf8'));
export function verifyExpressionBuild(source,generated,actors){
 if(!Array.isArray(actors)||!actors.length||new Set(actors).size!==actors.length||actors.some(x=>!safe.test(x)))throw Error('explicit unique actor IDs required');
 return actors.map(id=>{
  const key='face:dot-'+id+'-face',a=source[key],b=generated.parts?.[key];
  const valid=Array.isArray(a)&&a.length===10&&a.slice(0,8).every(Number.isFinite);
  return {id,key,valid,compiled:valid&&JSON.stringify(a)===JSON.stringify(b)};
 });
}
export function summarizeHeadRun(actors,reports,portrait,nativeRoles,holdoutContract=undefined,holdout=undefined){
 const targets=actors.flatMap(a=>['face/dot-'+a+'-face','hair/dot-'+a+'-hair']).sort();
 const profiles=reports.map(r=>{
  const index=new Map((r?.assets??[]).map(a=>[a.slot+'/'+a.id,a]));
  const rows=targets.map(id=>{const a=index.get(id);return {id,present:!!a,score:a?.candidateScore??null,eligible:a?.candidateEligible===true,coverage:a?.coverage??0,hard:a?.hardFailures?.length??null,formal:a?.status==='PASS'&&a?.reference?.status==='approved'}});
  return {profile:r?.provenance?.profile,referenceDigest:r?.provenance?.referenceDigest,animationRevision:r?.provenance?.animationRevision,bodyScope:r?.provenance?.bodyScope,exactTargetSet:index.size===targets.length&&rows.every(a=>a.present),candidate:rows.filter(a=>a.eligible&&a.coverage===100&&a.hard===0).length,formal:rows.filter(a=>a.formal).length,rows};
 });
 const missingPortrait=actors.filter(a=>!portrait?.rows?.some(r=>r.id===a));
 const observed=actors.filter(a=>{const p=portrait?.rows?.find(r=>r.id===a);return p?.status==='OBSERVED'&&p.pause===0&&p.blinkPass===true});
 const probeCovered=actors.filter(a=>{const p=portrait?.rows?.find(r=>r.id===a);return p?.negatives?.length>0&&p.negatives.every(n=>n.applied===true&&n.matched===true&&['REVIEW','OBSERVED'].includes(n.expected));});
 const stableReference=profiles.length===2&&profiles[0].referenceDigest&&profiles[0].animationRevision&&profiles.every(p=>p.referenceDigest===profiles[0].referenceDigest&&p.animationRevision===profiles[0].animationRevision);
 const nativeValid=actors.filter(a=>{const x=nativeRoles?.actors?.find(r=>r.id===a);return nativeRoles?.castUnchanged===true&&x?.compared>0&&x.bodyStable===x.compared&&x.faceVisible===x.compared&&(x.hairVisible===x.compared||x.hatPresent===x.compared);});
 const profilesExact=['batch','full'].every(k=>profiles.some(p=>p.profile===k&&JSON.stringify(p.bodyScope)===JSON.stringify(['male','female','sturdy'])&&p.exactTargetSet));
 const independentHoldout=gateHeadHoldout(actors,holdoutContract,holdout);
 return {status:['OBSERVED','NOT_DECLARED'].includes(independentHoldout.status)&&stableReference&&profilesExact&&profiles.every(p=>p.candidate===targets.length)&&observed.length===actors.length&&probeCovered.length===actors.length&&nativeValid.length===actors.length?'CANDIDATE_COMPLETE':'REVIEW',targets,profiles,stableReference:!!stableReference,nativeRoles:{valid:nativeValid},portrait:{observed,probeCovered,missing:missingPortrait,diagnosticOnly:true},independentHoldout,note:'Only targeted candidate quality; run sealed full-catalogue and approved formal reference separately.'};
}
if(import.meta.url===pathToFileURL(resolve(process.argv[1]??'')).href){
 const [dir,label,...args]=process.argv.slice(2),root=resolve('art-source/chapter-one'),batch=resolve(dir??''),rel=relative(root,batch);
 if(!dir||!label||!safe.test(label)||!rel||rel.includes(sep)||rel.startsWith('..')||!safe.test(rel))throw Error('usage: atom-head-production.mjs <art-source/chapter-one/batch> <unique-label> --actors=id,id [--prepare] [--python=path] [--candidate-gate]');
 const flag=k=>args.find(x=>x.startsWith('--'+k+'='))?.slice(k.length+3);
 const actors=flag('actors')?.split(',')??[];
 verifyExpressionBuild({}, {}, actors);
 const out=resolve('.verify/atoms',label+'-head-production.json');if(existsSync(out)||['batch','full'].some(p=>existsSync(resolve('.verify/atoms',label+'-'+p))))throw Error('choose unique production run');
 if(realpathSync(batch)!==batch)throw Error('unsafe batch path');
 const contractPath=join(batch,'head-quality-contract.json');if(existsSync(contractPath)&&realpathSync(contractPath)!==contractPath)throw Error('unsafe declared head contract');
 const declared=existsSync(contractPath)?read(contractPath):rel==='A-fourth-heads-throughput-v2'?null:undefined;
 const evidence=declared!==undefined?resolve('.verify/atoms',label+'-head-evidence'):null;
 if(evidence){const evidenceBase=resolve('.verify/atoms');mkdirSync(evidenceBase,{recursive:true});if(realpathSync(evidenceBase)!==evidenceBase||existsSync(evidence))throw Error('choose a fresh safe evidence run');mkdirSync(evidence);headOutput(label,null);}
 let steps=[];
 function run(stage,binary,params,allowFailure=false){const env={...process.env};if(evidence)env.DOT_HEAD_RUN=label;else delete env.DOT_HEAD_RUN;const t=performance.now(),r=spawnSync(binary,params,{stdio:'inherit',env});steps.push({stage,elapsedMs:performance.now()-t,exit:r.status??-1});if(r.status!==0&&!allowFailure)throw Error(stage+' failed');return r.status===0;}

 const targets=actors.flatMap(a=>['face/dot-'+a+'-face','hair/dot-'+a+'-hair']);
 if(args.includes('--prepare')){
  const py=flag('python')??process.env.PYTHON??'python3';
  run('source-pack',py,[join(batch,'pack.py')]);
  run('source-landmarks',py,[join(batch,'landmarks.py')]);
  run('compile-catalogue',process.execPath,['.agents/skills/pixel-character-factory/scripts/pack-parts.mjs']);
  run('compile-expressions',process.execPath,['.agents/skills/pixel-character-factory/scripts/appearance.mjs']);
 }
 const expressions=verifyExpressionBuild(read('art-source/actor-parts/expressions/parts.json'),read('src/assets/atlases/face-expressions.json'),actors);
 if(expressions.some(x=>!x.compiled))throw Error('missing or stale expression atlas: '+JSON.stringify(expressions));
 const fingerprint=nativeAssetFingerprint();
 const assertStable=()=>{const now=nativeAssetFingerprint();if(now.digest!==fingerprint.digest||now.files!==fingerprint.files)throw Error('native asset input changed during production check');};
 let holdout;
 if(declared!==undefined){
  const valid=declared?.schema==='head-quality-contract-v1'&&declared?.holdout==='native-hair-rim-v1'&&JSON.stringify([...declared.actors??[]].sort())===JSON.stringify([...actors].sort());
  const script=join(batch,'check-hair-holdout.mjs');
  if(valid&&existsSync(script)&&realpathSync(script)===script){run('independent-native-hair-holdout',process.execPath,[script],true);assertStable();const path=join(evidence,'hair-holdout.json');if(existsSync(path))holdout=read(path);}
  const independentHoldout=gateHeadHoldout(actors,declared,holdout);
  if(independentHoldout.status!=='OBSERVED'){const report={schema:'head-production-v1',status:'REVIEW',independentHoldout,targets,fingerprint,expressions,steps,measuredStepMs:steps.reduce((n,r)=>n+r.elapsedMs,0),note:'Independent declared holdout not complete; skipped later checks.'};writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,independentHoldout,out}));process.exitCode=1;process.exit();}
 }
 run('native-portrait',process.execPath,[join(batch,'portrait-check.mjs'),'--placement-probes']);
 assertStable();run('native-role',process.execPath,[join(batch,'native-check.mjs')]);assertStable();
 for(const p of ['batch','full']){run('profile-'+p,process.execPath,['.agents/skills/pixel-benchmark/scripts/run.mjs','atoms',label+'-'+p,p,'--bodies=male,female,sturdy','--asset='+targets.join(',')]);assertStable();}
 const reports=['batch','full'].map(p=>read(resolve('.verify/atoms',label+'-'+p,'quality.json'))),portrait=read(join(evidence??join(batch,'preview'),'portraits/placement-report.json'));
 const report={schema:'head-production-v1',...summarizeHeadRun(actors,reports,portrait,read(join(evidence??join(batch,'preview'),'report.json')),declared,holdout),fingerprint,expressions,steps,measuredStepMs:steps.reduce((n,r)=>n+r.elapsedMs,0)};
 mkdirSync(resolve('.verify/atoms'),{recursive:true});writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({status:report.status,targets:report.targets.length,candidates:report.profiles.map(p=>p.candidate),measuredStepMs:report.measuredStepMs,out},null,2));
 if(args.includes('--candidate-gate')&&report.status!=='CANDIDATE_COMPLETE')process.exitCode=1;
}
