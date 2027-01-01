import test from 'node:test';import assert from 'node:assert/strict';
import {runStableProfileSuite,requiredProfiles} from './atom-profile-suite.mjs';
const row={id:'a',slot:'face',status:'PENDING',candidateScore:99,coverage:100,candidateEligible:true,hardFailures:[],reference:{status:'candidate'}};
function run(capture,badScope=false){
 const reports=new Map();return runStableProfileSuite({label:'test',
 capture,runProfile:(name,r)=>{reports.set(name,{assetCount:1,assets:[row],provenance:{profile:r.profile,bodyScope:badScope?[]:r.bodyScope,referenceDigest:'r',animationRevision:'m'}});return 1;},readReport:name=>reports.get(name)});
}
test('all three fresh native profile scopes required; retain old runner nonzero instead of false status',()=>{
 const a=run(()=>({digest:'same',files:10}));assert.equal(a.status,'CANDIDATE_COMPLETE');assert.equal(a.candidateEligible,1);assert.equal(a.formalAccepted,0);assert.deepEqual(a.legacyProcessExitCodes,[1,1,1]);assert.equal(a.runs.length,requiredProfiles.length);
});
test('asset edits between or during profiles invalidate combined result',()=>{
 let n=0;const a=run(()=>({digest:++n<3?'same':'different',files:10}));assert.equal(a.status,'PENDING');assert.match(a.reason,/changed/);
});
test('stale wrong body scope cannot pass; reject unsafe labels',()=>{
 const a=run(()=>({digest:'a',files:10}),true);assert.equal(a.status,'PENDING');assert.match(a.reason,/wrong scope/);
 assert.throws(()=>runStableProfileSuite({label:'../bad'}));
});
import {nativeAssetFingerprint} from './atom-profile-suite.mjs';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
test('sealed input hashes cover native catalog, cast, expression metadata and actual binary sprite pages',()=>{
 const dir=mkdtempSync(join(tmpdir(),'atom-seal-'));
 try{
  for(const p of ['public/assets/actors/catalog.json','public/assets/actors/cast.json','public/assets/actors/parts/common.json','src/assets/atlases/face-expressions.json','src/assets/atlases/bodies.json','public/assets/actors/parts/a.webp','public/assets/actors/parts/b.webp']){
   const dest=join(dir,p);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,Buffer.from([1,2,3]));
  }
  const a=nativeAssetFingerprint(dir);assert.equal(a.files,7);assert.deepEqual(nativeAssetFingerprint(dir),a);
  writeFileSync(join(dir,'public/assets/actors/parts/b.webp'),Buffer.from([1,9,3]));const b=nativeAssetFingerprint(dir);assert.notEqual(b.digest,a.digest);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
