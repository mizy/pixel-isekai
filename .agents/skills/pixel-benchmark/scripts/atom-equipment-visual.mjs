// Fictional game sprite components only. Independent pixel readback of the
// authored equipment canvas; does not infer aesthetic value from uniformity.
const isTop=r=>['blade','crown'].includes(r.role),isLower=r=>['hilt','shaft'].includes(r.role);
const finite=Number.isFinite;
function validateImage(img){if(!Number.isInteger(img?.width)||!Number.isInteger(img?.height)||img.width<2||img.height<2||img.data?.length!==img.width*img.height*4)throw Error('decoded RGBA required');}
const point=v=>Array.isArray(v)&&v.length===2&&v.every(finite);
const samePoint=(a,b)=>point(a)&&point(b)&&a.every((v,k)=>v===b[k]);
export function componentPixels(image,density,canvas,socket,grip,role){
 validateImage(image);if(!finite(density)||density<=0||!point(canvas)||!point(socket)||!point(grip))throw Error('explicit canvas and sprite anchors required');
 let alphaPixels=0,solidPixels=0,x0=image.width,y0=image.height,x1=-1,y1=-1,sd=Infinity,gd=Infinity;
 for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){
  const a=image.data[(y*image.width+x)*4+3];if(a>35){alphaPixels++;x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1);}
  if(a<60)continue;solidPixels++;const u=(x+.5)/density,v=(y+.5)/density;sd=Math.min(sd,Math.hypot(u-socket[0],v-socket[1]));if(['hilt','shaft'].includes(role))gd=Math.min(gd,Math.hypot(u-grip[0],v-grip[1]));
 }
 const shape=image.width===canvas[0]*density&&image.height===canvas[1]*density;
 const bounded=alphaPixels>0&&x0>0&&y0>0&&x1<image.width-1&&y1<image.height-1;
 return {density,shape,margin:alphaPixels?Math.min(x0,y0,image.width-1-x1,image.height-1-y1)/density:null,bounded,alphaPixels,solidPixels,bounds:alphaPixels?[x0/density,y0/density,(x1+1)/density,(y1+1)/density]:null,socketDistance:finite(sd)?sd:null,gripDistance:finite(gd)?gd:null,socketSupported:finite(sd)&&sd<=1,gripSupported:['hilt','shaft'].includes(role)?finite(gd)&&gd<=1:null};
}
export function pairPixels(top,lower,density,socket){
 validateImage(top);validateImage(lower);if(top.width!==lower.width||top.height!==lower.height||!point(socket)||!finite(density)||density<=0)throw Error('matching art canvas and socket required');
 let totalOverlap=0,nearOverlap=0,nearSolidOverlap=0,union=0;
 for(let y=0;y<top.height;y++)for(let x=0;x<top.width;x++){
  const i=(y*top.width+x)*4+3,a=top.data[i],b=lower.data[i];if(a>35||b>35)union++;if(a<=35||b<=35)continue;
  totalOverlap++;const u=(x+.5)/density,v=(y+.5)/density;if(Math.abs(u-socket[0])<=3&&Math.abs(v-socket[1])<=3){nearOverlap++;if(a>=60&&b>=60)nearSolidOverlap++;}
 }
 return {density,totalOverlap,nearOverlap,nearSolidOverlap,logicalOverlapArea:nearOverlap/(density*density),union,connectedAtSocket:nearOverlap>0};
}
export function auditEquipmentSprites(items,images){
 if(!Array.isArray(items)||!items.length||new Set(items.map(a=>a.id)).size!==items.length)throw Error('explicit unique sprite IDs required');
 const rows=[],pairs=[];
 for(const r of items){
  if(!isTop(r)&&!isLower(r))throw Error('unsupported visual component role '+r.role);
  if(!r.family||!Array.isArray(r.densities)||!r.densities.length||new Set(r.densities).size!==r.densities.length)throw Error('explicit component densities required');
  const samples=r.densities.map(d=>{const img=images.get(r.id+'/'+d);if(!img)throw Error('missing decoded sprite '+r.id+'/'+d);return componentPixels(img,d,r.canvas,r.socket,r.grip,r.role)});
  const base={id:r.id,family:r.family,role:r.role,samples};
  rows.push(base);
  if(isTop(r))for(const l of items.filter(x=>isLower(x)&&x.family===r.family)){
   const ds=r.densities.filter(d=>l.densities.includes(d));
   if(!ds.length||!samePoint(r.socket,l.socket)||!samePoint(r.canvas,l.canvas)||!samePoint(r.grip,l.grip))throw Error('incompatible declared visual socket contract '+r.id+'/'+l.id);
   for(const d of ds){const a=images.get(r.id+'/'+d),b=images.get(l.id+'/'+d);if(!a||!b)throw Error('missing shared density');const measurement=a.width===b.width&&a.height===b.height?pairPixels(a,b,d,r.socket):{density:d,connectedAtSocket:false,invalidDimensions:true};pairs.push({top:r.id,lower:l.id,family:r.family,...measurement});}
  }
 }
 for(const a of rows){
  const related=pairs.filter(p=>p.top===a.id||p.lower===a.id),shape=a.samples.every(s=>s.shape),texture=a.samples.every(s=>s.bounded&&s.solidPixels>0),socket=a.samples.every(s=>s.socketSupported),grip=isLower(a)?a.samples.every(s=>s.gripSupported):null;
  const contact=related.length>0&&related.every(z=>z.connectedAtSocket);
  const weighted=[[20,shape],[20,texture],[25,socket],[15,grip],[20,contact]].filter(([,pass])=>pass!==null);
  a.structuralScore=+(100*weighted.reduce((n,[w,p])=>n+w*(p?1:0),0)/weighted.reduce((n,[w])=>n+w,0)).toFixed(2);
  a.status=weighted.every(([,pass])=>pass)?'OBSERVED':'FAIL';
  a.geometry=shape;a.texture=texture;a.socket=socket;a.grip=grip;a.seam=contact;a.pairs=related.length;a.failedPairs=related.filter(p=>!p.connectedAtSocket).length;
  const bounds=a.samples.filter(s=>s.bounds).map(s=>s.bounds);a.densityBoundsSpread=bounds.length?Math.max(...[0,1,2,3].map(i=>Math.max(...bounds.map(b=>b[i]))-Math.min(...bounds.map(b=>b[i])))):null;
 }
 return {schema:'equipment-visual-structural-v1',count:rows.length,observed:rows.filter(r=>r.status==='OBSERVED').length,failed:rows.filter(r=>r.status==='FAIL').length,pairCount:pairs.length,failedPairs:pairs.filter(p=>!p.connectedAtSocket).length,rows,pairs,note:'Static pixel structure only. Top component grip is not applicable; no formal art or runtime motion acceptance. Density bounds spread is diagnostic, not an uncalibrated failure.'};
}
