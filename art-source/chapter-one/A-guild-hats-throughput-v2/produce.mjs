// Fresh actual hat gate, then targeted two-profile scoring; no writing historical evidence.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {gateHeadwear} from '../../../.agents/skills/pixel-benchmark/scripts/atom-headwear-gate.mjs';
import {nativeAssetFingerprint} from '../../../.agents/skills/pixel-benchmark/scripts/atom-profile-suite.mjs';
const label=process.argv[2];assert(/^[a-zA-Z0-9_-]{1,75}$/.test(label??''),'explicit safe unique run');
const here=new URL('./',import.meta.url),root='.verify/atoms/',rdir=root+label+'-hat-evidence/',reportPath=root+label+'-hat-production.json',contract=JSON.parse(readFileSync(new URL('hat-contract.json',here)));
for(const f of [rdir,reportPath,root+label+'-batch',root+label+'-full'])assert(!existsSync(f),'refuse overwrite '+f);
const fingerprint=nativeAssetFingerprint(),steps=[],start=performance.now();
const assertStable=()=>assert.deepEqual(nativeAssetFingerprint(),fingerprint,'native inputs changed');
const run=(stage,args,env=process.env)=>{const t=performance.now(),r=spawnSync(process.execPath,args,{env,stdio:'inherit'});steps.push({stage,ms:performance.now()-t,exit:r.status});assertStable();return r.status;};
const status=run('independent-native', [new URL('check-native.mjs',here).pathname],{...process.env,DOT_HAT_RUN:label});
const native=existsSync(rdir+'native-hat-quality.json')?JSON.parse(readFileSync(rdir+'native-hat-quality.json')):null;
const gate=gateHeadwear(contract,native),profiles=[];
if(status===0&&gate.status==='OBSERVED')for(const profile of ['batch','full']){
 const exit=run(profile,['.agents/skills/pixel-benchmark/scripts/run.mjs','atoms',label+'-'+profile,profile,'--bodies=male,female,sturdy','--asset='+contract.hats.map(x=>'hat/'+x).join(',')]);
 const q=JSON.parse(readFileSync(root+label+'-'+profile+'/quality.json'));
 const rows=q.assets.map(a=>({id:a.id,score:a.candidateScore,coverage:a.coverage,eligible:a.candidateEligible,hard:a.hardFailures.length,formal:a.status==='PASS'}));
 const valid=exit===0&&q.provenance.profile===profile&&JSON.stringify(q.provenance.bodyScope)===JSON.stringify(['male','female','sturdy'])&&rows.length===contract.hats.length&&contract.hats.every(id=>rows.some(a=>a.id===id&&a.eligible&&a.coverage===100&&a.hard===0));
 profiles.push({profile,reference:q.provenance.referenceDigest,animation:q.provenance.animationRevision,valid,rows});
}
const final=gate.status==='OBSERVED'&&profiles.length===2&&profiles.every(p=>p.valid&&p.reference===profiles[0].reference&&p.animation===profiles[0].animation)?'CANDIDATE_COMPLETE':'REVIEW';
const receipt={schema:'headwear-production-v1',status:final,fingerprint,gate,profiles,steps,elapsedMs:performance.now()-start,note:'Prepared source only, independent actual native gate first; no source generation, formal approval or full library regression included.'};
writeFileSync(reportPath,JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(receipt);if(final!=='CANDIDATE_COMPLETE')process.exitCode=1;
