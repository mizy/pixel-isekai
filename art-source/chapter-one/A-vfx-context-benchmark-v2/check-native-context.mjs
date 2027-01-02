import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {sample,draw} from 'mz-animate';
import {auditCuePair} from '../../../.agents/skills/pixel-benchmark/scripts/atom-vfx-context.mjs';
const root=new URL('./',import.meta.url),base=new URL('../',root),out=new URL('preview/',root),contract=JSON.parse(readFileSync(new URL('context-contract.json',root))),hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const data=c=>({width:c.width,height:c.height,data:c.getContext('2d').getImageData(0,0,c.width,c.height).data});
const start=performance.now(),groups=[],backgrounds=[],evidence=[],negative=[];
for(const b of contract.backgrounds){const bytes=readFileSync(b.source);assert.equal(hash(bytes),b.sha256);const source=await loadImage(bytes),[x,y,w,h]=b.crop;assert(x+w<=source.width&&y+h<=source.height);
 const crop=createCanvas(w,h);crop.getContext('2d').drawImage(source,x,y,w,h,0,0,w,h);backgrounds.push({...b,canvas:crop});writeFileSync(new URL(b.id+'.png',out),crop.toBuffer('image/png'));}
const c=contract.camera;
function makeContext(b,width){const ratio=width/c.backgroundSourceViewWidth,n=Math.round(c.cropPixels*ratio),off=createCanvas(n,n),g=off.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(b.canvas,0,0,n,n);return{size:n,off,ratio:n/c.cropPixels};}
function compose(frame,context,anchor,alpha=1){
 const layer=createCanvas(context.size,context.size),g=layer.getContext('2d'),scale=c.previousPreviewScale*c.cropPixels/c.previousPreviewCanvas*context.ratio;
 g.imageSmoothingEnabled=true;g.globalAlpha=alpha;g.drawImage(frame,context.ratio*c.anchor[0]-scale*anchor[0],context.ratio*c.anchor[1]-scale*anchor[1],frame.width*scale,frame.height*scale);
 const on=createCanvas(context.size,context.size),o=on.getContext('2d');o.drawImage(context.off,0,0);o.drawImage(layer,0,0);
 const mask=data(layer),before=data(context.off),after=data(on);return {on,layer,before,after,mask,result:auditCuePair(before,after,mask,contract.threshold)};
}
let count=0,textureCount=0;
for(const e of contract.effects){
 const dir=new URL(e.folder+'/projects/'+e.id+'/',base),p=JSON.parse(readFileSync(new URL('project.json',dir))),m=JSON.parse(readFileSync(new URL(e.folder+'/asset-manifest.json',base))),meta=m.effects.find(r=>r.id===e.id),q=p.clips.combination,imgs={},projectHash=hash(readFileSync(new URL('project.json',dir)));
 for(const part of p.parts){const bytes=readFileSync(new URL(part.texture,dir));assert.equal(hash(bytes),part.hash,'texture source mismatch');imgs[part.id]=await loadImage(bytes);textureCount++;}
 const samples=Math.round(q.duration/(1000/p.fps))+1,frames=[];
 const native=createCanvas(p.width,p.height),g=native.getContext('2d');
 for(let i=0;i<samples;i++){const tick=Math.round(i*q.duration/(samples-1)),t=q.loop?tick%q.duration:Math.min(tick,q.duration-1),pose=sample(p,'combination',t);assert.equal((pose.errors??[]).length,0);g.clearRect(0,0,native.width,native.height);draw(g,p,imgs,pose);const copy=createCanvas(native.width,native.height);copy.getContext('2d').drawImage(native,0,0);frames.push({tick,canvas:copy});}
 count+=frames.length;
 for(const b of backgrounds)for(const width of c.referenceViewWidths){
  const cx=makeContext(b,width);const results=frames.map(f=>{const z=compose(f.canvas,cx,meta.anchor);assert.equal(z.result.changedOutside,0);return {...z.result,tick:f.tick};});
  const active=results.filter(r=>r.activePixels>0),peak=active.reduce((a,b)=>b.activePixels>a.activePixels?b:a),chosen=frames.find(f=>f.tick===peak.tick),z=compose(chosen.canvas,cx,meta.anchor);
  const summary={effect:e.id,context:b.id,width,pixelCrop:cx.size,anchor:meta.anchor,projectHash,totalFrames:frames.length,activeFrames:active.length,inactiveFrames:results.length-active.length,weakReviewFrames:active.filter(r=>r.diagnostic==='REVIEW_LOW_DELTA').length,peak,rows:results,allOutsideUnchanged:results.every(r=>r.changedOutside===0),status:'REVIEW_ONLY'};
  groups.push(summary);if(width===568)evidence.push({e:e.id,b:b.id,off:cx.off,on:z.on,peak});
  if(width===568&&b.id==='goblin-dark-floor'&&e.id==='shadow-rift'){
   // Actual native frame: unchanged cue mask with zeroed composite and an aligned dim-gray probe.
   const missing=auditCuePair(z.before,z.before,z.mask,contract.threshold);assert.equal(missing.diagnostic,'REVIEW_LOW_DELTA');
   const dim=compose(chosen.canvas,cx,meta.anchor,.12);const dimmed=auditCuePair(z.before,dim.after,z.mask,contract.threshold);assert(dimmed.medianMaxRGBDelta<z.result.medianMaxRGBDelta);
   negative.push({kind:'whole native cue removed from actual on image with expected original mask',result:missing},{kind:'actual native cue rendered at 12% opacity, original intended ROI retained',result:dimmed,baseline:z.result});writeFileSync(new URL('negative-dim.png',out),dim.on.toBuffer('image/png'));
  }
 }
}
const w=185,h=185,pad=12,cellW=2*w+3*pad,cellH=h+62,board=createCanvas(cellW*2,cellH*3),g=board.getContext('2d');g.fillStyle='#1c2837';g.fillRect(0,0,board.width,board.height);g.font='13px sans-serif';g.fillStyle='white';
for(const [i,e] of evidence.entries()){const col=i%2,row=Math.floor(i/2),x=col*cellW,y=row*cellH;g.fillText(e.e+' / '+e.b,x+pad,y+18);g.drawImage(e.off,x+pad,y+26,w,h);g.drawImage(e.on,x+2*pad+w,y+26,w,h);g.fillText('OFF  |  ON (same position)',x+pad,y+h+42);g.fillText('peak '+e.peak.tick+'ms; weak cue area '+e.peak.weakFraction+'%',x+pad,y+h+57);}
writeFileSync(new URL('on-off-narrow.png',out),board.toBuffer('image/png'));
const report={schema:'vfx-context-candidate-review-v1',scope:'Actual existing native MZ frames on pinned historic real gameplay crops; proportional 568 narrow reference, never gameplay runtime/approval.',contract,count:contract.effects.length,nativeFrames:count,pairs:groups.reduce((n,g)=>n+g.totalFrames,0),textureCount,allOutsideUnchanged:groups.every(g=>g.allOutsideUnchanged),groups:groups.map(g=>({...g})),negative,elapsedMs:performance.now()-start};
writeFileSync(new URL('context-quality.json',out),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({nativeFrames:count,pairs:report.pairs,textureCount,groups:groups.map(g=>({id:g.effect,context:g.context,width:g.width,active:g.activeFrames,weakReviewFrames:g.weakReviewFrames,peakWeak:g.peak.weakFraction,peakCoreWeak:g.peak.weakCoreFraction,peakLuma:g.peak.medianAbsoluteLumaDeltaPct,peakRGB:g.peak.medianMaxRGBDelta,outside:g.peak.changedOutside})),negative:negative.map(n=>({kind:n.kind,delta:n.result.medianMaxRGBDelta,weak:n.result.weakFraction}))},null,2));
