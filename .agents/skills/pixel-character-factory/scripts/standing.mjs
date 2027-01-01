import {createHash} from "node:crypto";
import {plan,rescale} from "./proportions.mjs";
import {difference,renderRest} from "./compare.mjs";
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {finishRig} from './parts.mjs';

export async function standingArt(root,{body,standing},out){
  const bytes=readFileSync(join(root,'pieces.json'));
  const rects=JSON.parse(bytes);
  if(standing?.pieces)assert.equal(createHash('sha256').update(bytes).digest('hex'),standing.pieces,'骨点标注已变更');
  if(standing?.concept)assert.equal(createHash('sha256').update(readFileSync(join(root,'concept.png'))).digest('hex'),standing.concept,'全身原画已变更');
  const sheets={},source={},views={},original={},references={},fidelity={};
  for(const key of ["front","back","under"]){
    const png=readFileSync(join(root,key+".png"));
    assert(createHash("sha256").update(png).digest("hex")===standing?.[key],key+" 站姿原图已变更，需重新校准分件");
    sheets[key]=await loadImage(png);
  }
  for(const dir of ['down','se','right','ne','up']){
    const v=rects[dir];
    assert(v?.sheet===(['ne','up'].includes(dir)?'back':'front'),dir+' 站姿方向错误');
    const [l,t,r,b]=v.bounds;
    assert([l,t,r,b].every(Number.isInteger)&&l>=0&&t>=0&&r>l&&b>t&&r<=sheets[v.sheet].width&&b<=sheets[v.sheet].height,dir+' 原画边界');
    assert(l<v.center&&v.center<r&&t<v.belt&&v.belt<v.hem&&v.hem<b,dir+' 腰线');
    for(const joints of [v.joints,v.legs])assert(joints?.length===2&&joints.every(j=>j.length===4&&
      j.every((n,i)=>Number.isFinite(n)&&(i%2?n>=t&&n<b:n>=l&&n<r))&&j[1]<j[3]),dir+' 骨点越界');
    for(const patch of [v.pants,v.under,...(v.hiddenArm?[v.hiddenArm]:[])]){
      const [x,y,u,z]=patch??[];
      assert(x>=0&&y>=0&&u>x&&z>y&&u<=sheets.under.width&&z<=sheets.under.height,dir+' 补绘区域错误');
    }
    const {model,reference}=split(dir,v,sheets[v.sheet],sheets.under);
    references[dir]=reference;
    const raw=fidelity[dir]=difference(reference,renderRest(model),out,"source-"+dir,model.rig.bones);
    assert(raw.iou>.97&&raw.mae<10,dir+" 原图分件偏差 "+JSON.stringify(raw));
    const proportion=plan(model,body);
    proportion.collar=v.collar;
    source[dir]=rescale(model,proportion);original[dir]=renderRest(model);
    const head=model.images.head;
    views[dir]={proportion,runHeadLift:v.runHeadLift,head:[head.width,head.height,...model.parts.find(p=>p.id==='head').pivot]};
  }
  return {source,views,original,references,rects,fidelity};
}

