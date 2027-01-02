// Contract for explicitly area-downsampled 4x scene art. Captures RGB
// corruption at 1x invisible to alpha-only registration. Not a universal
// art-style or palette-compliance metric.
const clamp=x=>Math.max(0,Math.min(255,x));
export function densityColorAudit(low,high){
 const valid=(im,w,h)=>im?.width===w&&im.height===h&&im.data?.length===4*w*h;
 if(!valid(low,64,64)||!valid(high,256,256))return{status:'REVIEW',reason:'invalid dimensions'};
 const errors=[],patches=[];let tested=0,large=0;
 for(let py=0;py<64;py+=8)for(let px=0;px<64;px+=8){
  let sum=0,count=0,bad=0;
  for(let y=py;y<py+8;y++)for(let x=px;x<px+8;x++){
   const k=(y*64+x)*4;let alpha=0,rgb=[0,0,0];
   for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const h=((y*4+j)*256+x*4+i)*4,a=high.data[h+3];alpha+=a;
    for(let c=0;c<3;c++)rgb[c]+=high.data[h+c]*a;
   }
   // Restrict to genuinely supported interior pixels. Thin alpha edge
   // preservation has its own separate metric; no false mandate on edges.
   if(alpha<16*224||low.data[k+3]<224)continue;
   const err=rgb.reduce((m,v,c)=>Math.max(m,Math.abs(low.data[k+c]-v/alpha)),0);
   errors.push(err);sum+=err;count++;if(err>12){large++;bad++;}
  }
  if(count>=8)patches.push({x:px,y:py,count,mean:sum/count,bad});
 }
 tested=errors.length;errors.sort((a,b)=>a-b);
 const q95=tested?errors[Math.floor(.95*(tested-1))]:255,maxPatch=patches.length?Math.max(...patches.map(p=>p.mean)):255;
 const fields={coverage:tested>=100&&patches.length>=4,global:q95<=5,local:maxPatch<=7,largeFraction:tested>0&&large/tested<=.01};
 return{status:Object.values(fields).every(Boolean)?'OBSERVED':'REVIEW',fields,tested,large,q95,maxPatch,patches};
}
export function densityColorCorruption(low,mode,patch){
 const data=new Uint8ClampedArray(low.data);
 if(!['wash','local-shift'].includes(mode))throw Error('unknown corruption');
 let changed=0;
 for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const k=(y*64+x)*4;
  if(data[k+3]<224||(mode==='local-shift'&&!(x>=patch.x&&x<patch.x+8&&y>=patch.y&&y<patch.y+8)))continue;
  if(mode==='wash'){const v=Math.round(.2126*data[k]+.7152*data[k+1]+.0722*data[k+2]);for(let c=0;c<3;c++)data[k+c]=v;}
  else{data[k]=clamp(data[k]+48);data[k+2]=clamp(data[k+2]-48);}
  changed++;
 }
 return{...low,data,changed};
}
