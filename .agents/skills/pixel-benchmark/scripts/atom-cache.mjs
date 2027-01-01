// Incremental targeted measurement cache. A hit carries the original measured report,
// never a newly measured runtime or relaxed approval result.
import {createHash} from 'node:crypto';
import {existsSync,readdirSync,readFileSync,writeFileSync,cpSync,mkdirSync,mkdtempSync,renameSync,rmSync,realpathSync} from 'node:fs';
import {resolve,join,sep} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pairMatrix} from './atom-compatibility.mjs';
import {referenceFingerprint} from './atom-reference-approval.mjs';
const root=resolve('.verify/atom-cache');
const runs=resolve('.verify/atoms');
const namePattern=/^[a-zA-Z0-9_-]{1,100}$/;
const json=(p)=>JSON.parse(readFileSync(p,'utf8'));
const base='public/assets/actors/';
function walk(dir,result){
 for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
  const p=join(dir,entry.name);
  if(entry.isDirectory())walk(p,result);
  else if(entry.isFile()&&/\.(ts|tsx|js|mjs|json)$/.test(p))result.push(p);
 }
}
export function fingerprintFiles(entries){
 const h=createHash('sha256');
 for(const [key,value] of [...entries].sort((a,b)=>a[0].localeCompare(b[0]))){
  const b=Buffer.isBuffer(value)?value:Buffer.from(String(value));
  h.update(key+'\0'+b.length+'\0');h.update(b);
 }
 return h.digest('hex');
}
export function cacheFingerprint(targets,profile,bodyScope=['male','female']){
 if(!targets.length||!['quick','batch','full'].includes(profile))throw Error('cache requires targeted atoms and known profile');
 const primary=json(base+'catalog.json'),common=json(base+'parts/common.json');
 const catalog=Object.fromEntries([...new Set([...Object.keys(primary.names),...Object.keys(common.catalog)])].map(s=>[s,{...common.catalog[s],...primary.names[s]}]));
 const wanted=new Set(targets);
 for(const target of wanted){const [slot,id,...rest]=target.split('/');if(rest.length||!Object.hasOwn(catalog[slot]??{},id))throw Error('unknown atom '+target);}
 const matrix=pairMatrix(catalog,profile).filter(p=>[p.left,p.right].some(x=>wanted.has(x.slot+'/'+x.id)));
 const dependencies=new Set(targets);
 for(const p of matrix)for(const a of [p.left,p.right])dependencies.add(a.slot+'/'+a.id);
 // Candidate-paired face/hair assertions add specifically declared actor dependencies.
 const semantic=json('.agents/skills/pixel-benchmark/scripts/atom-semantic-contracts.json');
 const cast=json(base+'cast.json'),faces=json('src/assets/atlases/face-expressions.json');
 for(const item of semantic.pairedFront.filter(x=>wanted.has(x.target))){
  for(const [slot,id] of Object.entries(cast[item.actor]?.slots??{}))dependencies.add(slot+'/'+id);
  dependencies.add('face/'+item.face);
 }
 if(targets.some(t=>t.startsWith('face/'))){dependencies.add('hair/umber');dependencies.add('hair/wine');}
 const entries=[['scope',JSON.stringify({profile,bodyScope,targets:[...wanted].sort(),matrix})],['cast profiles',JSON.stringify(Object.fromEntries(Object.entries(cast).map(([k,a])=>[k,a.body])))],['paired rules',JSON.stringify(semantic.pairedFront.filter(x=>wanted.has(x.target)))]];
 const pages=new Set();
 for(const target of [...dependencies].sort()){
  const [slot,id]=target.split('/');
  const views={};
  for(const d of ['down','se','right','ne','up']){
   const pieces=primary.views[d]?.[slot]?.[id]??common.views[d]?.[slot]?.[id];
   if(!pieces)continue;
   views[d]=pieces;
   for(const p of Object.values(pieces))if(p.page)pages.add(p.page);
   else pages.add(primary.views[d]?.[slot]?.[id]?'town':'common');
  }
  entries.push(['atom '+target,JSON.stringify(views)]);
  if(slot==='face')entries.push(['face landmark '+id,JSON.stringify(faces.parts['face:'+id]??null)]);
 }
 for(const page of pages){
  if(!/^[a-z][a-z0-9_-]*$/.test(page))throw Error('unsafe asset page');
  entries.push(['page '+page,readFileSync(base+'parts/'+page+'.webp')]);
 }
 const dep=execFileSync('git',['-C',realpathSync('node_modules/mz-animate'),'rev-parse','HEAD'],{encoding:'utf8'}).trim();
 entries.push(['standard reference',referenceFingerprint(dep)]);
 const files=[];walk('src/animation',files);walk('src/assets/loading',files);walk('.agents/skills/pixel-benchmark/scripts',files);
 files.push('tools/workbench/frames.mjs','src/assets/atlases/bodies.json');
 // Benchmark code and approval file are deliberately included (no stale approvals or validation logic).
 for(const p of files)entries.push([p,readFileSync(p)]);
 return fingerprintFiles(entries);
}
function runPath(name){
 if(!namePattern.test(name))throw Error('invalid cache batch');
 return join(runs,name);
}
function readCache(key){
 if(!/^[a-f0-9]{64}$/.test(key)||!existsSync(join(root,key)))return null;
 const path=join(root,key);
 if(realpathSync(path)!==path||!realpathSync(path).startsWith(realpathSync(root)+sep))return null;
 const marker=join(path,'cache-marker.json');
 if(!existsSync(marker)||json(marker).key!==key||!existsSync(join(path,'quality.json')))return null;
 return path;
}
export function saveTargetCache(batch,key){
 const src=runPath(batch),q=json(join(src,'quality.json')),r=json(join(src,'report.json'));
 if(q.provenance?.cacheHit||r.scope!=='targeted')throw Error('only fresh targeted measurements may seed cache');
 mkdirSync(root,{recursive:true});
 const final=join(root,key);
 if(existsSync(final))return false;
 const temp=mkdtempSync(join(root,'temp-'));
 try{
  cpSync(src,temp,{recursive:true});writeFileSync(join(temp,'cache-marker.json'),JSON.stringify({key,source:batch,measuredAt:new Date().toISOString()}));
  renameSync(temp,final);return true;
 }catch(e){rmSync(temp,{recursive:true,force:true});throw e;}
}
export function restoreTargetCache(batch,key,{gate=false,started=performance.now()}={}){
 const start=performance.now(),dest=runPath(batch);
 if(existsSync(dest))throw Error('cache batch already exists; choose a new name');
 const cached=readCache(key);
 if(!cached)return false;
 mkdirSync(runs,{recursive:true});cpSync(cached,dest,{recursive:true});
 const origin=json(join(dest,'cache-marker.json')),r=json(join(dest,'report.json')),q=json(join(dest,'quality.json'));
 q.provenance={...q.provenance,cacheHit:true,cacheKey:key,cacheSource:origin.source,cacheMeasuredAt:origin.measuredAt,
   requestedRevision:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cacheReadMs:performance.now()-start,cacheTotalMs:performance.now()-started};
 r.cache={hit:true,key,source:origin.source};
 writeFileSync(join(dest,'quality.json'),JSON.stringify(q,null,2)+'\n');writeFileSync(join(dest,'report.json'),JSON.stringify(r,null,2)+'\n');
 console.log({cacheHit:true,source:origin.source,batch,assets:q.assetCount,cacheReadMs:q.provenance.cacheReadMs,cacheTotalMs:q.provenance.cacheTotalMs,counts:q.counts});
 if(r.rows.some(x=>x.status==='FAIL')||r.missing?.length||gate&&q.assets.some(a=>a.status!=='PASS'))process.exitCode=1;
 return true;
}
