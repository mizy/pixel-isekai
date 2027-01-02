import{createCanvas,loadImage}from'@napi-rs/canvas';
import{readFileSync,writeFileSync}from'node:fs';
const D='art-source/characters/dot-mineral-appraiser/',m=JSON.parse(readFileSync(D+'assembly-completed.json')),pivots=JSON.parse(readFileSync(D+'native-pivots.json'));
const dirs=['down','se','right','ne','up'],nearDir=[1,0,0,1,1],slots=['face','hair','coat','skirt','socks','shoes'],names=['脸','发型','衣身与手臂','裙','袜裤','鞋靴'],folder={face:'faces',hair:'hair',coat:'coats',skirt:'skirts',socks:'socks',shoes:'shoes'};
const id='dot-mineral-appraiser',atlas=Object.fromEntries(slots.map(s=>[s,createCanvas(1920,s==='coat'?1100:s==='socks'?1150:400)])),data=Object.fromEntries(slots.map((s,i)=>[s,{slot:s,id:id+'-'+s,name:'维珀·'+names[i],views:{}}]));
for(const [i,d]of dirs.entries()){
 const v=m.views[d],list=Object.fromEntries(v.parts.map(p=>[p.id,p])),layers=pivots[d],p=(n)=>layers.find(l=>l.name===n),far=1-nearDir[i],near=nearDir[i],foot=v.foot,center=v.center;
 const start=i*384+2,ys=Object.fromEntries(slots.map(s=>[s,2]));
 const map=Object.fromEntries(slots.map(s=>[s,{}]));
 async function source(k){const b=list[k];if(!b)throw Error(d+' missing '+k);return{im:await loadImage(D+'parts/'+d+'/'+k+'.png'),rect:b.rect};}
 function put(slot,img,rect,anchor,extra={}){
  const [x,y,w,h]=rect,ax=anchor.x,ay=anchor.y,sx=Math.abs(anchor.scaleX),sy=anchor.scaleY,uv=[start,ys[slot],w,h];
  if(w>380||uv[1]+h>atlas[slot].height)throw Error(d+' '+slot+' atlas fit '+rect);
  atlas[slot].getContext('2d').drawImage(img,0,0,w,h,...uv);ys[slot]+=h+3;
  return{uv,box:[(x-center-ax)/sx,(y-foot-ay)/sy,w/sx,h/sy],mode:'replace',...(anchor.rotation?{restAngle:anchor.rotation}:{}),...extra};
 }
 for(const s of ['face','hair']){const t=await source(s);map[s].head=put(s,t.im,t.rect,p('head'));}
 const neck=await source('neck'),coatRaw=await source('coat'),skirtRaw=await source('skirt');
 // Extend only a narrow interior waist seam using the existing material pixels.
 // This underlap is for alternate outfits; it does not move the outer silhouette.
 function waistUnderlap(t,up){const pad=18,src= createCanvas(t.im.width,t.im.height),sg=src.getContext('2d');sg.drawImage(t.im,0,0);const a=sg.getImageData(0,0,src.width,src.height).data,c=createCanvas(src.width,src.height+pad),g=c.getContext('2d'),dy=up?pad:0;g.drawImage(src,0,dy);const x0=Math.round(center-t.rect[0]);for(let x=Math.max(0,x0-17);x<Math.min(src.width,x0+18);x++){let at=-1;for(let y=0;y<src.height;y++)if(a[(y*src.width+x)*4+3]>=128){if(at<0||!up)at=y;}if(at<0)continue;const from=up?at:at-2;if(from<0||from+3>src.height)continue;const target=up?at+dy-pad:at+dy;g.drawImage(src,x,from,1,3,x,target,1,pad);}return{im:c,rect:[t.rect[0],t.rect[1]-dy,t.rect[2],t.rect[3]+pad]};}
 const coat=waistUnderlap(coatRaw,false),skirt=waistUnderlap(skirtRaw,true);
 map.coat.body={...put('coat',coat.im,coat.rect,p('body')),under:[{...put('coat',neck.im,neck.rect,p('body')),tag:'neck'}]};
 map.skirt.skirt=put('skirt',skirt.im,skirt.rect,p('skirt'),{aligned:true});
 for(const [side,k]of [['far',far],['near',near]]){
  const sl=await source('sleeve'+k),ha=await source('hand'+k),a=p(side+'Arm'),h=p(side+'Hand');
  const hc=createCanvas(ha.im.width,ha.im.height),hg=hc.getContext('2d');hg.drawImage(ha.im,0,0);const dat=hg.getImageData(0,0,hc.width,hc.height).data;
  let points=[];for(let y=0;y<Math.min(8,hc.height);y++)for(let x=0;x<hc.width;x++)if(dat[(y*hc.width+x)*4+3]>=128)points.push([x,y]);
  if(!points.length)throw Error('no cuff '+d+side);
  const hx=ha.rect[0]+points.reduce((a,x)=>a+x[0],0)/points.length,hy=ha.rect[1]+points.reduce((a,x)=>a+x[1],0)/points.length;
  // Real sleeve cuff / forearm joint in source coordinates, same native parent.
  // Add a short hidden overlap at the forearm root from real top skin pixels;
  // the copy sits under the sleeve cuff rather than extending visible art.
  const pad=5,handImg=createCanvas(hc.width,hc.height+pad),handG=handImg.getContext('2d');handG.drawImage(ha.im,0,pad);handG.drawImage(ha.im,0,0,hc.width,3,0,0,hc.width,pad);
  const handRect=[ha.rect[0],ha.rect[1]-pad,ha.rect[2],ha.rect[3]+pad];
  map.coat[side+'Arm']=put('coat',sl.im,sl.rect,a);
  map.coat[side+'Hand']=put('coat',handImg,handRect,{...h,x:hx-center,y:hy-foot},{elbow:[hx-sl.rect[0],hy-sl.rect[1]]});
  const leg=await source('leg'+k),boot=await source('boot'+k),upper=p(side),lower=p(side+'Boot');
  if(lower){
   const split=Math.round(foot+lower.y),rel=split-leg.rect[1],uw=Math.min(leg.rect[3],Math.max(1,rel+12)),ly=Math.max(0,rel-12);
   for(const [bone,y0,hh,anchor]of [[side,0,uw,upper],[side+'Boot',ly,leg.rect[3]-ly,lower]]){
    const c=createCanvas(leg.rect[2],hh);c.getContext('2d').drawImage(leg.im,0,y0,leg.rect[2],hh,0,0,leg.rect[2],hh);
    map.socks[bone]=put('socks',c,[leg.rect[0],leg.rect[1]+y0,leg.rect[2],hh],anchor);
   }
   const sh=put('shoes',boot.im,boot.rect,lower);map.shoes[side+'Boot']={...sh,mode:'boot',hideBelow:sh.box[1]+2};
  }else{
   map.socks[side]=put('socks',leg.im,leg.rect,upper);
   const sh=put('shoes',boot.im,boot.rect,upper);map.shoes[side]={...sh,mode:'boot',hideBelow:sh.box[1]+2};
  }
 }
 for(const s of slots)data[s].views[d]=map[s];
}
for(const s of slots){const p='art-source/actor-parts/'+folder[s]+'/'+id;writeFileSync(p+'.json',JSON.stringify([data[s]],null,2)+'\n');writeFileSync(p+'.png',atlas[s].toBuffer('image/png'));}
console.log('Six shared slots, source-calibrated 5 directions; original cast unchanged.');
