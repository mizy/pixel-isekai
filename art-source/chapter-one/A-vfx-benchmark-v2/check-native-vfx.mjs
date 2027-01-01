// Re-audit existing editable MZ visual-only projects with the current SDK.
// All metrics derive from actual RGBA output, with explicit authored anchors.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {sample,draw} from 'mz-animate';
import {analyzeEffectTimeline,sequenceTextureFacts,applySequenceQuality} from '../../../.agents/skills/pixel-benchmark/scripts/atom-vfx-dynamics.mjs';
const root=new URL('../',import.meta.url),out=new URL('./preview/',import.meta.url);
const timing=JSON.parse(readFileSync(new URL('./vfx-timing-contracts.json',import.meta.url))).contracts;
for(const contract of timing)assert.equal(createHash('sha256').update(readFileSync(contract.source)).digest('hex'),contract.sourceSHA256,'authored timing contract changed; revisit');
const folders=['A-arpg-loot-vfx-atoms','A-elemental-vfx-lab-v1','A-ice-wind-vfx-lab','A-nature-poison-vfx-lab','A-light-dark-vfx-lab'];
const list=[];for(const folder of folders){const base=new URL(folder+'/',root),m=JSON.parse(readFileSync(new URL('asset-manifest.json',base)));for(const r of m.effects)list.push({folder,base,...r});}
const board=createCanvas(5*192,list.length*160),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='12px sans-serif';
const all=[],negatives=[],started=performance.now();let textureCount=0,textureMismatches=0,textureMissing=0;
const negativeBoard=createCanvas(2*260,6*224),ng=negativeBoard.getContext('2d');ng.fillStyle='#20304a';ng.fillRect(0,0,negativeBoard.width,negativeBoard.height);ng.fillStyle='white';ng.font='14px sans-serif';
function negativePair(row,a,b,label){for(const [j,f] of [a,b].entries()){const c=createCanvas(f.width,f.height),s=c.getContext('2d'),data=s.createImageData(f.width,f.height);data.data.set(f.data);s.putImageData(data,0,0);ng.drawImage(c,j*260+30,row*224+22,192,192);ng.fillText(label+' '+(j?'bad':'original'),j*260+8,row*224+17);}}
function capture(project,images,hashes,clip,tick,anchorBone,c,ctx){
 const spec=project.clips[clip],duration=spec.duration,time=spec.loop?tick%duration:Math.min(tick,duration-1),pose=sample(project,clip,time);
 ctx.clearRect(0,0,c.width,c.height);draw(ctx,project,images,pose);
 const data=ctx.getImageData(0,0,c.width,c.height).data;
 return {width:c.width,height:c.height,tick,data,anchor:pose.bones[anchorBone]?.slice(0,2),errors:pose.errors??[],visibleLayers:pose.layers.filter(l=>(l.color?.[3]??1)>0.01).map(l=>({id:l.id,hash:hashes[l.id]}))};
}
function thumbnail(f,col,row,label){
 const c=createCanvas(f.width,f.height),s=c.getContext('2d'),d=s.createImageData(f.width,f.height);d.data.set(f.data);s.putImageData(d,0,0);g.drawImage(c,col*192+22,row*160+15,144,144);g.fillText(label,col*192+5,row*160+12);
}
for(const [row,e] of list.entries()){
 const dir=new URL('projects/'+e.id+'/',e.base),p=JSON.parse(readFileSync(new URL('project.json',dir))),images={},hashes={};
 for(const part of p.parts){const bytes=readFileSync(new URL(part.texture,dir));const digest=createHash('sha256').update(bytes).digest('hex');if(!part.hash)textureMissing++;else if(part.hash!==digest)textureMismatches++;textureCount++;hashes[part.id]=digest;images[part.id]=await loadImage(bytes);}
 const anchorBone=e.folder==='A-arpg-loot-vfx-atoms'?'core':'root',c=createCanvas(p.width,p.height),ctx=c.getContext('2d'),groups=[];
 for(const clip of ['atom','combination']){
  const q=p.clips[clip];assert(q&&q.duration===e.duration);const count=Math.round(q.duration/(1000/p.fps))+1;
  const frames=Array.from({length:count},(_,i)=>capture(p,images,hashes,clip,Math.round(i*q.duration/(count-1)),anchorBone,c,ctx));
  const authored=timing.find(x=>x.effect===e.id&&x.clip===clip);const contract={id:e.id,clip,loop:!!q.loop,anchor:e.anchor,allowedInteriorBlankTicks:authored?.allowedInteriorBlankTicks??[]};
  const seqIds=(q.sequences??[]).flatMap(s=>s.keys.map(k=>k[1]).filter(Boolean));
  const result=applySequenceQuality(analyzeEffectTimeline(frames,contract),sequenceTextureFacts(frames,seqIds,hashes));groups.push(result);
  if(clip==='combination')for(const [col,i] of [0,Math.round((count-1)*.25),Math.round((count-1)*.5),Math.round((count-1)*.75),count-1].entries())thumbnail(frames[i],col,row,(col===0?e.id+' ': '')+frames[i].tick+'ms');
  if(e.id==='water-wave'&&clip==='combination'){
   const a=result.rows.findIndex(x=>x.visible>0),b=result.rows.findLastIndex(x=>x.visible>0),peak=frames[result.rows.findIndex(x=>x.visible===result.maxCoverage)];
   const held=frames.map((f,i)=>i>=a&&i<=b?{...f,data:peak.data}:f);
   const frozen=analyzeEffectTimeline(held,contract);assert(!frozen.checks.dynamic);negatives.push({id:e.id,kind:'freeze actual active MZ frames, preserve blank endpoints',status:frozen.status,checks:frozen.checks,activeUnique:frozen.activeUnique,detected:true});negativePair(2,frames[a],held[a],'wave frozen');
   const moved={...peak,data:new Uint8ClampedArray(peak.data.length)};
   for(let y=0;y<peak.height;y++)for(let x=0;x<80;x++){const i=(y*peak.width+x)*4,j=(y*peak.width+x+120)*4;moved.data.set(peak.data.subarray(j,j+4),i);}
   // Guarantee an actual visible portion is moved to the top border, not a
   // synthetic new pixel: copy a nonempty source row from the peak alpha mask.
   const y0=result.rows.find(r=>r.visible===result.maxCoverage).bounds[1];
   moved.data.set(peak.data.subarray(y0*peak.width*4,(y0+1)*peak.width*4),0);
   const clipped=analyzeEffectTimeline(frames.map(f=>f===peak?moved:f),contract);assert(!clipped.checks.bounds);negatives.push({id:e.id,kind:'crop and move actual peak art to canvas edge',status:clipped.status,clippedFrames:clipped.clippedFrames,detected:true});negativePair(3,peak,moved,'wave cropped');
   const copiedImages={...images},copiedHashes={...hashes},firstSeq=seqIds[0];
   for(const id of seqIds){copiedImages[id]=images[firstSeq];copiedHashes[id]=hashes[firstSeq];}
   const repeated=frames.map(f=>capture(p,copiedImages,copiedHashes,clip,f.tick,anchorBone,c,ctx)),tex=sequenceTextureFacts(repeated,seqIds,hashes);
   const check=applySequenceQuality(analyzeEffectTimeline(repeated,contract),tex);assert.equal(check.status,'FAIL');assert.equal(tex.status,'FAIL');negatives.push({id:e.id,kind:'actual MZ sequence keeps IDs but reuses one real source texture',expectedUnique:tex.expectedUnique,actualUnique:tex.actualUnique,status:tex.status,detected:true});negativePair(4,frames[Math.floor(frames.length/2)],repeated[Math.floor(frames.length/2)],'wave reused pixels');
   const dropout=frames.slice();const middle=Math.floor(frames.length/2);dropout[middle]={...dropout[middle],data:frames[0].data};
   const dropped=analyzeEffectTimeline(dropout,contract);assert(dropped.unexpectedBlank.includes(dropout[middle].tick)&&dropped.status==='REVIEW');
   negatives.push({id:e.id,kind:'insert actual blank frame into active non-pulse sequence',status:dropped.status,unexpectedBlank:dropped.unexpectedBlank,detected:true});negativePair(5,frames[middle],dropout[middle],'wave blank dropout');


  }
  if(e.id==='flame-impact'&&clip==='combination'){
   const shifted=structuredClone(p);for(const ky of shifted.clips[clip].tracks['core.x'])ky[1]+=16;
   const f=frames.map(o=>capture(shifted,images,hashes,clip,o.tick,anchorBone,c,ctx)),r=analyzeEffectTimeline(f,contract);
   assert(!r.checks.anchor);negatives.push({id:e.id,kind:'actual MZ core track shifted 16px',status:r.status,maxAnchorDrift:r.maxAnchorDrift,detected:true});negativePair(0,frames[Math.floor(frames.length/3)],f[Math.floor(f.length/3)],'flame anchor drift');
  }
  if(e.id==='legend-loot'&&clip==='combination'){
   const faulty=frames.slice();faulty[faulty.length-1]={...faulty.at(-1),data:frames[Math.floor(frames.length/2)].data};
   const r=analyzeEffectTimeline(faulty,contract);assert(!r.checks.endpoints);negatives.push({id:e.id,kind:'replace wrapped endpoint with actual mid-loop frame',status:r.status,exactLoop:r.endpoints.exactLoop,detected:true});negativePair(1,frames[0],faulty.at(-1),'loot loop endpoint');
  }
 }
 all.push({id:e.id,folder:e.folder,duration:e.duration,anchor:e.anchor,groups,score:Math.min(...groups.map(x=>x.structuralScore)),status:groups.some(x=>x.status==='FAIL')?'FAIL':groups.some(x=>x.status==='REVIEW')?'REVIEW':'OBSERVED'});
}
const receipt={schema:'vfx-native-candidate-structural-v1',scope:'Existing game VFX assets sampled from editable MZ projects via actual current SDK. No new VFX art or gameplay changes; structural diagnostics not aesthetic certification.',count:all.length,states:all.reduce((a,r)=>(a[r.status]=(a[r.status]??0)+1,a),{}),frames:all.flatMap(x=>x.groups).reduce((n,r)=>n+r.count,0),textureCount,textureMismatches,textureMissing,measureMs:performance.now()-started,negative:negatives,timingContracts:timing,effects:all};
assert.equal(textureMismatches,0,'native source texture bytes mismatch');assert.equal(textureMissing,0,'missing authored source hash; cannot claim all verified');
writeFileSync(new URL('native-vfx-quality.json',out),JSON.stringify(receipt,null,2)+'\n');writeFileSync(new URL('native-vfx-phases.png',out),board.toBuffer('image/png'));writeFileSync(new URL('native-vfx-negatives.png',out),negativeBoard.toBuffer('image/png'));
console.log({count:receipt.count,states:receipt.states,frames:receipt.frames,textureCount,measureMs:receipt.measureMs,negative:negatives});
for(const r of all)console.log(r.id,r.status,r.score,r.groups.map(g=>({clip:g.clip,status:g.status,checks:g.checks,review:g.review,activeUniqueRatio:g.activeUniqueRatio})));
