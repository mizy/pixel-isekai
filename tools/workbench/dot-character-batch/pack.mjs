import{createCanvas,loadImage}from'@napi-rs/canvas';
import{readFileSync,writeFileSync}from'node:fs';
const D=process.argv[2]?.replace(/\/$/,'')+'/',m=JSON.parse(readFileSync(D+'assembly-completed.json')),cal=JSON.parse(readFileSync(D+'native-pivots.json')),pivots=cal.views,config=cal.config,uniform=cal.uniformScale;
if(!m.proportionPass)throw Error('source ratio outside existing body constraint');
const dirs=['down','se','right','ne','up'],nearDir=[1,0,0,1,1],slots=['face','hair','coat','skirt','socks','shoes',...(config.hasHat?['hat']:[])],names=['脸','发型','衣身与手臂','裙','袜裤','鞋靴','头饰'],folder={face:'faces',hair:'hair',coat:'coats',skirt:'skirts',socks:'socks',shoes:'shoes',hat:'hats'};
const id=config.id,atlas=Object.fromEntries(slots.map(s=>[s,createCanvas(2400,s==='coat'?1450:s==='socks'?1450:500)])),data=Object.fromEntries(slots.map((s,i)=>[s,{slot:s,id:id+'-'+s,name:config.name+'·'+names[i],views:{}}]));
for(const [i,d]of dirs.entries()){
 const v=m.views[d],list=Object.fromEntries(v.parts.map(p=>[p.id,p])),layers=pivots[d],p=(n)=>layers.find(l=>l.name===n),far=1-nearDir[i],near=nearDir[i],foot=v.foot,center=v.center;
 const start=i*480+2,ys=Object.fromEntries(slots.map(s=>[s,2]));
 const map=Object.fromEntries(slots.map(s=>[s,{}]));
 async function source(k){const b=list[k];if(!b)throw Error(d+' missing '+k);return{im:await loadImage(D+'parts/'+d+'/'+k+'.png'),rect:b.rect};}
 function put(slot,img,rect,anchor,extra={}){
  const [x,y,w,h]=rect,ax=anchor.x,ay=anchor.y,sx=Math.abs(anchor.scaleX)*(['hair','hat'].includes(slot)?cal.bodyProfile.hair:1),sy=anchor.scaleY*(['hair','hat'].includes(slot)?cal.bodyProfile.hair:1),uv=[start,ys[slot],w,h];
  if(w>476||uv[1]+h>atlas[slot].height)throw Error(d+' '+slot+' atlas fit '+rect);
  atlas[slot].getContext('2d').drawImage(img,0,0,w,h,...uv);ys[slot]+=h+3;
  return{uv,box:[((x-center)*uniform-ax)/sx,((y-foot)*uniform-ay)/sy,w*uniform/sx,h*uniform/sy],mode:'replace',...(anchor.rotation?{restAngle:anchor.rotation}:{}),...extra};
 }
 for(const s of ['face','hair',...(config.hasHat?['hat']:[])]){
  let t=await source(s);
  // An independently redrawn, complete no-hat hairstyle may be used as
  // the native reusable atom rather than stitching two incompatible
  // strand textures at the original hat line. The exact hatted source
  // segmentation and its reconstruction evidence stay unchanged.
  if(s==='hair'&&config.nativeIndependentHair&&v.nativeHair){t={im:await loadImage(D+'parts/'+d+'/hair-native.png'),rect:v.nativeHair.rect};}
  // Decorative goggles are integral to this particular hairstyle rather
  // than a wearable helmet. Preserve separately authored source layers,
  // combine at their actual source offsets for the single hair slot.
  if(s==='hair'&&config.mergeHeadwearIntoHair){const q=await source('hat');const x=Math.min(t.rect[0],q.rect[0]),y=Math.min(t.rect[1],q.rect[1]);const r=Math.max(t.rect[0]+t.rect[2],q.rect[0]+q.rect[2]),b=Math.max(t.rect[1]+t.rect[3],q.rect[1]+q.rect[3]);const c=createCanvas(r-x,b-y),g=c.getContext('2d');g.drawImage(t.im,t.rect[0]-x,t.rect[1]-y);g.drawImage(q.im,q.rect[0]-x,q.rect[1]-y);t={im:c,rect:[x,y,r-x,b-y]};}
  map[s].head=put(s,t.im,t.rect,p('head'));
 }
 const neck=list.neck?await source('neck'):null,coatRaw=await source('coat'),skirtRaw=await source('skirt');
 // Real cloth at the central waist seam supports dynamic torso/pelvis divergence.
 function waistUnderlap(t,up){const pad=26,src=createCanvas(t.im.width,t.im.height),sg=src.getContext('2d');sg.drawImage(t.im,0,0);const a=sg.getImageData(0,0,src.width,src.height).data,c=createCanvas(src.width,src.height+pad),g=c.getContext('2d'),dy=up?pad:0;g.drawImage(src,0,dy);const x0=Math.round(center-t.rect[0]);for(let x=Math.max(0,x0-22);x<Math.min(src.width,x0+23);x++){let at=-1;for(let y=0;y<src.height;y++)if(a[(y*src.width+x)*4+3]>=128){if(at<0||!up)at=y;}if(at<0)continue;const from=up?at:at-2;if(from<0||from+3>src.height)continue;g.drawImage(src,x,from,1,3,x,up?at+dy-pad:at+dy,1,pad);}return{im:c,rect:[t.rect[0],t.rect[1]-dy,t.rect[2],t.rect[3]+pad]};}
 const coat=waistUnderlap(coatRaw,false),skirt=waistUnderlap(skirtRaw,true);
 // Extend only the actual source neck's inner skin under the head.
 function neckUnderlap(t){const pad=26,c=createCanvas(t.im.width,t.im.height+pad),g=c.getContext('2d'),src=createCanvas(t.im.width,t.im.height),sg=src.getContext('2d');sg.drawImage(t.im,0,0);const a=sg.getImageData(0,0,src.width,src.height).data;g.drawImage(t.im,0,pad);for(let x=Math.round(src.width*.18);x<Math.round(src.width*.82);x++){let y=0;while(y<src.height&&a[(y*src.width+x)*4+3]<128)y++;if(y+2>=src.height)continue;g.drawImage(src,x,y,1,2,x,y,1,pad+1);}return{im:c,rect:[t.rect[0],t.rect[1]-pad,t.rect[2],t.rect[3]+pad]};}
 const neckCap=neck?neckUnderlap(neck):null;
 map.coat.body={...put('coat',coat.im,coat.rect,p('body')),...(neckCap?{under:[{...put('coat',neckCap.im,neckCap.rect,p('body')),tag:'neck'}]}:{})};
 if(config.hasCapeOverlay&&list.cape){const c=await source('cape');map.coat.body.overlay=put('coat',c.im,c.rect,p('body'));}
 map.skirt.skirt=put('skirt',skirt.im,skirt.rect,p('skirt'),{aligned:true});
 const armN=p('nearArm').x>p('farArm').x?1:0,legN=p('near').x>p('far').x?1:0;
 for(const side of ['far','near']){
 const k=side==='near'?armN:1-armN,lk=side==='near'?legN:1-legN;
  let sl=await source('sleeve'+k);const ha=await source('hand'+k),a=p(side+'Arm'),h=p(side+'Hand');
  const hc=createCanvas(ha.im.width,ha.im.height),hg=hc.getContext('2d');hg.drawImage(ha.im,0,0);const dat=hg.getImageData(0,0,hc.width,hc.height).data;
  let points=[];for(let y=0;y<Math.min(8,hc.height);y++)for(let x=0;x<hc.width;x++)if(dat[(y*hc.width+x)*4+3]>=128)points.push([x,y]);
  if(!points.length)throw Error('no cuff '+d+side);
  const hx=ha.rect[0]+points.reduce((a,x)=>a+x[0],0)/points.length,hy=ha.rect[1]+points.reduce((a,x)=>a+x[1],0)/points.length;
  // Real sleeve cuff / forearm joint in source coordinates, same native parent.
  if(hy-sl.rect[1]>sl.im.height){const extra=Math.ceil(hy-sl.rect[1]-sl.im.height)+2;if(extra>7)throw Error('unresolved sleeve/cuff source alignment '+d+side);const c=createCanvas(sl.im.width,sl.im.height+extra),g=c.getContext('2d');g.drawImage(sl.im,0,0);g.drawImage(sl.im,0,sl.im.height-3,sl.im.width,3,0,sl.im.height,sl.im.width,extra);sl={im:c,rect:[...sl.rect.slice(0,3),sl.rect[3]+extra]};}
  // Add a short hidden overlap at the forearm root from real top skin pixels;
  // the copy sits under the sleeve cuff rather than extending visible art.
  const pad=5,handImg=createCanvas(hc.width,hc.height+pad),handG=handImg.getContext('2d');handG.drawImage(ha.im,0,pad);handG.drawImage(ha.im,0,0,hc.width,3,0,0,hc.width,pad);
  const handRect=[ha.rect[0],ha.rect[1]-pad,ha.rect[2],ha.rect[3]+pad];
  const sleeveC=createCanvas(sl.im.width,sl.im.height),sleeveG=sleeveC.getContext('2d');sleeveG.drawImage(sl.im,0,0);
  const sd=sleeveG.getImageData(0,0,sleeveC.width,sleeveC.height).data,ss=[];
  for(let yy=0;yy<Math.min(20,sleeveC.height);yy++)for(let xx=0;xx<sleeveC.width;xx++)if(sd[(yy*sleeveC.width+xx)*4+3]>=128)ss.push(xx);
  if(!ss.length)throw Error('shoulder source missing '+d+side);
  let desiredX=(sl.rect[0]+ss.reduce((sum,x)=>sum+x,0)/ss.length-center)*uniform;
  // Rear smith garment shoulders are tucked under the straps. A pivot
  // inward correction changes rotation only; the source rest box follows
  // the anchor so the original static painting is not moved.
  if(d==='up'&&config.rearShoulderInward)desiredX-=Math.sign(desiredX)*config.rearShoulderInward*uniform;
  if(d==='down'&&config.frontShoulderInward)desiredX-=Math.sign(desiredX)*config.frontShoulderInward*uniform;
  if(config.shoulderInward?.[d])desiredX-=Math.sign(desiredX)*config.shoulderInward[d]*uniform;
  const shift=(desiredX-a.x)/(Math.abs(a.scaleX)/cal.bodyProfile.width);
  // Native shoulderX is an existing explicit per-slot interface, not a new runtime branch.
  map.coat[side+'Arm']=put('coat',sl.im,sl.rect,{...a,x:desiredX},{shoulderX:shift});
  map.coat[side+'Hand']=put('coat',handImg,handRect,{...h,x:(hx-center)*uniform,y:(hy-foot)*uniform},{elbow:[hx-sl.rect[0],hy-sl.rect[1]]});
  let leg=await source('leg'+lk);const boot=await source('boot'+lk),upper=p(side),lower=p(side+'Boot');
  // The hidden full tights sheet includes the pelvis, but the native upper
  // leg rotates at the hip. Trim only proven hidden pixels above that
  // anatomical overlap; otherwise a long skirt can hide a false thigh fin.
  const hipOverlap=config.trimHiddenLegAboveHip?.[d];
  if(hipOverlap!==undefined){
   const y0=Math.max(0,Math.round(foot+upper.y/uniform-hipOverlap-leg.rect[1]));
   if(y0>0){
    const a=createCanvas(leg.im.width,leg.im.height),g=a.getContext('2d');g.drawImage(leg.im,0,0);
    const raw=g.getImageData(0,0,a.width,y0).data,mask=await loadImage(D+'parts/'+d+'/leg'+lk+'-hidden.png'),b=createCanvas(mask.width,mask.height),bg=b.getContext('2d');bg.drawImage(mask,0,0);const hidden=bg.getImageData(0,0,b.width,y0).data;
    for(let i=0;i<raw.length;i+=4)if(raw[i+3]>=128&&hidden[i]<128)throw Error('refusing to trim visible leg '+d+side);
    const c=createCanvas(leg.im.width,leg.im.height-y0);c.getContext('2d').drawImage(leg.im,0,-y0);leg={im:c,rect:[leg.rect[0],leg.rect[1]+y0,leg.rect[2],leg.rect[3]-y0]};
   }
  }
  if(lower){
   const split=Math.round(foot+lower.y/uniform),rel=split-leg.rect[1],overlap=config.kneeOverlap?.[d]??36,upperOverlap=typeof overlap==='number'?overlap:overlap.upper,lowerOverlap=typeof overlap==='number'?overlap:overlap.lower,uw=Math.min(leg.rect[3],Math.max(1,rel+upperOverlap)),ly=Math.max(0,rel-lowerOverlap);
   for(const [bone,y0,hh,anchor]of [[side,0,uw,upper],[side+'Boot',ly,leg.rect[3]-ly,lower]]){
    const c=createCanvas(leg.rect[2],hh);c.getContext('2d').drawImage(leg.im,0,y0,leg.rect[2],hh,0,0,leg.rect[2],hh);
    map.socks[bone]=put('socks',c,[leg.rect[0],leg.rect[1]+y0,leg.rect[2],hh],anchor);
   }
   // A true source boot rim may need concealed overlap during ankle
   // rotation. Extend only existing boot material, keep the old cutoff.
   const cap=config.bootOverlap?.[d]??0;
   if(cap){
    const bc=createCanvas(boot.im.width,boot.im.height+cap),bg=bc.getContext('2d'),src=createCanvas(boot.im.width,boot.im.height),sg=src.getContext('2d');sg.drawImage(boot.im,0,0);bg.drawImage(boot.im,0,cap);const px=sg.getImageData(0,0,src.width,src.height).data;
    for(let x=Math.floor(src.width*.15);x<Math.ceil(src.width*.85);x++){
     let y=0;while(y<src.height-2&&px[(y*src.width+x)*4+3]<128)y++;
     if(y>=src.height-2||y>12)continue;bg.drawImage(src,x,y,1,2,x,0,1,cap+y);
    }
    const sh=put('shoes',bc,[boot.rect[0],boot.rect[1]-cap,boot.rect[2],boot.rect[3]+cap],lower);
    map.shoes[side+'Boot']={...sh,mode:'boot',hideBelow:sh.box[1]+cap*uniform/lower.scaleY+2};
   }else{const sh=put('shoes',boot.im,boot.rect,lower);map.shoes[side+'Boot']={...sh,mode:'boot',hideBelow:sh.box[1]+2};}
  }else{
   map.socks[side]=put('socks',leg.im,leg.rect,upper);
   // Preserve an opaque trousers cuff under the boot during the rear run
   // when the apron hides virtually the entire thigh. Only actual trouser
   // pixels from the source leg are extended, no new color is painted.
   const cap=config.bootOverlap?.[d]??(d==='up'?18:0),bc=createCanvas(boot.im.width,boot.im.height+cap),bg=bc.getContext('2d');
   bg.drawImage(boot.im,0,cap);
   if(cap){const lc=createCanvas(leg.im.width,leg.im.height),lg=lc.getContext('2d');lg.drawImage(leg.im,0,0);
    const ld=lg.getImageData(0,0,lc.width,lc.height).data;
    for(let x=Math.floor(bc.width*.15);x<Math.ceil(bc.width*.85);x++){
     const lx=boot.rect[0]+x-leg.rect[0];if(lx<0||lx>=lc.width)continue;
     let yy=lc.height-1;while(yy>=0&&ld[(yy*lc.width+lx)*4+3]<128)yy--;
     if(yy>=1)bg.drawImage(lc,lx,yy-1,1,2,x,0,1,cap+2);
    }
   }
   const sh=put('shoes',bc,[boot.rect[0],boot.rect[1]-cap,boot.rect[2],boot.rect[3]+cap],upper);map.shoes[side]={...sh,mode:'boot',hideBelow:sh.box[1]+cap*uniform/upper.scaleY+2};
  }
 }
 for(const s of slots)data[s].views[d]=map[s];
}
for(const s of slots){const p='art-source/actor-parts/'+folder[s]+'/'+id;writeFileSync(p+'.json',JSON.stringify([data[s]],null,2)+'\n');writeFileSync(p+'.png',atlas[s].toBuffer('image/png'));}
console.log(config.name,slots.length,'shared slots, source-calibrated 5 directions; original cast unchanged.');
