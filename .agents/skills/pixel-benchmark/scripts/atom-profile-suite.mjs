// One-command run of quick, batch and full using a sealed exact native asset input set.
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {combineProfiles} from './atom-profile-gate.mjs';
export const requiredProfiles=Object.freeze([{profile:'quick',bodyScope:['male','female']},{profile:'batch',bodyScope:['male','female','sturdy']},{profile:'full',bodyScope:['male','female','sturdy']}]);
const validRun=/^[a-zA-Z0-9_-]{1,75}$/;
export function nativeAssetFingerprint(root='.'){
 const paths=['public/assets/actors/catalog.json','public/assets/actors/cast.json','public/assets/actors/parts/common.json','src/assets/atlases/face-expressions.json','src/assets/atlases/bodies.json'];
 const parts='public/assets/actors/parts';for(const name of readdirSync(join(root,parts)).sort())if(/^[-a-zA-Z0-9_]+\.webp$/.test(name))paths.push(parts+'/'+name);
 const hash=createHash('sha256');
 for(const p of paths.sort()){const data=readFileSync(join(root,p));hash.update(p+'\0'+data.length+'\0');hash.update(data);}
 return {digest:hash.digest('hex'),files:paths.length};
}
export function runStableProfileSuite({label,required=requiredProfiles,capture,runProfile,readReport}){
 if(!validRun.test(label)||typeof capture!=='function'||typeof runProfile!=='function'||typeof readReport!=='function')throw Error('safe batch name and real benchmark adapters required');
 const first=capture(),reports=[],runs=[];
 function stable(){const now=capture();return now.digest===first.digest&&now.files===first.files;}
 for(const r of required){
   if(!stable())return {status:'PENDING',reason:'native asset input changed before profile',fingerprint:first,runs};
   const name=label+'-'+r.profile;
   const start=performance.now(),status=runProfile(name,r),elapsedMs=performance.now()-start;
   const report=readReport(name);
   runs.push({name,scope:r,status,elapsedMs,assetCount:report?.assetCount??0});
   if(!stable())return {status:'PENDING',reason:'native asset input changed during profile',fingerprint:first,runs};
   if(!report||report.provenance?.profile!==r.profile||JSON.stringify(report.provenance?.bodyScope)!==JSON.stringify(r.bodyScope)||!report.assets?.length)
     return {status:'PENDING',reason:'fresh exact native profile result missing or wrong scope',fingerprint:first,runs};
   reports.push(report);
 }
 const joined=combineProfiles(reports,required);
 return {...joined,fingerprint:first,runs,legacyProcessExitCodes:runs.map(r=>r.status),note:joined.note+' One stable byte-exact native target asset input fingerprint across all runs; legacy exit codes retained.'};
}
if(import.meta.url===pathToFileURL(resolve(process.argv[1]??'')).href){
 const label=process.argv[2];if(!label||!validRun.test(label))throw Error('usage: node atom-profile-suite.mjs <unique-run> [--gate|--candidate-gate]');
 const root=resolve('.verify/atoms'),out=join(root,label+'-profile-gate.json');
 for(const profile of requiredProfiles)if(existsSync(join(root,label+'-'+profile.profile)))throw Error('refusing overwrite: choose a fresh batch name');
 if(existsSync(out))throw Error('refusing overwrite of suite report');
 const report=runStableProfileSuite({label,
   capture:()=>nativeAssetFingerprint(),
   runProfile:(name,p)=>{const r=spawnSync(process.execPath,['.agents/skills/pixel-benchmark/scripts/run.mjs','atoms',name,p.profile,'--bodies='+p.bodyScope.join(',')],{stdio:'inherit'});return r.status??-1;},
   readReport:name=>{try{return JSON.parse(readFileSync(join(root,name,'quality.json')));}catch{return null;}}
 });
 mkdirSync(root,{recursive:true});writeFileSync(out,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,candidate:report.candidateEligible,formal:report.formalAccepted,total:report.assetCount,reason:report.reason,out},null,2));
 if(report.status==='PENDING'||(process.argv.includes('--gate')&&report.status!=='PASS')||(process.argv.includes('--candidate-gate')&&!['PASS','CANDIDATE_COMPLETE'].includes(report.status)))process.exitCode=1;
}
