// Pixel-exact semantic mask tests in native layer coordinates. No pose/texture alteration.
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { lowerScore, measure } from './atom-quality.mjs';
const W = 320, H = 640;
export function texturePoint(layer, u, v) {
  const { part: p, scaleX, scaleY, rotation, x, y } = layer;
  assert(p.width>0 && p.height>0 && [u,v,scaleX,scaleY,rotation,x,y].every(Number.isFinite));
  const dx = (u*p.width-p.pivotX)*scaleX, dy = (v*p.height-p.pivotY)*scaleY;
  const c = Math.cos(rotation), s = Math.sin(rotation);
  return [x + dx*c - dy*s, y + dx*s + dy*c];
}
/** Evaluate a face-local ellipse against independently rendered target and blocker buffers.
 * Count actual visible-source support, not off-face transparent pixels or independent ROI alignment.
 */
export function ellipseVisibility(face, blocker, width, height, layer, region, steps=20) {
  assert(face.length===width*height*4 && blocker.length===face.length);
  const [u,v,rx,ry] = region;
  assert([u,v,rx,ry].every(Number.isFinite) && rx>0 && ry>0 && steps>=4);
  let total=0, support=0, covered=0, outside=0;
  for(let j=-steps;j<=steps;j++)for(let i=-steps;i<=steps;i++){
    if(i*i+j*j>steps*steps)continue;
    total++;
    const [px,py]=texturePoint(layer,u+i/steps*rx,v+j/steps*ry);
    const x=Math.floor(px),y=Math.floor(py);
    if(x<0||y<0||x>=width||y>=height){outside++;continue;}
    const alpha=(y*width+x)*4+3;
    if(face[alpha]<128)continue;
    support++;if(blocker[alpha]>=128)covered++;
  }
  const exact = support? covered/support*100:null;
  return {total,support,covered,outside,faceSupport:support/total*100,occluded:exact};
}
// Front-facing expression anchors are project-authored 200x200 texture-local coordinates.
// Do not infer side/back landmarks from these anchors.
export function regionsFromExpression(a) {
  if(!a||a.length!==10||!a.slice(0,8).every(Number.isFinite))return null;
  const [mx,my,l,r,ey,rx,ry,mw]=a;
  return {leftEye:[l/200,ey/200,rx/200,ry/200],rightEye:[r/200,ey/200,rx/200,ry/200],
    mouth:[mx/200,my/200,mw/200,Math.max(3,Math.min(ry*.35,7))/200]};
}
export function visibilitySampler(drawSkin){
  const c=createCanvas(W,H),ctx=c.getContext('2d');
  const rgba=(rig,layers)=>{
    ctx.clearRect(0,0,W,H);
    drawSkin(ctx,{...rig,layers,trail:0,flash:0,echoes:[]});
    return ctx.getImageData(0,0,W,H).data;
  };
  return (rig,regions,blockerNames)=>{
    const at=rig.layers.findIndex(l=>l.name==='head');
    if(at<0||!regions)return {pending:'missing authored head or region definition',regions:{}};
    const head=rig.layers[at];
    // Earlier layers are occluded by the head; only actual later layers can cover facial pixels.
    const blockers=rig.layers.slice(at+1).filter(l=>blockerNames.includes(l.name));
    const face=rgba(rig,[head]),block=rgba(rig,blockers);
    return {regions:Object.fromEntries(Object.entries(regions).map(([name,region])=>[name,
      ellipseVisibility(face,block,W,H,head,region)]))};
  };
}
export function visibilityMeasures(result,sample,{enforce=false,eyeLimit=10}={}){
  const out=[],pending=[];
  if(result.pending)pending.push({sample,reason:result.pending});
  for(const [region,r] of Object.entries(result.regions)){
    const id=sample+'/'+region;
    // Require at least 80% valid head support; otherwise ROI is not an observable semantic target.
    if(r.faceSupport<80||r.occluded===null||r.outside>0){
      pending.push({sample:id,reason:'landmark not supported by actual face alpha',details:r});
      continue;
    }
    const isEye=region.endsWith('Eye'), max=isEye?eyeLimit:2;
    const limits=isEye?[5,10,40]:[0,2,20];
    const severity=enforce&&r.occluded>max;
    out.push(measure('assembly.requiredVisibility',r.occluded,id,{
      score:lowerScore(r.occluded,limits),hard:severity,reason:severity?'declared semantic visibility exceeded':'candidate visibility measurement'
    }));
  }
  return {measurements:out,pending};
}
