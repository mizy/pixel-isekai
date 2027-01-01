// Registration and connection measurements on actual native geometry, with control-pose attribution.
import { bounds } from './atom-layers.mjs';
import { armReview } from './atom-arms.mjs';
import { lowerScore, measure } from './atom-quality.mjs';

export function sourceMatch(layer, piece, bone) {
  // The sampled renderer may split a source (e.g. skirt bands) but cannot borrow a different rect.
  const [x,y,w,h]=piece.uv, a=layer.part;
  return (!bone||bone==='head'&&['head','nod','hair','hat'].includes(layer.name)||typeof layer.name==='string'&&norm(layer.name)===norm(bone)) && layer.source===piece.source && a.x>=x-.01 && a.y>=y-.01 &&
    a.x+a.width<=x+w+.01 && a.y+a.height<=y+h+.01;
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const norm=(s)=>s.replace(/^skirt\d+$/,'skirt').replace(/(Foot|Shoe)$/,'');
function controlAnchors(control,bone){
  const exact=control.layers.filter(l=>l.name===bone);
  return exact.length?exact:control.layers.filter(l=>norm(l.name)===norm(bone));
}
// Native costumeLayers independently defines a helmet anchor at y - 32*unit.
// This is a declared renderer policy, not a learned correction or relaxed threshold.
export const nativeHelmetAnchor=(piece,layer,unit)=>{
  if(!piece.hideHair||layer.name!=='hat')return null;
  if(!Number.isFinite(unit)||unit<=0)return undefined;
  return {dx:0,dy:-32*unit};
};
export function registrationFacts(rig,control,pieces,sample,{nativeUnit}={}){
  const measures=[],pending=[];
  for(const [bone,p] of Object.entries(pieces)){
    const targets=rig.layers.filter(l=>sourceMatch(l,p,bone));
    const anchors=controlAnchors(control,bone);
    if(!targets.length||!anchors.length){
      pending.push({sample:sample+'/'+bone,reason:!targets.length?'native target layer absent':'control bone anchor unavailable'});
      continue;
    }
    // Position of the actual transformed anchor (not a reconstructed sprite centre).
    // Source-authored shoulder shifts/hats can be intentional; uncalibrated data is diagnostic.
    for(const [i,l] of targets.entries()){
      const expected=nativeHelmetAnchor(p,l,nativeUnit);
      if(expected===undefined){pending.push({sample:sample+'/'+bone+'/'+i,reason:'native helmet anchor scale unavailable'});continue;}
      const rawShift=Math.min(...anchors.map(a=>dist(a,l)));
      const shift=expected?Math.min(...anchors.map(a=>Math.hypot(l.x-a.x-expected.dx,l.y-a.y-expected.dy))):rawShift;
      measures.push(measure('geometry.anchor',shift,sample+'/'+bone+'/'+i,{reason:expected?
        'same-pose raw anchor '+rawShift.toFixed(6)+' px; subtract existing renderer hideHair helmet expected delta (0,'+expected.dy.toFixed(6)+') px, same zero-residual threshold':
        'actual anchor displacement vs same-pose bare control',unit:'192-canvas px'}));
    }
  }
  return {measurements:measures,pending};
}
export function armConnectionFacts(frame,control,direction,running,sample){
  const a=armReview(frame,direction,running), b=armReview(control,direction,running);
  const measurements=[],pending=[],common=[],newProblems=[];
  for(const side of ['near','far']){
    if(!a.arms[side]||!b.arms[side]){
      pending.push({sample:sample+'/'+side,reason:'missing control or candidate arm geometry'});
      continue;
    }
    for(const k of ['jointGap','shoulderGap']){
      const before=b.arms[side][k],after=a.arms[side][k],delta=Math.max(0,after-before);
      if(!Number.isFinite(before)||!Number.isFinite(after)){
        pending.push({sample:sample+'/'+side+'/'+k,reason:'unsupported arm gap'});continue;
      }
      measurements.push(measure('assembly.connection',delta,sample+'/'+side+'/'+k,{
        score:lowerScore(delta,[.25,1,3]),unit:'192-canvas px regression',
        reason:'control '+before+' px; candidate '+after+' px'
      }));
    }
  }
  for(const issue of a.problems){
    const old=b.problems.some(x=>x.bone===issue.bone&&x.reason===issue.reason);
    (old?common:newProblems).push(issue);
  }
  return {measurements,pending,common,newProblems};
}
export function atomShape(frame,pieces){
  const union=new Set();
  for(const row of frame.layers)if(Object.values(pieces).some(p=>sourceMatch(row.layer,p)))
    for(const pixel of row.mask)union.add(pixel);
  const box=bounds(union);
  return box?{area:union.size,box}:null;
}
export function mirrorFacts(a,b,sample){
  if(!a||!b)return {pending:{sample,reason:'no visible source shape in one mirrored view'}};
  const area=Math.abs(a.area-b.area)/Math.max(a.area,b.area)*100;
  const h=Math.abs(a.box.h-b.box.h)/Math.max(a.box.h,b.box.h)*100;
  const w=Math.abs(a.box.w-b.box.w)/Math.max(a.box.w,b.box.w)*100;
  // Relative mismatch only between the same source's mirrored direction and fixed phase.
  // Actual directional shape/style range needs separate approved reference.
  return {measurements:[['area',area],['height',h],['width',w]].map(([k,value])=>measure(
    'direction.consistency',value,sample+'/'+k,{score:lowerScore(value,[5,12,30]),unit:'percent mismatch',reason:'same-phase mirrored native layer mask'}
  ))};
}
