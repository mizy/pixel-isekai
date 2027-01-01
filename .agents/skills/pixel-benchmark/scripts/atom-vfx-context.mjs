// Aligned on/off cue diagnostic. REVIEW only: not human readability or game integration.
const r2=v=>Math.round(v*100)/100;
const lum=(a,i)=>(.2126*a[i]+.7152*a[i+1]+.0722*a[i+2])/255;
function validate(f){if(!Number.isInteger(f?.width)||!Number.isInteger(f?.height)||f.width<1||f.height<1||f.data?.length!==f.width*f.height*4)throw Error('decoded RGBA required');}
const median=a=>{if(!a.length)return null;const n=a.sort((x,y)=>x-y),m=Math.floor(n.length/2);return n.length%2?n[m]:(n[m-1]+n[m])/2;};
export function auditCuePair(off,on,mask,{alphaThreshold=32,weakChannelDelta=12}={}){
 for(const f of [off,on,mask])validate(f);
 if([on,mask].some(f=>f.width!==off.width||f.height!==off.height))throw Error('identical camera and canvas required');
 if(!(alphaThreshold>0&&alphaThreshold<=255&&weakChannelDelta>0&&weakChannelDelta<=255))throw Error('explicit diagnostic thresholds');
 let changed=0,changedOutside=0,active=0,weak=0,core=0,weakCore=0,darkened=0,brightened=0;
 const lums=[],colors=[],coreDeltas=[];
 for(let i=0;i<off.data.length;i+=4){
  const a=mask.data[i+3],max=Math.max(...[0,1,2].map(j=>Math.abs(off.data[i+j]-on.data[i+j]))),delta=lum(on.data,i)-lum(off.data,i);
  if(max||off.data[i+3]!==on.data[i+3]){changed++;if(a===0)changedOutside++;}
  if(a<alphaThreshold)continue;active++;colors.push(max);lums.push(Math.abs(delta)*100);
  if(max<weakChannelDelta)weak++;if(delta<0)darkened++;else if(delta>0)brightened++;
  if(a>=96){core++;coreDeltas.push(max);if(max<weakChannelDelta)weakCore++;}
 }
 const diagnostic=!active?'INACTIVE':changedOutside?'INVALID_ALIGNMENT':weak/active>=.5?'REVIEW_LOW_DELTA':'REVIEW_OBSERVED';
 return {diagnostic,activePixels:active,corePixels:core,weakPixels:weak,weakFraction:active?r2(100*weak/active):null,weakCoreFraction:core?r2(100*weakCore/core):null,medianMaxRGBDelta:colors.length?r2(median(colors)):null,medianAbsoluteLumaDeltaPct:lums.length?r2(median(lums)):null,coreMedianMaxRGBDelta:coreDeltas.length?r2(median(coreDeltas)):null,brightened,darkened,changed,changedOutside,thresholds:{alphaThreshold,weakChannelDelta}};
}
