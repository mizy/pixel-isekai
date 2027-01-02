// The game supplies the real sampled layers. MZ Animate inspectMotion audits captured
// control-relative trajectories; it does not generate substitute gameplay poses.
import { sourceMatch } from './atom-registration.mjs';
import { lowerScore, measure } from './atom-quality.mjs';
const normalized=(s)=>s.replace(/^skirt\d+$/,'skirt').replace(/(Foot|Shoe)$/,'');
function anchor(control,bone,layer){
  const preferred=control.layers.filter(l=>l.name===bone);
  const options=preferred.length?preferred:control.layers.filter(l=>normalized(l.name)===normalized(bone));
  return [...options].sort((a,b)=>Math.hypot(a.x-layer.x,a.y-layer.y)-Math.hypot(b.x-layer.x,b.y-layer.y))[0];
}
const finite=v=>Number.isFinite(v);
export const motionProfiles=Object.freeze({
  quick:{idle:[0,.5,.875],run:[0,.25,.75],attack:[0,.5,1]},
  batch:{idle:[0,.25,.5,.75],walk:[0,.25,.5,.75],run:[0,.25,.5,.75],attack:[0,.25,.5,.75,1],cast:[.001,.25,.5,.75,1],jump:[0,.25,.5,.75,1]},
  full:{idle:null,walk:null,run:null,attack:null,cast:null,jump:null}
});
export function actionPose(action,phase,frames){
  const f=Math.min(1,Math.max(0,phase));
  if(action==='idle')return {time:f*frames/25,moving:false,sprint:false,stride:0};
  if(action==='walk'||action==='run')return {time:f*frames/25,moving:true,sprint:action==='run',stride:f};
  if(action==='attack')return {time:f*frames/25,moving:false,sprint:false,stride:0,strike:2*f-1};
  if(action==='cast')return {time:f*frames/25,moving:false,sprint:false,stride:0,cast:Math.max(.001,f)};
  if(action==='jump')return {time:f*frames/25,moving:false,sprint:false,stride:0,jump:f};
  throw Error('unsupported motion audit '+action);
}
export function phaseList(action,profile,n){
  const points=motionProfiles[profile]?.[action];if(points===undefined)return null;
  if(points)return points;
  const loop=['idle','walk','run'].includes(action);
  return Array.from({length:n},(_,i)=>i/Math.max(1,n-(loop?0:1)));
}
/** Record actual bone-relative residuals in bone orientation, so natural motion is not scored as drift. */
export function capturedResidual(rig,control,pieces){
  const bones={},pending=[];
  for(const [bone,p] of Object.entries(pieces)){
    const targets=rig.layers.filter(l=>sourceMatch(l,p,bone));
    if(!targets.length){pending.push(bone+'/absent');continue;}
    for(const [i,l] of targets.entries()){
      const id=bone+'/'+i,a=anchor(control,bone,l);
      if(!a){pending.push(id+'/control');continue;}
      const [dx,dy]=[l.x-a.x,l.y-a.y],c=Math.cos(a.rotation),s=Math.sin(a.rotation);
      const value=[dx*c+dy*s,-dx*s+dy*c,l.rotation-a.rotation];
      if(!value.every(finite)){pending.push(id+'/nonfinite');continue;}
      bones[id]=value;
    }
  }
  return {bones,points:{},layers:[],pending};
}
/** Accumulate native captured residual trajectories; SDK works with externally captured poses. */
export function motionSequence(inspectMotion,clip,sample,frames){
  const measurements=[],pending=[],issues=[];
  if(typeof inspectMotion!=='function')return {measurements,pending:[{sample,reason:'MZ Animate inspectMotion API not available'}],issues};
  const project={chains:[],bones:{},parts:[],clips:{[clip]:{}}};
  const first=frames[0]?.residual;
  let previous;
  for(const [i,frame] of frames.entries()){
    const tag=sample+'/'+i;
    const {residual,totalPieces,observedPieces}=frame;
    if(totalPieces>0) {
      const coverage=observedPieces/totalPieces*100;
      measurements.push(measure('motion.coverage',coverage,tag,{score:coverage,unit:'percent source pieces in actual sampled pose',
        reason:'supported native frame and source match, not full visual validation'}));
    } else pending.push({sample:tag,reason:'no authored pieces'});
    for(const p of residual.pending)pending.push({sample:tag+'/'+p,reason:'native layer/control anchor unavailable'});
    const tick=frame.tick;
    if(previous){
      const comparable={...residual,bones:Object.fromEntries(Object.entries(residual.bones).filter(([k])=>previous.bones[k]))};
      issues.push(...inspectMotion(project,clip,tick,comparable,{maxStep:2},previous).map(x=>({...x,sample:tag})));
      for(const [id,v] of Object.entries(comparable.bones)){
        const old=previous.bones[id],d=Math.hypot(v[0]-old[0],v[1]-old[1]);
        measurements.push(measure('motion.continuity',d,tag+'/'+id,{score:lowerScore(d,[.5,2,5]),unit:'192-canvas px control-relative step',
          reason:'MZ external pose audit follows actual control-relative capture'}));
      }
    }
    for(const [id,v] of Object.entries(residual.bones)){
      if(!first?.bones[id]){pending.push({sample:tag+'/'+id,reason:'missing first-frame control mapping'});continue;}
      const a=first.bones[id],d=Math.hypot(v[0]-a[0],v[1]-a[1]);
      measurements.push(measure('motion.binding',d,tag+'/'+id,{score:lowerScore(d,[.5,2,5]),unit:'192-canvas px drift from first pose',
        reason:'candidate attachment in control bone coordinates, not absolute animation travel'}));
    }
    previous=residual;
  }
  return {measurements,pending,issues};
}