function split(dir,v,sheet,under){
  const [left,top,right,sole]=v.bounds,w=right-left,h=sole-top;
  const k=976/h,X=x=>Math.round(576+(x-v.center)*k),Y=y=>Math.round(1320+(y-sole)*k);
  const side=!['down','up'].includes(dir);
  const surface=()=>createCanvas(w,h).getContext('2d');
  function pixels(draw){
    const c=surface();c.translate(-left,-top);draw(c);
    return new Uint32Array(c.getImageData(0,0,w,h).data.buffer);
  }
  const mask=points=>pixels(c=>{
    if(!points)return;
    c.beginPath();for(const p of points)c.lineTo(...p);c.closePath();c.fill();
  });
  const head=mask([[left,top],[left,v.chin[0][1]],...v.chin,[right,v.chin.at(-1)[1]],[right,top]]);
  const [a,b]=v.arms.map(mask);
  const original=pixels(c=>c.drawImage(sheet,0,0));
  const reference=createCanvas(1152,1408);
  reference.getContext('2d').drawImage(sheet,left,top,w,h,X(left),Y(top),X(right)-X(left),976);
  const patch=([x,y,r,t,u,z,end,bottom])=>pixels(c=>c.drawImage(under,x,y,r-x,t-y,u,z,end-u,bottom-z));
  const lining=patch(v.under);
  const pants=v.legs.map(([x,y])=>patch([...v.pants,x-65/k,y,x+65/k,v.hem+48/k]));
  const layers=Array.from({length:6},()=>new Uint32Array(w*h));
  const [hair,body,arm,other,leg,rear]=layers;
  const hidden=v.hiddenArm?patch(v.hiddenArm):null;
  for(let i=0;i<w*h;i++){
    const x=i%w+left,y=Math.floor(i/w)+top,color=original[i];
    if(!(color>>>24))continue;
    if(head[i]>>>31)hair[i]=color;
    else if(a[i]>>>31)arm[i]=color;
    else if(b[i]>>>31)other[i]=color;
    else if(y<v.hem)body[i]=color;
    else if(dir==='right')leg[i]=rear[i]=color;
    else if((x<v.divide)===(v.legs[0][0]<v.divide))leg[i]=color;
    else rear[i]=color;
    if(hidden&&!other[i]&&body[i]>>>31)other[i]=hidden[i];
    if(y<v.hem){
      if(!hair[i]&&!body[i]&&(!side||!other[i]||dir==='right')&&color>>>31)body[i]=lining[i];
      if(body[i]>>>31){leg[i]=pants[0][i];rear[i]=pants[1][i]}
    }
  }
  // Continue the native neckline underneath the jaw. The torso patch has its own collar.
  if(v.neck)for(let x=v.neck[0];x<=v.neck[1];x++){
    for(let y=1;y<h;y++){
      const i=y*w+x-left;
      if(!(body[i]>>>31)||!(hair[i-w]>>>31))continue;
      const [l,r,sx,sy]=v.neck;
      for(let j=sx?-5:1;j<=Math.ceil(54/k);j++){
        if(j>0&&!(hair[i-j*w]>>>31))break;
        if(j<=0&&!(body[i-j*w]>>>31))continue;
        const u=(x-l)/(r-l);
        const sample=(sy-top+Math.min(6,Math.max(0,Math.floor(j/5))))*w+sx-left+Math.round((u-.5)*14);
        body[i-j*w]=sx?original[sample]:body[i];
      }
      break;
    }
  }
  const bones={hip:[null,576,Y(v.legs[0][1])],chest:['hip',576,Y(v.belt-60/k)]},parts=[],images={};
  function add(id,parent,data,x,y,start=top,end=sole){
    let l=w,r=0,t=h,b=0;
    for(let j=Math.max(0,Math.floor(start-top));j<Math.min(h,Math.ceil(end-top));j++){
      for(let i=0;i<w;i++)if(data[j*w+i]>>>30){
        l=Math.min(l,i);r=Math.max(r,i+1);t=Math.min(t,j);b=Math.max(b,j+1);
      }
    }
    assert(r>l&&b>t,dir+' '+id);
    const c=surface(),raw=c.createImageData(w,h);
    new Uint32Array(raw.data.buffer).set(data);c.putImageData(raw,0,0);
    const u=X(left+l),z=Y(top+t);
    const im=createCanvas(X(left+r)-u,Y(top+b)-z);
    im.getContext('2d').drawImage(c.canvas,l,t,r-l,b-t,0,0,im.width,im.height);
    const px=x==null?u:X(x),py=y==null?z:Y(y);
    bones[id]=[parent,px,py];images[id]=im;
    parts.push({id,path:id+'.png',pivot:[px-u,py-z],license:'Pixel Isekai HD'});
  }
  function sleeve(n,name,data){
    const [x,y,u,z]=v.joints[n];
    add(name+'Arm','chest',data,x,y,top,z+19/k);
    add(name+'Hand',name+'Arm',data,u,z,z-19/k);
  }
  if(side)sleeve(1,'far',other);
  for(const [n,name,data] of [[1,'far',rear],[0,'near',leg]]){
    const [x,y,u,z]=v.legs[n];
    add(name,'hip',data,x,y,top,side?z+24/k:sole);
    if(side)add(name+'Boot',name,data,u,z,z-24/k);
  }
  add('body','chest',body,v.center,v.belt-100/k,top,v.belt+48/k);
  add('skirt','hip',body,null,null,v.belt);
  if(!side)sleeve(1,'far',other);
  sleeve(0,'near',arm);
  add('head','chest',hair,v.chin[Math.floor(v.chin.length/2)][0],v.chin[0][1]);
  return {model:finishRig(bones,parts,images,14,true),reference};
}

export function restPose(clips, { preserveRunReach = false } = {}){
  const {tracks,duration}=clips.idle;
  for(const [id,keys] of Object.entries(tracks)){
    for(const key of keys){
      const p=2*Math.PI*key[0]/duration;
      key[1]=id==='chest.y'?-2*(1-Math.cos(p)):id==='head.r'?.45*Math.sin(p):
        id==='skirt.ffd'?.12*Math.sin(p):/\.scale[XY]$/.test(id)?1:0;
    }
  }
  for(const name of ['walk','run']){
    const t=clips[name].tracks;
    for(const arm of ['near','far']){
      delete t[arm+'Arm.y'];delete t[arm+'Arm.x'];
      if(name==="run"&&preserveRunReach)continue;
      for(const frame of t[arm+'Hand.y']??[])frame[1]*=.55;
    }
  }
}
