import {createCanvas} from '@napi-rs/canvas';
import assert from 'node:assert/strict';

export const baseline=2.8;
const offsets=Object.freeze({male:0,female:-.3,sturdy:.2,child:-.6,tall:1.2});
export function targetHeads(body){
  if(body==='quadruped')return null;
  assert(Object.hasOwn(offsets,body),'未知人形体型 '+body);
  return +(baseline+offsets[body]).toFixed(2);
}
export function checkRatios(body,ratios){
  const target=targetHeads(body);
  if(target===null)return [];
  const issues=[];
  for(const [dir,n] of Object.entries(ratios)){
    if(!Number.isFinite(n)||Math.abs(n-target)>.080001)issues.push(dir+' heads '+n+' expected '+target+' ±0.08');
  }
  const all=Object.values(ratios);
  if(all.length!==5)issues.push('需要五个原生视角');
  if(Math.max(...all)-Math.min(...all)>.120001)issues.push('转向头身比变化超过 0.12');
  return issues;
}
export function span(canvas){
  const {width:w,height:h}=canvas;
  const data=canvas.getContext('2d').getImageData(0,0,w,h).data;
  let top=h,end=0;
  for(let i=3;i<data.length;i+=4)if(data[i]>=128){
    const y=Math.floor(i/4/w);
    top=Math.min(top,y);end=Math.max(end,y+1);
  }
  assert(end>top,'空白轮廓');
  return {top,end,height:end-top};
}

// Preserve sole and crown. Scale the head uniformly around the chin.
// These are the same three factors used in the approved A–E lineup.
export function plan(model,body){
  const target=targetHeads(body);
  const {rig,images,parts}=model;
  const start=id=>rig.bones[id][2]-parts.find(p=>p.id===id).pivot[1];
  const head=span(images.head);
  const chin=start('head')+head.end;
  const sole=Math.max(...['far','near'].map(side=>{
    const id=images[side+'Boot']?side+'Boot':side;
    return start(id)+span(images[id]).end;
  }));
  const actual=1+(sole-chin)/head.height;
  assert(actual>1&&Number.isFinite(actual));
  return {target,actual,chin,sole,face:actual/target,x:(target/actual)**-.38,
    y:(actual-actual/target)/(actual-1)};
}
export function rescale(model,fit){
  const {rig,images,parts}=model;
  const skirt=images.skirt;
  const syBody=fit.y+(fit.collar??0)/(fit.sole-fit.chin);
  const y=n=>fit.sole+(n-fit.sole)*syBody;
  for(const [id,bone] of Object.entries(rig.bones)){
    const head=id==='head';
    const sx=head?fit.face:fit.x,sy=head?fit.face:syBody;
    bone[1]=576+(bone[1]-576)*fit.x;
    bone[2]=head?y(fit.chin)+(fit.collar??0)+(bone[2]-fit.chin)*sy:y(bone[2]);
    const im=images[id];
    if(!im)continue;
    const p=parts.find(p=>p.id===id);
    const image=createCanvas(Math.round(im.width*sx),Math.round(im.height*sy));
    image.getContext('2d').drawImage(im,0,0,image.width,image.height);
    p.pivot=[p.pivot[0]*image.width/im.width,p.pivot[1]*image.height/im.height];
    images[id]=image;
  }
  for(const vertex of rig.meshes.skirt.vertices){
    vertex[0]=vertex[0]/skirt.width*images.skirt.width;
    vertex[1]=vertex[1]/skirt.height*images.skirt.height;vertex[2]*=fit.x;
  }
  return model;
}
