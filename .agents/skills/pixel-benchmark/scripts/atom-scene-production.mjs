// Already-prepared ground props only: immutable source/evidence, fresh native Scene Kit,
// exact previous facts. No art approval, map placement, source generation or runtime integration.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,existsSync,realpathSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {auditThinAlpha,mutateThin,auditSourceAlpha,measuredThinAlpha} from './atom-scene-alpha-area.mjs';
import {auditDetailSet,materialDetailStatus,dungeonMaterialDetails,perturbMaterialDetail} from './atom-scene-material-detail.mjs';
import {auditMaterialAccent,materialAccentStatus,dungeonAccents,alterMaterialAccent} from './atom-scene-material-accent.mjs';
import {auditSceneProp} from './atom-scene-prop.mjs';
import {openingContract,evaluateOpening,openingCoverage} from './atom-scene-semantic.mjs';
import {auditShadowAsset} from './atom-scene-shadow.mjs';
import {roadsideStructureDetails,travelStructureDetails,evaluateStructureDetails,structureDetailStatus} from './atom-scene-structure-detail.mjs';
import {densityColorAudit,densityColorCorruption} from './atom-scene-density-color.mjs';
import {auditSourceReflow} from './atom-scene-source-reflow.mjs';
import {stairContract,evaluateStair,stairReadabilityStatus} from './atom-scene-stair-readability.mjs';
import {buildKit} from '../../../../tools/scenes/kit.mjs';
const ok=(v,msg)=>{if(!v)throw Error(msg);};
const sha=b=>createHash('sha256').update(b).digest('hex');
const exact=(a,b)=>{try{assert.deepEqual(a,b);return true;}catch{return false;}};
export function parseSceneProductionArgs([run,...args]){
 ok(/^[a-zA-Z0-9_-]{1,80}$/.test(run??''),'named fresh run required');
 const batches=args.map(a=>{ok(/^--batch=dot-[a-z0-9-]{1,65}$/.test(a),'explicit ground prop batch required');return a.slice(8);});
 ok(batches.length>0&&new Set(batches).size===batches.length,'unique batches required');return {run,batches};
}
function safeRead(base,rel){
 ok(typeof rel==='string'&&!rel.startsWith('/')&&!rel.includes('\\'),'relative path required');
 const root=realpathSync(base),p=resolve(root,rel);ok(p.startsWith(root+sep)&&realpathSync(p)===p&&statSync(p).isFile(),'unsafe file '+rel);
 return {path:p,bytes:readFileSync(p)};
}
async function decoded(bytes){
 const im=await loadImage(bytes),c=createCanvas(im.width,im.height),g=c.getContext('2d');g.drawImage(im,0,0);
 return {width:im.width,height:im.height,data:g.getImageData(0,0,im.width,im.height).data,canvas:c};
}
export function validateSceneLayout(manifest,kit){
 const ids=manifest.items.map(a=>a.id),shadowIds=ids.flatMap(id=>['cast','contact'].map(k=>manifest.shadow[id]?.[k]?.ref));
 ok(new Set(ids).size===ids.length&&ids.length>0,'explicit distinct sources');
 ok(shadowIds.every(Boolean)&&new Set(shadowIds).size===2*ids.length,'exact independent shadow ids');
 const sourceIds=new Set(kit.sources.map(s=>s.id));ok([...ids,...shadowIds].every(id=>sourceIds.has(id)),'missing native source layer');
 const keys=new Set(kit.modules.map(l=>l.id));ok(keys.size===kit.modules.length,'duplicate modules');
 const off=kit.modules.filter(m=>m.id.endsWith('-off')),on=kit.modules.filter(m=>m.id.endsWith('-on'));
 ok(off.length>=2&&off.length===on.length,'two or more pairs required');
 const select=(m,refs)=>m.parts.filter(l=>refs.includes(l.ref));
 return off.map(a=>{
  const b=on.find(m=>m.id===a.id.slice(0,-4)+'-on');ok(b,'missing on variant');
  const ao=select(a,ids),bo=select(b,ids);
  ok(ao.length===ids.length&&new Set(ao.map(l=>l.ref)).size===ids.length&&exact(ao,bo),'native object layout differs');
  ok(select(a,shadowIds).length===0&&select(b,shadowIds).length===shadowIds.length&&new Set(select(b,shadowIds).map(l=>l.ref)).size===shadowIds.length,'missing, duplicate or baked off shadow layer');
  ok(a.w===b.w&&a.h===b.h&&exact(a.parts,b.parts.filter(l=>!shadowIds.includes(l.ref))),'off/on base differs');
  for(const o of ao){
   const objectAt=b.parts.findIndex(l=>l.ref===o.ref);const s=manifest.shadow[o.ref];
   const canvas=manifest.items.find(x=>x.id===o.ref).logicalCanvas;
   for(const key of ['cast','contact']){
    const l=b.parts.find(x=>x.ref===s[key].ref),[dx,dy,sw,sh]=s[key].rect,[x,y,w,h]=o.box;
    ok(b.parts.indexOf(l)<objectAt,'shadow must be under own object');
    ok(l.box.every((n,i)=>Math.abs(n-[x+dx*w/canvas[0],y+dy*h/canvas[1],sw*w/canvas[0],sh*h/canvas[1]][i])<1e-8),'shadow placement does not use authored anchor');
   }
  }
  return {name:a.id,off:a.id,on:b.id};
 });
}
export function gateSceneRows(rows,reference){
 const errors=[];
 if(reference?.schema!=='scene-prop-structural-v1'||rows.length!==reference?.count||rows.length!==reference?.rows?.length)errors.push('reference coverage');
 for(const row of rows){
  if(row.status!=='OBSERVED'||row.structuralScore!==100||row.shadow?.status!=='OBSERVED'||row.shadow?.structuralScore!==100)errors.push('structure or shadow '+row.id);
  const old=reference?.rows?.find(x=>x.id===row.id); // legacy pre-mount report only supported ground props
  if(!old||!exact(row,{...old,mount:old.mount??'ground'}))errors.push('historic facts '+row.id);
 }
 if(new Set(rows.map(x=>x.id)).size!==rows.length)errors.push('duplicate rows');
 return {status:errors.length?'REVIEW':'CANDIDATE_COMPLETE',errors};
}
// Replay real historical negative cases; raw atlas is a control, not presumed faulty.
async function replayNegatives(m,read,inputs,prior){
 const item=m.items[0],base=inputs.get(item.id).x,src=await decoded(read(item.source)),q=item.sourceRect;
 const pixels=c=>({width:c.width,height:c.height,data:c.getContext('2d').getImageData(0,0,c.width,c.height).data,canvas:c});
 function raw(d){const c=createCanvas(64*d,64*d);c.getContext('2d').drawImage(src.canvas,q[0],q[1],q[2]-q[0],q[3]-q[1],0,0,c.width,c.height);return pixels(c);}
 function alter(im,kind){const c=createCanvas(im.width,im.height),g=c.getContext('2d');if(kind==='white'){g.fillStyle='#eee';g.fillRect(0,0,im.width,im.height);}g.drawImage(im.canvas,kind==='shift'?16:0,0);return pixels(c);}
 const scarce=createCanvas(32,32);scarce.getContext('2d').drawImage(base.high.canvas,0,0,32,32);
 function up(d){const c=createCanvas(64*d,64*d),g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(scarce,0,0,c.width,c.height);return pixels(c);}
 const cases=[{...base,low:raw(1),high:raw(4)},{...base,high:alter(base.high,'white')},{...base,high:alter(base.high,'shift')},{...base,low:up(1),high:up(4),sourceSize:[32,32]}];
 ok(prior.negatives?.length===4,'historical controls missing');
 const rows=cases.map((x,i)=>{const result=auditSceneProp(x),old=prior.negatives[i].result;ok(exact(result,{...old,mount:old.mount??'ground'}),'historical negative facts changed '+i);return {name:prior.negatives[i].name,result};});
 ok(rows.slice(1).every(r=>r.result.status==='FAIL'),'injected faults not rejected');return rows;
}
async function runBatch(name,root){
 const dir=resolve(root,name);ok(realpathSync(dir)===dir,'unsafe batch');
 const hashes=new Map(),read=(p)=>{const f=safeRead(dir,p);hashes.set(f.path,sha(f.bytes));return f.bytes;},json=p=>JSON.parse(read(p));
 const m=json('asset-manifest.json'),kit=json('kit.json').kit,prior=json('preview/prop-quality.json'),nativePrior=json('preview/native-scene-review.json');
 const layouts=validateSceneLayout(m,kit),rows=[],inputs=new Map(),start=performance.now();
 for(const item of m.items){
  const source=read(item.source);ok(sha(source)===item.sourceSha256,'source atlas SHA mismatch '+item.id);
  const raw=await decoded(read(item.raw)),low=await decoded(read(item.art1x)),highBytes=read(item.art4x),high=await decoded(highBytes),s=m.shadow[item.id];
  ok(exact([raw.width,raw.height],item.sourceSize),'raw source shape mismatch');
  ok(sha(highBytes)===s.casterSha256,'shadow caster hash mismatch');
  const x={id:item.id,low,high,anchor:item.anchor,canvas:item.logicalCanvas,sourceSize:item.sourceSize},r=auditSceneProp(x);
  const samples=[];
  for(const density of [1,4]){
   const q='art'+density+'x';
   samples.push(auditShadowAsset({id:item.id,density,anchor:item.anchor,light:s.lightDirection,castRect:s.cast.rect,contactRect:s.contact.rect,caster:density===1?low:high,cast:await decoded(read(s.cast[q])),contact:await decoded(read(s.contact[q]))}));
  }
  const shadow={structuralScore:Math.min(...samples.map(s=>s.structuralScore)),status:samples.every(s=>s.status==='OBSERVED')?'OBSERVED':'FAIL',samples};
  rows.push({...r,shadow,status:r.status==='OBSERVED'&&shadow.status==='OBSERVED'?'OBSERVED':'FAIL'});inputs.set(item.id,{x,high,s});
 }
 const gate=gateSceneRows(rows,prior);ok(gate.status==='CANDIDATE_COMPLETE',gate.errors.join('; '));const negatives=await replayNegatives(m,read,inputs,prior);
 const semantic=[];
 if(name==='dot-mining-workshop-v2'){
  const file='preview/density-color.json',history=existsSync(resolve(dir,file))?json(file):null;
  for(const item of m.items){
   const x=inputs.get(item.id).x,old=history?.rows?.find(r=>r.id===item.id),actual=densityColorAudit(x.low,x.high),patch=[...actual.patches].sort((a,b)=>b.count-a.count)[0];
   const negativeCases=['wash','local-shift'].map(mode=>{const v=densityColorCorruption(x.low,mode,patch);return {mode,changed:v.changed,structuralScore:auditSceneProp({...x,low:v}).structuralScore,quality:densityColorAudit(v,x.high)};});
   const fresh={id:item.id,sourceHashes:{low:sha(read(item.art1x)),high:sha(read(item.art4x))},actual,patch,negativeCases};
   const status=old&&exact(fresh,old)&&item.lowSampling==='genuine-4x-area-box'&&actual.status==='OBSERVED'&&negativeCases.every(n=>n.structuralScore===100&&n.quality.status==='REVIEW')?'OBSERVED':'REVIEW';
   semantic.push({id:item.id,kind:'declared-density-color',status,fresh});
  }
 }
 if(name==='dot-artisan-textiles-v2'){
  const file='preview/reflow-source.json';
  if(!existsSync(resolve(dir,file)))semantic.push({id:name,kind:'native-source-reflow',status:'PENDING',reason:'original-to-atlas mapping is required'});
  else{
   const r=json(file),o=read('source/artisan-textiles-original.png'),a=read('source/artisan-textiles.png');
   const fresh=auditSourceReflow(await decoded(o),await decoded(a),r);
   const status=fresh.status==='OBSERVED'&&r.sourceSha256===sha(o)&&r.atlasSha256===sha(a)&&r.old?.status==='FAIL'&&r.new?.status==='OBSERVED'?'OBSERVED':'REVIEW';
   semantic.push({id:name,kind:'native-source-reflow',status,fresh});
  }
 }
 if(name==='dot-forest-landmarks-v2'||inputs.has(openingContract.id)){
  const item=m.items.find(i=>i.id===openingContract.id),input=inputs.get(openingContract.id)?.x;
  if(!item||!input||!existsSync(resolve(dir,'preview/arch-opening.json')))semantic.push({id:openingContract.id,status:'PENDING',reason:'declared opening or historical receipt missing'});
  else {const previous=json('preview/arch-opening.json'),result=evaluateOpening(item,[input.low.canvas,input.high.canvas]);
   const status=openingCoverage(previous)==='OBSERVED'&&openingCoverage(result)==='OBSERVED'&&exact(previous,result)?'OBSERVED':'REVIEW';
   semantic.push({id:item.id,status,oldFactsExact:exact(previous,result),fresh:result});
  }
 }
 if(name==='dot-dungeon-fixtures-v2'||Object.keys(dungeonAccents).some(id=>inputs.has(id))){
   const report=existsSync(resolve(dir,'preview/accent-quality.json'))?json('preview/accent-quality.json'):null;
   for(const [id,contract] of Object.entries(dungeonAccents)){
    const item=m.items.find(x=>x.id===id),x=inputs.get(id)?.x,old=report?.rows?.find(r=>r.id===id);
    if(!item||!x||!old){semantic.push({id,status:'PENDING',reason:'declared material feature or evidence missing'});continue;}
    const samples=[auditMaterialAccent(x.low,1,contract),auditMaterialAccent(x.high,4,contract)],negatives=['flat','spill'].map(mode=>{
      const low=alterMaterialAccent(x.low,1,contract,mode),high=alterMaterialAccent(x.high,4,contract,mode);
      return {mode,samples:[auditMaterialAccent(low,1,contract),auditMaterialAccent(high,4,contract)],structuralScore:auditSceneProp({...x,low,high}).structuralScore};
    });
    const result={id,contract,sourceHashes:{low:sha(read(item.art1x)),high:sha(read(item.art4x))},status:'OBSERVED',samples,negatives,structuralScore:auditSceneProp(x).structuralScore};
    const status=materialAccentStatus(result)==='OBSERVED'&&negatives.every(n=>n.structuralScore===100&&n.samples.every(s=>s.status==='FAIL'))&&exact(result,old)?'OBSERVED':'REVIEW';
    semantic.push({id,status,oldFactsExact:exact(result,old),fresh:result});
   }
 }
 if(name==='dot-dungeon-fixtures-v2'||Object.keys(dungeonMaterialDetails).some(id=>inputs.has(id))){
   const report=existsSync(resolve(dir,'preview/accent-detail-quality.json'))?json('preview/accent-detail-quality.json'):null;
   for(const id of Object.keys(dungeonMaterialDetails)){
    const item=m.items.find(x=>x.id===id),x=inputs.get(id)?.x,old=report?.rows?.find(r=>r.id===id);
    if(!item||!x||!old){semantic.push({id,kind:'material-detail-v2',status:'PENDING',reason:'declared spatial/luma evidence missing'});continue;}
    const detail=auditDetailSet(id,x.low,x.high),contract=dungeonMaterialDetails[id],negativeStructuralScore=Math.min(...['stripe','near-black'].map(mode=>auditSceneProp({...x,low:perturbMaterialDetail(x.low,1,contract,mode),high:perturbMaterialDetail(x.high,4,contract,mode)}).structuralScore));
    const previousPresence=semantic.find(r=>r.id===id&&r.kind===undefined)?.fresh?.samples;const result={...detail,sourceHashes:{low:sha(read(item.art1x)),high:sha(read(item.art4x))},oldPresenceSame:exact(detail.samples.map(s=>s.presence),previousPresence),negativeStructuralScore};
    const status=materialDetailStatus(result)==='OBSERVED'&&exact(result,old)?'OBSERVED':'REVIEW';
    semantic.push({id,kind:'material-detail-v2',status,oldFactsExact:exact(result,old),fresh:result});
   }
 }
 if(name==='dot-wild-ecology-v2'||inputs.has('dot-we-cattail-reeds')){
  const file='preview/thin-coverage.json',old=existsSync(resolve(dir,file))?json(file):null,a=m.items.find(i=>i.id==='dot-we-cattail-reeds'),x=a?inputs.get(a.id)?.x:null;
  if(!old||!a||!x||!existsSync(resolve(dir,'preview/cattail-reeds-original-low.png')))semantic.push({id:'dot-we-cattail-reeds',kind:'thin-alpha-area',status:'PENDING',reason:'declared thin coverage proof missing'});
  else{
   const historic=await decoded(read('preview/cattail-reeds-original-low.png')),sourceRows=[];
   for(const item of m.items){
    const bytes=read(item.source),atlas=await decoded(bytes),rawBytes=read(item.raw),raw=await decoded(rawBytes),[x0,y0,x1,y1]=item.sourceRect,w=x1-x0,h=y1-y0,c=createCanvas(w,h),g=c.getContext('2d');g.drawImage(atlas.canvas,x0,y0,w,h,0,0,w,h);
    sourceRows.push({id:item.id,rawSha256:sha(rawBytes),sourceSha256:sha(bytes),...auditSourceAlpha({width:w,height:h,data:g.getImageData(0,0,w,h).data},raw,item.crop)});
   }
   const actual=auditThinAlpha(x.low,x.high),cases=[{mode:'first-lanczos',im:historic},...['erase','inflate'].map(mode=>({mode,im:mutateThin(x.low,x.high,mode)}))],negatives=cases.map(n=>({mode:n.mode,measurement:auditThinAlpha(n.im,x.high),structural:auditSceneProp({...x,low:n.im})}));
   const result={schema:'scene-alpha-area-v1',scope:old.scope,id:a.id,status:'OBSERVED',sourceHashes:{low:sha(read(a.art1x)),high:sha(read(a.art4x)),originalLow:sha(read('preview/cattail-reeds-original-low.png')),atlas:sha(read(a.source))},actual,negatives,sourceRows};
   const status=measuredThinAlpha(result)==='OBSERVED'&&sourceRows.every(r=>r.status==='OBSERVED')&&exact(result,old)?'OBSERVED':'REVIEW';semantic.push({id:a.id,kind:'thin-alpha-area',status,oldFactsExact:exact(result,old),fresh:result});
  }
 }
 const declared=name==='dot-travel-structures-v2'||Object.keys(travelStructureDetails).some(id=>inputs.has(id))?travelStructureDetails:name==='dot-roadside-structure-v2'||Object.keys(roadsideStructureDetails).some(id=>inputs.has(id))?roadsideStructureDetails:null;
 if(declared){
  const report=existsSync(resolve(dir,'preview/structure-detail.json'))?json('preview/structure-detail.json'):null;
  for(const id of Object.keys(declared)){
   const item=m.items.find(r=>r.id===id),x=inputs.get(id)?.x,old=report?.rows?.find(r=>r.id===id);
   if(!item||!x||!old){semantic.push({id,kind:'visual-gap-support',status:'PENDING',reason:'declared local gap or support evidence missing'});continue;}
   const fresh=evaluateStructureDetails(id,x.low,x.high,{low:sha(read(item.art1x)),high:sha(read(item.art4x))},(low,high)=>auditSceneProp({...x,low,high}).structuralScore);
   const status=structureDetailStatus(fresh)==='OBSERVED'&&fresh.negatives.every(r=>r.genericScore===100)&&exact(fresh,old)?'OBSERVED':'REVIEW';
   semantic.push({id,kind:'visual-gap-support',status,oldFactsExact:exact(fresh,old),fresh});
  }
 }
 if(name==='dot-travel-structures-v2'||inputs.has(stairContract.id)){
  const item=m.items.find(r=>r.id===stairContract.id),x=inputs.get(stairContract.id)?.x,old=existsSync(resolve(dir,'preview/stair-readability.json'))?json('preview/stair-readability.json'):null;
  if(!item||!x||!old)semantic.push({id:stairContract.id,kind:'stair-tread-readability',status:'PENDING',reason:'declared tread contrast evidence missing'});
  else{
   const fresh=evaluateStair(x.low,x.high,{low:sha(read(item.art1x)),high:sha(read(item.art4x))},(low,high)=>auditSceneProp({...x,low,high}).structuralScore),status=stairReadabilityStatus(fresh)==='OBSERVED'&&exact(fresh,old)?'OBSERVED':'REVIEW';
   semantic.push({id:item.id,kind:'stair-tread-readability',status,oldFactsExact:exact(fresh,old),fresh});
  }
 }
 const semanticStatus=semantic.length?semantic.every(x=>x.status==='OBSERVED')?'OBSERVED':semantic.some(x=>x.status==='REVIEW')?'REVIEW':'PENDING':'NOT_APPLICABLE';
 const staticMs=performance.now()-start;
 // Source references of actual native kit, including reused real terrain, are frozen.
 const gitRoot=realpathSync(process.cwd());
 for(const s of kit.sources){const f=safeRead(gitRoot,s.source);hashes.set(f.path,sha(f.bytes));}
 const nativeStart=performance.now(),images=new Map(),native=await buildKit(kit,images,[]);
 const piece=key=>{const p=native.find(x=>x.key===key);ok(p,'missing native key '+key);return p;};
 const pix=async p=>decoded(images.get(p.id));
 const atoms=[];
 for(const item of m.items){
  const p=piece(item.id),actual=await pix(p),expected=inputs.get(item.id).high;ok(exact(actual.data,expected.data),'native atom pixel mismatch');
  const row={id:item.id,pixels:p.pixels,nativeCoverage:p.coverage,nativePixelsExact:true,factoryCanvasAnchor:p.anchor,authoredSupportAnchor:item.anchor.map(n=>4*n)};
  ok(exact(nativePrior.atoms.find(a=>a.id===item.id),row),'historical native atom facts');atoms.push(row);
 }
 const rendered=[];
 for(const l of layouts){
  const a=piece(l.off),b=piece(l.on),id=l.off.endsWith('atelier-off')?'atelier':l.off.endsWith('market-off')?'market':l.off.endsWith('vault-off')?'vault':l.off.endsWith('entry-off')?'entry':l.off.endsWith('grove-off')?'grove':l.off.endsWith('trail-off')?'trail':null;
  ok(id,'existing candidate layout not declared');
  const low=await pix(a),high=await pix(b),oldLow=await decoded(read('preview/'+id+'-off.png')),oldHigh=await decoded(read('preview/'+id+'-on.png'));
  ok(exact(low.data,oldLow.data)&&exact(high.data,oldHigh.data),'actual native rendered image historical mismatch');
  const mask=createCanvas(...a.pixels),g=mask.getContext('2d');
  for(const layer of a.layers.filter(z=>inputs.has(z.ref))){g.drawImage((await pix(piece(layer.ref))).canvas,...layer.box);}
  const md=g.getImageData(0,0,...a.pixels).data;let opaque=0,changedOpaque=0,changed=0,darkened=0;
  for(let i=0;i<md.length;i+=4){
   const av=low.data.slice(i,i+4),bv=high.data.slice(i,i+4),same=av.every((v,j)=>v===bv[j]);
   if(md[i+3]===255){opaque++;if(!same)changedOpaque++;}
   if(!same){changed++;if(bv[0]+bv[1]+bv[2]<av[0]+av[1]+av[2])darkened++;}
  }
  const row={name:id,dimensions:a.pixels,unchangedOpaqueObjectPixels:opaque,changedOpaqueObjectPixels:changedOpaque,changed,darkened,allPlacementsIdentical:true,independentShadowLayers:m.items.length*2};
  ok(changed>1000&&darkened/changed>.99&&opaque>300&&changedOpaque===0&&exact(row,nativePrior.layouts.find(x=>x.name===id)),'actual native shadow or historical layout mismatch');
  rendered.push(row);
 }
 const nativeMs=performance.now()-nativeStart;ok([...hashes].every(([p,d])=>sha(readFileSync(p))===d),'source or historic evidence changed during run');
 return {name,gate,rows,negatives,semantic,semanticStatus,atoms,layouts:rendered,staticMs,nativeMs,inputHashes:Object.fromEntries([...hashes].map(([p,d])=>[p.slice(gitRoot.length+1),d]))};
}
async function main(opts){
 const start=performance.now(),repo=realpathSync(process.cwd()),base=resolve(repo,'.verify/scene-production');mkdirSync(base,{recursive:true});ok(realpathSync(base)===base,'unsafe output root');const out=resolve(base,opts.run);ok(!existsSync(out),'run exists; choose new label');mkdirSync(out);ok(realpathSync(out)===out,'unsafe output');
 const tools=['.agents/skills/pixel-benchmark/scripts/atom-scene-production.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-prop.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-shadow.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-semantic.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-material-accent.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-material-detail.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-alpha-area.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-structure-detail.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-stair-readability.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-source-reflow.mjs','.agents/skills/pixel-benchmark/scripts/atom-scene-density-color.mjs','tools/scenes/kit.mjs','tools/scenes/atoms.mjs','tools/scenes/components.mjs','tools/scenes/prefabs.mjs','tools/scenes/tiles.mjs'].map(p=>[p,sha(safeRead(repo,p).bytes)]);
 try{
  const batches=[];for(const name of opts.batches)batches.push(await runBatch(name,resolve(repo,'art-source/scene-kit-v1')));
  ok(tools.every(([p,d])=>sha(safeRead(repo,p).bytes)===d),'checker source changed');
  const rows=batches.flatMap(x=>x.rows),semantic=batches.flatMap(x=>x.semantic),semanticStatus=semantic.length?semantic.every(x=>x.status==='OBSERVED')?'OBSERVED':semantic.some(x=>x.status==='REVIEW')?'REVIEW':'PENDING':'NOT_APPLICABLE',gate={status:['OBSERVED','NOT_APPLICABLE'].includes(semanticStatus)?'CANDIDATE_COMPLETE':'STRUCTURE_COMPLETE_SEMANTIC_'+semanticStatus,semanticStatus,semanticChecks:semantic.length,count:rows.length,shadowSamples:rows.reduce((n,r)=>n+r.shadow.samples.length,0),nativeLayouts:batches.reduce((n,r)=>n+r.layouts.length*2,0),elapsedMs:performance.now()-start};
  const report={schema:'scene-production-readonly-v1',scope:'Already-prepared, explicitly declared ground prop batches; actual native fresh build and historical facts; no formal approval or source production.',gate,batches,toolHashes:Object.fromEntries(tools)};
  writeFileSync(resolve(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(gate);if(!['OBSERVED','NOT_APPLICABLE'].includes(semanticStatus))process.exitCode=1;
 }catch(e){writeFileSync(resolve(out,'error.json'),JSON.stringify({status:'REVIEW',error:e.message},null,2)+'\n');throw e;}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main(parseSceneProductionArgs(process.argv.slice(2)));
