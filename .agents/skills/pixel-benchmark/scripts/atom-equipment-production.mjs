// One-command, read-only candidate gate for already-prepared fictional equipment artwork.
// No source creation, official registry or approval. Prior evidence is not rewritten.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync,realpathSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {auditEquipmentSprites} from './atom-equipment-visual.mjs';
import {equipmentOutput} from './atom-equipment-output.mjs';
const key=p=>[p.top,p.lower,p.density].join('/');
const good=(c,m)=>{if(!c)throw Error(m)};
const exact=(a,b)=>{try{assert.deepEqual(a,b);return true;}catch{return false;}};
export function gateEquipment(staticReport,nativeReport,oldStatic,oldNative){
 const errors=[],check=(c,m)=>{if(!c)errors.push(m)};
 const all=staticReport?.rows??[],pairs=staticReport?.pairs??[],groups=nativeReport?.records?.flatMap(r=>r.groups)??[];
 check(staticReport?.schema==='equipment-visual-structural-v1'&&all.length>0&&all.length===staticReport?.count,'static schema/count');
 check(staticReport?.observed===all.length&&staticReport?.failed===0&&all.every(r=>r.status==='OBSERVED'&&r.structuralScore===100),'static hard gate');
 check(pairs.length>0&&pairs.length===staticReport?.pairCount&&staticReport?.failedPairs===0&&pairs.every(p=>p.connectedAtSocket),'shared-density contact');
 const pmap=new Map(pairs.map(p=>[key(p),p])),gmap=new Map(groups.map(g=>[key(g),g]));
 check(pmap.size===pairs.length&&gmap.size===groups.length&&pmap.size===gmap.size&&[...pmap.keys()].every(k=>gmap.has(k)),'exact native group coverage');
 const frames=groups.reduce((n,g)=>n+g.frames,0);
 check(nativeReport?.frames===frames&&nativeReport?.pairs===groups.length&&nativeReport?.allNativeNonEmpty===true&&nativeReport?.nonHeldLayerStable===true&&nativeReport?.mzIssues===0&&nativeReport?.maxGrip<1e-5&&nativeReport?.maxTip<1e-5&&nativeReport?.pixelGripMissing===0&&nativeReport?.maxPixelGrip<=1.5&&nativeReport?.pixelGripObserved===frames,'native summary');
 for(const g of groups){const p=pmap.get(key(g)),expected=p?.family==='sword'?144:p?.family==='staff'?48:null;check(expected!==null&&g.frames===expected&&g.nonEmpty===expected&&g.pixelGripObserved===expected&&g.pixelGripMissing===0&&g.mzIssues===0&&g.maxGrip<1e-5&&g.maxTip<1e-5&&g.maxPixelGrip<=1.5&&g.maxBodyDrift<1e-5,'native group '+key(g));}
 check(staticReport?.negative?.length>=2&&staticReport.negative.every(n=>n.detected===true&&n.result==='FAIL'),'static real negatives');
 check(nativeReport?.negative?.length>=2&&nativeReport.negative.every(n=>n.actualExternalPose===true&&n.issues.some(i=>i.code==='attachment'))&&nativeReport?.pixelOnlyNegative?.detected===true,'native real negatives');
 const oldRows=oldStatic?.rows??[],oldPairs=oldStatic?.pairs??[],oldGroups=oldNative?.records?.flatMap(r=>r.groups)??[];
 check(oldRows.length>0&&oldPairs.length>0&&oldPairs.length===oldGroups.length,'nonempty prior pinned receipt');
 for(const old of oldRows){const row=all.find(r=>r.id===old.id);check(!!row&&['samples','structuralScore','status','geometry','texture','socket','grip','seam','densityBoundsSpread'].every(k=>exact(row[k],old[k])),'prior component '+old.id);}
 for(const old of oldPairs)check(exact(pmap.get(key(old)),old),'prior static pair '+key(old));
 for(const old of oldGroups)check(exact(gmap.get(key(old)),old),'prior native group '+key(old));
 return {status:errors.length?'REVIEW':'CANDIDATE_COMPLETE',errors,current:{parts:all.length,pairs:pairs.length,frames},baseline:{parts:oldRows.length,pairs:oldPairs.length,frames:oldGroups.reduce((n,r)=>n+r.frames,0)},newParts:all.length-oldRows.length,newPairs:pairs.length-oldPairs.length,newFrames:frames-oldGroups.reduce((n,r)=>n+r.frames,0),note:'Post-source candidate quality only; formal runtime and art approval are separate.'};
}
const folder=/^A-[a-zA-Z0-9-]{1,100}$/;
const read=(p)=>JSON.parse(readFileSync(p));
const digest=x=>createHash('sha256').update(x).digest('hex');
function safeFile(base,rel){good(typeof rel==='string'&&!rel.startsWith('/')&&!rel.includes('\\'),'relative file required');const root=realpathSync(base),path=resolve(root,rel);good(path.startsWith(root+sep)&&realpathSync(path)===path&&statSync(path).isFile(),'unsafe file '+rel);return path;}
export async function validateSources(root,manifest){
 const out=[];
 for(const a of manifest.items){
  const src=safeFile(root,a.source),raw=safeFile(root,a.raw);
  good(digest(readFileSync(src))===a.sourceSha256,'source hash mismatch '+a.id);
  const img=await loadImage(raw);good(exact([img.width,img.height],a.sourceSize),'raw source dimension mismatch '+a.id);
  const ds=a.density,scale=a.sourcePixelsPerLogicalPixel;good(Array.isArray(ds)&&ds.length>0&&ds.every(d=>Number.isInteger(d)&&d>0&&scale>=d),'source density insufficient '+a.id);
  const files=[];
  for(const d of ds){const path=safeFile(root,a.art[String(d)]),pixels=await loadImage(path);good(exact([pixels.width,pixels.height],a.logicalCanvas.map(n=>n*d)),'invalid output image size '+a.id+'/'+d);files.push({density:d,sha256:digest(readFileSync(path))});}
  out.push({id:a.id,sourceSha256:a.sourceSha256,rawSha256:digest(readFileSync(raw)),sourceSize:a.sourceSize,sourcePixelsPerLogicalPixel:scale,files});
 }
 return out;
}
export async function preflightEquipment(root,manifest,family){
 const items=manifest.items.map(a=>({id:a.id,family,role:a.role,canvas:a.logicalCanvas,socket:a.visualSocket,grip:a.gripAnchor,densities:[1]})),images=new Map();
 for(const a of manifest.items){const im=await loadImage(safeFile(root,a.art['1'])),c=createCanvas(im.width,im.height),g=c.getContext('2d');g.drawImage(im,0,0);images.set(a.id+'/1',{width:im.width,height:im.height,data:g.getImageData(0,0,im.width,im.height).data});}
 const r=auditEquipmentSprites(items,images);return {count:r.count,observed:r.observed,pairCount:r.pairCount,failedPairs:r.failedPairs,rows:r.rows,gate:r.observed===r.count&&r.failedPairs===0?'CANDIDATE':'REVIEW'};
}
export function parseEquipmentProductionArgs(argv){
 const [run,...args]=argv;if(!/^[a-zA-Z0-9_-]{1,80}$/.test(run??''))throw Error('named fresh run required');
 const batches=[];let baseline=null;
 for(const a of args){
  if(a.startsWith('--batch=')){const [name,family,...extra]=a.slice(8).split(':');if(extra.length||!folder.test(name)||!['sword','staff'].includes(family))throw Error('explicit --batch=folder:family required');batches.push([name,family]);}
  else if(a.startsWith('--baseline=')&&baseline===null){baseline=a.slice(11);if(!folder.test(baseline))throw Error('invalid baseline folder');}
  else throw Error('unknown option '+a);
 }
 good(baseline&&batches.length&&new Set(batches.map(x=>x[0])).size===batches.length,'unique batches and independent baseline required');
 return {run,batches,baseline};
}
async function execute(options){
 const start=performance.now(),root=resolve('art-source/chapter-one'),baseDir=resolve('.verify/equipment-production'),out=resolve(baseDir,options.run);
 mkdirSync(baseDir,{recursive:true});good(!existsSync(out),'run already exists; preserve evidence and choose another label');mkdirSync(out);
 const steps=[],sources=[],preflight=[];
 try{
 equipmentOutput(options.run,null);const before=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),animationDir=realpathSync(resolve('node_modules/mz-animate')),animationRevision=execFileSync('git',['-C',animationDir,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
 const dirty=execFileSync('git',['-C',animationDir,'status','--porcelain'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
 // The isolated published checkout intentionally links installed node_modules;
 // permit only that dependency directory, never uncommitted engine source.
 good(dirty.every(s=>s==='?? node_modules')&&(!dirty.length||statSync(resolve(animationDir,'node_modules')).isDirectory()),'MZ dependency contains uncommitted source');

 const toolPaths=[...['atom-equipment-production.mjs','atom-equipment-output.mjs','atom-equipment-visual.mjs'].map(n=>resolve('.agents/skills/pixel-benchmark/scripts',n)),...['check-visual.mjs','check-native-motion.mjs'].map(n=>resolve(root,'A-equipment-benchmark-v2',n)),resolve('src/animation/index.ts')],toolHashes=Object.fromEntries(toolPaths.map(p=>[p.slice(process.cwd().length+1),digest(readFileSync(p))]));
 const run=(name,script,args)=>{
  const at=performance.now(),x=spawnSync(process.execPath,[resolve(root,'A-equipment-benchmark-v2',script),...args],{encoding:'utf8',env:{...process.env,DOT_EQUIPMENT_RUN:options.run},maxBuffer:4*1024*1024});
  writeFileSync(resolve(out,name+'.log'),(x.stdout??'')+'\n'+(x.stderr??''));steps.push({name,elapsedMs:performance.now()-at,exit:x.status});good(x.status===0,name+' execution failed; see isolated log');
 };
  const at=performance.now();
  for(const [name] of options.batches){const dir=resolve(root,name);good(realpathSync(dir)===dir,'unsafe batch');const items=await validateSources(dir,read(safeFile(dir,'asset-manifest.json')));good(items.length>0,'no source assets');sources.push({batch:name,items});}
  steps.push({name:'source-provenance',elapsedMs:performance.now()-at,exit:0});
  const beforePreflight=performance.now();for(const [name,family] of options.batches){const dir=resolve(root,name),r=await preflightEquipment(dir,read(safeFile(dir,'asset-manifest.json')),family);preflight.push({batch:name,...r});}
  const bad=preflight.some(r=>r.gate!=='CANDIDATE');steps.push({name:'cheap-1x-preflight',elapsedMs:performance.now()-beforePreflight,exit:bad?1:0});good(!bad,'1x visual seam or anchor failed; skip full static/native');

  // Preserve the exact prior bytes while a new run writes only its own directory.
  const base=resolve(root,options.baseline),paths=['preview/equipment-visual-quality.json','preview/equipment-native-visual-motion.json'].map(p=>safeFile(base,p)),oldBytes=paths.map(p=>readFileSync(p));
  const oldStatic=JSON.parse(oldBytes[0]),oldNative=JSON.parse(oldBytes[1]);
  run('static','check-visual.mjs',options.batches.flat());const s=read(resolve(out,'equipment-visual-quality.json'));
  good(s.failed===0&&s.failedPairs===0&&s.observed===s.count,'static candidate hard failure; native not started');
  run('native','check-native-motion.mjs',[options.batches.at(-1)[0]]);
  const n=read(resolve(out,'equipment-native-visual-motion.json')),atGate=performance.now(),gate=gateEquipment(s,n,oldStatic,oldNative);
  good(oldBytes.every((bytes,i)=>bytes.equals(readFileSync(paths[i]))),'historic evidence overwritten');
  good(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()===before,'code revision changed during validation');
  good(Object.entries(toolHashes).every(([p,d])=>digest(readFileSync(p))===d),'tested checker source changed');
  for(const batch of sources){const dir=resolve(root,batch.batch),after=await validateSources(dir,read(safeFile(dir,'asset-manifest.json')));good(exact(after,batch.items),'source or output bytes changed during validation');}

  steps.push({name:'exact-prior-regression',elapsedMs:performance.now()-atGate,exit:gate.status==='CANDIDATE_COMPLETE'?0:1});
  const receipt={schema:'equipment-production-receipt-v1',run:options.run,baseline:options.baseline,batches:options.batches,codeRevision:before,animationRevision,priorEvidenceHashes:oldBytes.map(digest),toolHashes,sources,preflight,steps,elapsedMs:performance.now()-start,gate,scope:'Actual complete post-source static and native candidate quality, no browser or creation time, no formal registration or approval.'};writeFileSync(resolve(out,'production-gate.json'),JSON.stringify(receipt,null,2)+'\n');console.log({run:options.run,status:gate.status,elapsedMs:receipt.elapsedMs,...gate.current,errors:gate.errors});if(gate.status!=='CANDIDATE_COMPLETE')process.exitCode=1;
 }catch(e){writeFileSync(resolve(out,'production-failure.json'),JSON.stringify({schema:'equipment-production-failure-v1',run:options.run,steps,sources,preflight,error:String(e),elapsedMs:performance.now()-start},null,2)+'\n');throw e;}
}
if(import.meta.url===pathToFileURL(resolve(process.argv[1]??'')).href)await execute(parseEquipmentProductionArgs(process.argv.slice(2)));
