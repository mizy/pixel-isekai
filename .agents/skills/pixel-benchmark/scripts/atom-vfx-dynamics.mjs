// Native VFX frame diagnostics. Explicit animation contracts, not aesthetics
// or a claim that the source simulation models physical fluid behavior.
import {createHash} from 'node:crypto';
const finite=Number.isFinite;
function validate(f){if(!Number.isInteger(f?.width)||!Number.isInteger(f?.height)||f.width<2||f.height<2||f.data?.length!==f.width*f.height*4)throw Error('actual RGBA frame required');}
export function effectFrame(f,{alphaThreshold=20,border=1}={}){
 validate(f);let visible=0,peak=0,alpha=0,mx=0,my=0,x0=f.width,y0=f.height,x1=-1,y1=-1,borderPixels=0;
 for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++){
  const a=f.data[(y*f.width+x)*4+3];peak=Math.max(peak,a);if(a<=alphaThreshold)continue;
  visible++;alpha+=a;mx+=a*(x+.5);my+=a*(y+.5);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  if(x<=border||y<=border||x>=f.width-1-border||y>=f.height-1-border)borderPixels++;
 }
 return {tick:f.tick,visible,peak,alpha,bounds:visible?[x0,y0,x1,y1]:null,centroid:alpha?[mx/alpha,my/alpha]:null,borderPixels,hash:createHash('sha256').update(f.data).digest('hex'),anchor:f.anchor??null,errors:f.errors??[]};
}
function difference(a,b,threshold=20){
 validate(a);validate(b);if(a.width!==b.width||a.height!==b.height)throw Error('same canvas required');
 let changed=0,union=0,alphaDelta=0;
 for(let i=0;i<a.data.length;i+=4){const aa=a.data[i+3],ba=b.data[i+3];if(Math.max(aa,ba)<=threshold)continue;union++;if(Math.max(Math.abs(a.data[i]-b.data[i]),Math.abs(a.data[i+1]-b.data[i+1]),Math.abs(a.data[i+2]-b.data[i+2]),Math.abs(aa-ba))>6)changed++;alphaDelta+=Math.abs(aa-ba);}
 return {changed,union,fraction:union?changed/union:0,alphaDelta:union?alphaDelta/(255*union):0};
}
const quantile=(a,q)=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[Math.ceil(q*s.length)-1]:0;};
export function analyzeEffectTimeline(frames,{id,clip,loop=false,anchor,anchorTolerance=.1,allowedInteriorBlankTicks=[]}={}){
 if(!Array.isArray(frames)||frames.length<3||!Array.isArray(anchor)||anchor.length!==2||!anchor.every(finite)||!finite(anchorTolerance)||anchorTolerance<0)throw Error('explicit native frame timeline and declared anchor required');
 if(!Array.isArray(allowedInteriorBlankTicks)||!allowedInteriorBlankTicks.every(finite)||new Set(allowedInteriorBlankTicks).size!==allowedInteriorBlankTicks.length)throw Error('explicit distinct authored blank ticks required');
 const rows=frames.map(f=>effectFrame(f)),active=rows.filter(r=>r.visible>0),activeHashes=new Set(active.map(r=>r.hash)),first=rows[0],last=rows.at(-1);
 const maxCoverage=Math.max(...rows.map(r=>r.visible)),activeUniqueRatio=active.length?activeHashes.size/active.length:0,clippedFrames=rows.filter(r=>r.borderPixels>0).length;
 const drift=rows.map(r=>Array.isArray(r.anchor)&&r.anchor.slice(0,2).every(finite)?Math.hypot(r.anchor[0]-anchor[0],r.anchor[1]-anchor[1]):null);
 const anchorValid=drift.every(d=>d!==null&&d<=anchorTolerance),maxAnchorDrift=drift.includes(null)?null:Math.max(...drift),nativeErrorCount=rows.reduce((n,r)=>n+r.errors.length,0);
 const temporal=frames.slice(1).map((f,i)=>({from:frames[i].tick,to:f.tick,...difference(frames[i],f)}));
 const actualActiveTransitions=temporal.filter(x=>x.union>0&&x.from!==x.to);
 const medianChange=quantile(actualActiveTransitions.map(x=>x.fraction),.5),p95Change=quantile(actualActiveTransitions.map(x=>x.fraction),.95);
 const firstActive=rows.findIndex(x=>x.visible>0),lastActive=rows.findLastIndex(x=>x.visible>0);
 const interiorBlank=firstActive<0?[]:rows.slice(firstActive+1,lastActive).filter(x=>!x.visible).map(r=>r.tick);
 const endpoint=loop?first.hash===last.hash&&first.visible>0:!first.visible&&!last.visible;
 const wrap=loop?difference(frames.at(-2),frames[0]):null;
 const unexpectedBlank=interiorBlank.filter(t=>!allowedInteriorBlankTicks.includes(t)),missingDeclaredBlank=allowedInteriorBlankTicks.filter(t=>!interiorBlank.includes(t));
 const review=[];if(unexpectedBlank.length)review.push('interior-blank-pulses: review against intended pulse timing');if(missingDeclaredBlank.length)review.push('declared interior blank missing: review pulse timing');
 if(wrap&&wrap.fraction>Math.max(.25,p95Change*1.5))review.push('loop transition outlier: inspect actual frames');
 const motion=maxCoverage>150&&activeHashes.size>=2&&activeUniqueRatio>=.6;
 const checks={anchor:anchorValid,dynamic:motion,bounds:clippedFrames===0,endpoints:endpoint,native:nativeErrorCount===0};
 const weights={anchor:25,dynamic:25,bounds:20,endpoints:20,native:10};
 return {id,clip,loop,structuralScore:Object.entries(checks).reduce((n,[k,p])=>n+(p?weights[k]:0),0),status:Object.values(checks).every(Boolean)?review.length?'REVIEW':'OBSERVED':'FAIL',checks,review,count:rows.length,active:active.length,activeUnique:activeHashes.size,activeUniqueRatio,maxCoverage,clippedFrames,anchor,maxAnchorDrift,nativeErrorCount,endpoints:{first:first.visible,last:last.visible,exactLoop:first.hash===last.hash},interiorBlank,allowedInteriorBlankTicks,unexpectedBlank,missingDeclaredBlank,temporal:{medianChange,p95Change,wrap,transitions:temporal},rows,note:'Candidate structural diagnostics only. Motion uniqueness and temporal pixel change are not a substitute for artistic fluidity or gameplay timing.'};
}

