// Diagnostic only: source-local semantic regions stay fixed while a candidate
// speech anchor is varied. No concept-art reference or candidate self-alignment.
const finite=n=>Number.isFinite(n);
function rect(r){return Array.isArray(r)&&r.length===4&&r.every(finite)&&r[2]>r[0]&&r[3]>r[1];}
function within(r,x,y){return x>=r[0]&&x<r[2]&&y>=r[1]&&y<r[3];}
const round=n=>Math.round(n*10000)/10000;
export function inverseFaceTransform({cx,cy,rotation,sx,sy,pivotX,pivotY,partWidth,partHeight}){
 if(![cx,cy,rotation,sx,sy,pivotX,pivotY,partWidth,partHeight].every(finite)||!sx||!sy||partWidth<=0||partHeight<=0)throw Error('native face transform required');
 const c=Math.cos(rotation),s=Math.sin(rotation);
 return (x,y)=>{const dx=x-cx,dy=y-cy;return [((c*dx+s*dy)/sx+pivotX)*200/partWidth,((-s*dx+c*dy)/sy+pivotY)*200/partHeight]};
}
export function measureSpeechPlacement({neutral,talk,width,height,toLocal,contract,pixelDelta=6}){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0||neutral?.length!==width*height*4||talk?.length!==neutral.length||typeof toLocal!=='function')throw Error('paired native RGBA frames and coordinate transform required');
 if(!contract||!rect(contract.allowed)||!Object.values(contract.targets??{}).length||!Object.values(contract.targets??{}).every(rect)||!Object.values(contract.protected??{}).every(rect))return {status:'NOT_COVERED',reason:'source-authored semantic target and protected regions absent'};
 if(!finite(pixelDelta)||pixelDelta<0)throw Error('invalid pixel delta');
 const ranges=[...Object.entries(contract.targets).map(([id,r])=>({id,r,kind:'target',visible:0,changed:0})),...Object.entries(contract.protected??{}).map(([id,r])=>({id,r,kind:'protected',visible:0,changed:0}))];
 let changed=0,outsideAllowed=0,insideAllowed=0,faceChanged=0;
 const xRange=[Infinity,-Infinity],yRange=[Infinity,-Infinity];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4;if(Math.max(neutral[i+3],talk[i+3])<32)continue;
  const d=Math.max(Math.abs(neutral[i]-talk[i]),Math.abs(neutral[i+1]-talk[i+1]),Math.abs(neutral[i+2]-talk[i+2]),Math.abs(neutral[i+3]-talk[i+3]))>pixelDelta;
  const [u,v]=toLocal(x+.5,y+.5);
  for(const r of ranges)if(within(r.r,u,v)){r.visible++;if(d)r.changed++;}
  if(!d)continue;
  changed++;if(u>=0&&u<200&&v>=0&&v<200)faceChanged++;
  if(within(contract.allowed,u,v)){insideAllowed++;xRange[0]=Math.min(xRange[0],u);xRange[1]=Math.max(xRange[1],u);yRange[0]=Math.min(yRange[0],v);yRange[1]=Math.max(yRange[1],v);}
  else outsideAllowed++;
 }
 const targets={},protectedRegions={},review=[],unmeasured=[];
 for(const r of ranges){
  const ratio=r.visible?round(r.changed/r.visible):null;
  const out={pixels:r.visible,changed:r.changed,coverage:ratio};
  (r.kind==='target'?targets:protectedRegions)[r.id]=out;
  if(r.visible<4){unmeasured.push(r.id);continue;}
  // Deliberately permissive candidate diagnostics until real positive / negative
  // native samples have been checked. Never drives the six-axis score.
  if(r.kind==='target'&&r.changed<2)review.push('missing-mouth-coverage:'+r.id);
  if(r.kind==='protected'&&r.changed>=2&&ratio>.025)review.push('protected-region-changed:'+r.id);
 }
 if(outsideAllowed>=4&&outsideAllowed/Math.max(1,changed)>.03)review.push('speech-changes-outside-mouth');
 if(!changed)review.push('no-speech-change');
 return {status:unmeasured.length?'NOT_COVERED':review.length?'REVIEW':'OBSERVED',review,unmeasured,changed,faceChanged,insideAllowed,outsideAllowed,leakage:changed?round(outsideAllowed/changed):null,targets,protected:protectedRegions,changedSourceExtent:insideAllowed?[...xRange.map(round),...yRange.map(round)]:null,pixelDelta,note:'Diagnostic candidate measurement, not a formal score or release gate. OBSERVED does not certify aesthetics.'};
}
