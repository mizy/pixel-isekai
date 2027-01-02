import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {auditSceneProp} from '../../../.agents/skills/pixel-benchmark/scripts/atom-scene-prop.mjs';
import {auditShadowAsset} from '../../../.agents/skills/pixel-benchmark/scripts/atom-scene-shadow.mjs';
const root=new URL('./',import.meta.url),base=new URL('../',root),start=performance.now();
const json=(dir,file)=>JSON.parse(readFileSync(new URL(file,dir)));
const dirs=['dot-interior-atoms-20270101','dot-town-amenities-20270101','dot-wall-atoms-20270101','dot-craft-furnishings-v2'];
const records=[],rawById=new Map(),manifest=json(root,'manifest.json'),shadowOld=json(new URL('dot-interior-lighting-polish/',base),'asset-manifest.json');
const shadowMap=new Map(shadowOld.items.map(x=>[x.id,{dir:new URL('dot-interior-lighting-polish/',base),value:x}]));
async function decode(dir,file){const bytes=readFileSync(new URL(file,dir)),source=await loadImage(bytes),canvas=createCanvas(source.width,source.height),g=canvas.getContext('2d');g.drawImage(source,0,0);return {width:source.width,height:source.height,data:g.getImageData(0,0,source.width,source.height).data,hash:createHash('sha256').update(bytes).digest('hex'),canvas};}
async function measure(a,dir,mount,s,srcDir=dir,replace=false){
 const low=await decode(dir,a.art1x),high=await decode(dir,a.art4x),original=await decode(srcDir,a.source);
 assert.equal(original.hash,a.sourceSha256,'source atlas hash');
 if(a.raw){const raw=await decode(srcDir,a.raw);assert.deepEqual([raw.width,raw.height],a.sourceSize);if(replace)assert.equal(raw.hash,a.rawSha256);}
 else{const [x0,y0,x1,y1]=a.crop;assert.deepEqual([x1-x0,y1-y0],a.sourceSize);assert(x0>=0&&y0>=0&&x1<=Math.ceil(original.width/2)&&y1<=Math.ceil(original.height/2));}
 const input={id:a.id,low,high,mount,anchor:a.anchor,canvas:a.logicalCanvas,sourceSize:a.sourceSize},r=auditSceneProp(input);
 let shadow={status:'NOT_APPLICABLE',reason:'authored wall-center or hanging-top mount, no ground receiver',structuralScore:null};
 if(s){const value=s.value;assert.equal(high.hash,value.casterSha256);const samples=[];
  for(const density of [1,4]){const q='art'+density+'x';samples.push(auditShadowAsset({id:a.id,density,anchor:a.anchor,light:value.lightDirection,flat:value.groundDepth===1,castRect:value.cast.rect,contactRect:value.contact.rect,caster:density===1?low:high,cast:await decode(s.dir,value.cast[q]),contact:await decode(s.dir,value.contact[q])}));}
  shadow={status:samples.every(a=>a.status==='OBSERVED')?'OBSERVED':'FAIL',structuralScore:Math.min(...samples.map(a=>a.structuralScore)),samples};
 }else assert.notEqual(mount,'ground','missing expected ground shadow');
 const row={...r,shadow,sourceBatch:a.sourceBatch??dir.pathname.split('/').filter(Boolean).at(-1),replaces:a.replaces??null,status:r.status==='OBSERVED'&&shadow.status!=='FAIL'?'OBSERVED':'FAIL'};
 rawById.set(a.id,{input,sourceHash:original.hash,highHash:high.hash,raw:a.raw});records.push(row);return row;
}
for(const name of dirs){
 const dir=new URL(name+'/',base),m=json(dir,'asset-manifest.json');
 for(const a of m.items){const mount=name==='dot-wall-atoms-20270101'?'center':a.slot==='banner'?'top':'ground';
 const s=m.shadow?.[a.id]?{dir,value:m.shadow[a.id]}:shadowMap.get(a.id);
 await measure(a,dir,mount,s);}
}
const priorCraft=json(new URL('dot-craft-furnishings-v2/',base),'preview/prop-quality.json').rows;
for(const old of priorCraft){
 const current=records.find(r=>r.id===old.id);assert(current);for(const k of ['structuralScore','status','fields','alphaIoU','anchorDelta','low','high','sourceSize','shadow'])assert.deepEqual(current[k],old[k],old.id+' prior V2 regression '+k);
}
const baseline=records.slice();assert.equal(baseline.length,26);const failed=baseline.filter(r=>r.status==='FAIL');
assert.deepEqual(failed.map(r=>r.id).sort(),['dot-arch-bookcase','dot-town-market-stall']);
assert(failed.every(r=>!r.fields.matte&&r.fields.anchored&&r.fields.registered));
const batch=json(root,'build-receipt.json').batch,nativeDir=new URL('../../../.verify/scene-v2/assets/'+batch+'/',root),native=json(nativeDir,'index.json');
const repaired=[];
for(const a of manifest.items){
 const srcDir=new URL(a.sourceBatch+'/',base),old=rawById.get(a.replaces);assert.equal(old.sourceHash,a.sourceSha256);assert.equal(old.highHash,a.prior4xSha256);
 const row=await measure(a,root,'ground',{dir:root,value:manifest.shadow[a.id]},srcDir,true);
 assert.equal(row.status,'OBSERVED');const atom=native.pieces.find(p=>p.key===a.id);assert(atom);
 const rendered=await decode(nativeDir,atom.id+'.png'),now=rawById.get(a.id);assert(rendered.data.every((v,i)=>v===now.input.high.data[i]));
 const modules=native.pieces.filter(p=>p.level==='module'&&p.layers?.some(l=>l.ref===a.id));assert.equal(modules.length,2);
 for(const p of modules)copyFileSync(new URL(p.id+'.png',nativeDir),new URL('preview/'+p.key+'.png',root));
 repaired.push({before:a.replaces,after:a.id,oldMatteScore:failed.find(r=>r.id===a.replaces).structuralScore,newMatteScore:row.structuralScore,oldSourceHashUnchanged:old.sourceHash===now.sourceHash,oldTextureHashUnchanged:old.highHash===a.prior4xSha256,nativePixelsExact:true,reuseModules:modules.map(p=>p.key)});
}
const negatives=[];
const top=rawById.get('dot-town-sun-pennant'),wall=rawById.get('dot-teal-lancet');
for(const q of [top,wall]){const result=auditSceneProp({...q.input,mount:'ground'});assert.equal(result.status,'FAIL');negatives.push({kind:'wrong bottom mount on real '+q.input.mount+' asset',id:q.input.id,result});}
const receipt={schema:'scene-prop-structural-v1',scope:'26 unique new-or-existing prop originals (4 new from previous batch +22 historical), plus two corrective version candidates; old two failures retained. Top and center mounts do not require ground shadow.',count:records.length,priorCraftExactUnchanged:priorCraft.length,distinctOriginals:baseline.length,originalObserved:baseline.length-failed.length,observed:records.filter(r=>r.status==='OBSERVED').length,rows:records,repairs:repaired,negatives,measuredMs:performance.now()-start};
writeFileSync(new URL('preview/prop-library-quality.json',root),JSON.stringify(receipt,null,2)+'\n');
const sheet=createCanvas(4*288,370),g=sheet.getContext('2d');g.font='15px sans-serif';
for(const [i,id] of repaired.flatMap(v=>[v.before,v.after]).entries()){
 const input=rawById.get(id).input,x=i*288+16,y=36;g.fillStyle='#263340';g.fillRect(i*288,0,288,370);g.strokeStyle='#ffb891';g.strokeRect(x-.5,y-.5,257,257);g.drawImage(input.high.canvas,x,y);g.fillStyle='#fff';g.fillText(id.length>31?id.slice(0,30)+'…':id,i*288+8,18);const r=records.find(a=>a.id===id);
 g.fillStyle=r.status==='FAIL'?'#ffa889':'#87dfa8';g.fillText(r.status+' · '+r.structuralScore,i*288+8,320);g.fillText('actual edge pixels: '+r.high.edge,i*288+8,344);
}
writeFileSync(new URL('preview/edge-before-after.png',root),sheet.toBuffer('image/png'));
console.log(JSON.stringify({count:receipt.count,distinct:receipt.distinctOriginals,originalObserved:receipt.originalObserved,observed:receipt.observed,failures:failed.map(r=>({id:r.id,score:r.structuralScore,edge:[r.low.edge,r.high.edge]})),repaired:repaired.map(r=>({...r,newEdge:records.find(s=>s.id===r.after).high.edge})),mounted:records.filter(r=>r.mount!=='ground').map(r=>({id:r.id,mount:r.mount,score:r.structuralScore,shadow:r.shadow.status}))},null,2));
