import { bounds, distance, size, union } from './atom-layers.mjs';
import { lowerScore, measure } from './atom-quality.mjs';
import { sourceMatch } from './atom-registration.mjs';
import { delta } from './atom-metrics.mjs';
import { createCanvas } from '@napi-rs/canvas';

// Candidate category contracts. Coordinates are fractions of measured STANDARD CONTROL
// silhouette bounds, never fractions of the tested part's own box.
export const interfaceBands=Object.freeze({
 face:{head:[.3,.6,.7,.95]},
 hair:{head:[.3,.08,.7,.3]},
 hat:{head:[.3,.08,.7,.3]},
 coat:{body:[.3,.3,.7,.7],nearArm:[.25,.05,.75,.3],farArm:[.25,.05,.75,.3]},
 skirt:{skirt:[.25,.05,.75,.3]},
 socks:{near:[.25,.3,.75,.6],far:[.25,.3,.75,.6],nearBoot:[.25,.3,.75,.6],farBoot:[.25,.3,.75,.6]},
 shoes:{near:[.2,.75,.8,.98],far:[.2,.75,.8,.98],nearBoot:[.2,.75,.8,.98],farBoot:[.2,.75,.8,.98]}
});
function roi(mask,band,resolution=size){
 const b=bounds(mask,resolution);if(!b)return [];
 const [x0,y0,x1,y1]=band;
 return [...mask].filter(p=>{
  const x=(p%resolution+.5-b.x)/b.w,y=(Math.floor(p/resolution)+.5-b.y)/b.h;
  return x>=x0&&x<=x1&&y>=y0&&y<=y1;
 });
}
function targetMask(frame,part,bone){
 const set=new Set();
 for(const row of frame.layers)if(sourceMatch(row.layer,part,bone))for(const px of row.mask)set.add(px);
 return set;
}
export function materialFacts(slot,frame,control,pieces,sample,{highResolution}={}){
 const measurements=[],pending=[],high=new Map();
 for(const [bone,part] of Object.entries(pieces)){
  const rows=frame.layers.filter(row=>sourceMatch(row.layer,part,bone));
  for(const [i,row] of rows.entries()){
   // 192 canvas uses 3x normal-scale raster. Measure source per drawn pixel to detect actual upsampling.
   const density=1/Math.max(Math.abs(row.layer.scaleX),Math.abs(row.layer.scaleY));
   if(!Number.isFinite(density)||density<=0){pending.push({sample:sample+'/'+bone+'/'+i,reason:'non-finite texel density'});continue;}
   measurements.push(measure('texture.density',density,sample+'/'+bone+'/'+i,{
    score:lowerScore(Math.max(0,1-density)*100,[0,25,75]),unit:'source texel / 192-canvas drawn pixel',
    reason:'actual native transform; sufficient texture density, not style sharpness'
   }));
  }
  const band=interfaceBands[slot]?.[bone];if(!band)continue;
  let standard=union(control,bone),points=roi(standard,band),actual=targetMask(frame,part,bone),factor=1,resolution=size;
  const tag=sample+'/'+bone;
  // Small projected interfaces are re-rendered by the same native sampler at 2x.
  // This is not dilation, resampling the low-resolution mask, or shifting the ROI.
  if(highResolution)for(const f of [2,4]){
    if(points.length>=8)break;
    if(!high.has(f))high.set(f,highResolution(f));const up=high.get(f);factor=f;resolution=size*f;
    standard=union(up.control,bone);points=roi(standard,band,resolution);actual=targetMask(up.frame,part,bone);
  }
  if(points.length<8||!actual.size){pending.push({sample:tag,reason:'insufficient reference or candidate alpha support',standard:points.length,actual:actual.size,sampling:factor});continue;}
  const missing=points.filter(p=>!actual.has(p)).length/points.length*100;
  measurements.push(measure('assembly.requiredCoverage',missing,tag,{
   score:lowerScore(missing,[5,20,60]),unit:'percent standard interface ROI not covered',
   reason:'candidate functional region; same fixed standard ROI at '+factor+'x native measurement; '+points.length+' supported pixels'
  }));
  const ds=points.map(p=>distance(actual,p%resolution+.5,Math.floor(p/resolution)+.5,resolution)/factor).sort((a,b)=>a-b);
  const p95=ds[Math.ceil(ds.length*.95)-1];
  // A complete detached face/body layer is never a legitimate hair/accessory silhouette.
  // Hard only when actual control support exists, there is no contact anywhere, and even
  // the nearest point in the fixed functional region is over 4 normalized pixels away.
  const requiredPhysical=(slot==='face'&&bone==='head')||(slot==='coat'&&bone==='body');
  const disjoint=requiredPhysical&&!Array.from(actual).some(p=>standard.has(p))&&ds[0]>4;
  measurements.push(measure('geometry.interface',p95,tag,{
   score:lowerScore(p95,[1,2,4]),hard:disjoint,unit:'192-canvas px interface distance P95',
   reason:disjoint?'complete detached required face/torso layer; no standard mask contact':'distance to actual source alpha from fixed standard ROI, '+factor+'x native normalized to192'
  }));
 }
 return {measurements,pending};
}
export function readabilityLoss(highChanged,lowChanged){
 if(!Number.isFinite(highChanged)||!Number.isFinite(lowChanged)||highChanged<=0||lowChanged<0)return null;
 const expected=Math.max(1,highChanged/9);
 return 100*Math.max(0,(expected-lowChanged)/expected);
}
export function readabilitySampler(drawSkin){
 const canvas=createCanvas(64,64),ctx=canvas.getContext('2d');
 const image=(rig,layers)=>{
  ctx.clearRect(0,0,64,64);drawSkin(ctx,{...rig,layers,trail:0,flash:0,echoes:[]});
  return ctx.getImageData(0,0,64,64).data;
 };
 return (rig,pieces,highChanged,sample)=>{
  const kept=rig.layers.filter(l=>!Object.values(pieces).some(p=>sourceMatch(l,p)));
  if(kept.length===rig.layers.length)return {pending:{sample,reason:'game-scale source contribution unavailable'}};
  const raw=image(rig,rig.layers),without=image(rig,kept),changed=delta(raw,without);
  const loss=readabilityLoss(highChanged,changed);
  if(loss===null)return {pending:{sample,reason:'no high-resolution native contribution'}};
  return {measurement:measure('visual.readability',loss,sample,{
   score:lowerScore(loss,[15,40,80]),unit:'percent normalized contribution loss at 1x',
   reason:'actual 64px native canvas changed '+changed+' px vs 192px changed '+highChanged+' px; not an aesthetic judgement'
  }),changed,highChanged};
 };
}