export function sequenceTextureFacts(frames,declaredIds,sourceHashes){
 const ids=[...new Set(declaredIds??[])];if(!ids.length)return {status:'NOT_APPLICABLE',reason:'no authored baked texture sequence; do not claim internal texture evolution'};
 const expected=new Map(ids.map(id=>[id,sourceHashes?.[id]]));if([...expected.values()].some(h=>!h))return {status:'NOT_COVERED',reason:'declared sequence texture bytes unavailable'};
 const observed=new Map();
 for(const f of frames)for(const layer of f.visibleLayers??[])if(expected.has(layer.id)){
  const set=observed.get(layer.id)??new Set();if(layer.hash)set.add(layer.hash);observed.set(layer.id,set);
 }
 const missing=ids.filter(id=>!observed.has(id)),mismatch=ids.filter(id=>observed.has(id)&&(!observed.get(id).has(expected.get(id))||observed.get(id).size!==1));
 const expectedUnique=new Set(expected.values()).size,actualUnique=new Set([...observed.values()].flatMap(s=>[...s])).size;
 const measured=actualUnique>1&&actualUnique===expectedUnique&&!missing.length&&!mismatch.length;
 return {status:measured?'OBSERVED':missing.length?'NOT_COVERED':'FAIL',declared:ids.length,expectedUnique,actualUnique,missing,mismatch,observedIds:observed.size,sourceVariationRatio:expectedUnique/ids.length,note:'Actual visible sequence part IDs and hash of decoded source textures, not animation-frame uniqueness. Intentional repeated source poses are visible in the ratio.'};
}
export function applySequenceQuality(result,sequence){
 const out={...result,checks:{...result.checks},review:[...result.review],textureSequence:sequence};
 if(sequence.status==='NOT_APPLICABLE'||sequence.status==='OBSERVED')return out;
 if(sequence.status==='FAIL'){
  if(out.checks.dynamic)out.structuralScore=Math.max(0,out.structuralScore-25);
  out.checks.dynamic=false;out.status='FAIL';out.review.push('declared internal texture sequence failed actual source/ID coverage');
 }else{
  if(out.status!=='FAIL')out.status='REVIEW';
  out.review.push('declared internal texture sequence not fully measured');
 }
 return out;
}
