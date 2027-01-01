import {createCanvas} from '@napi-rs/canvas';
import {directions} from './templates.mjs';

export function animalRig(dir,art){
  const i=directions.indexOf(dir),side=[0,.72,1,.72,0][i],back=i>2;
  const bones={hip:[null,576,1090]},images={},parts=[];
  function add(id,img,x,y,w,h,px,py,flip=false){
    const canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
    if(flip){ctx.translate(w,0);ctx.scale(-1,1)}
    ctx.drawImage(img,0,0,w,h);
    images[id]=canvas;
    bones[id]=['hip',576+Math.round(x),y];
    parts.push({id,path:id+'.png',pivot:[px,py],license:'Pixel Isekai HD'});
  }
  const span=side*125;
  const tail=()=>add('tail',art.tail,-span*1.4-(side?0:94),1065,122,292,28,264,true);
  const head=()=>add('head',art.head,side*174,992,360,312,180,228);
  const foot=(front,near)=>{
    const shift=(1-side)*(near?1:-1)*(front?61:118);
    const h=front?214:238,w=front?95:146;
    add((near?'near':'far')+(front?'Front':'Hind'),front?art.arm:art.leg,
      (front?span:-span)+shift,1348-h,w,h,w/2,28,!side&&!near);
  };
  if(!back)tail();
  if(back)head();
  foot(false,false);foot(true,false);
  if(!side)foot(back,true);
  add('body',art.body,0,1060,Math.round(316+124*side),264,158+62*side,132);
  if(side)foot(false,true);
  foot(side?true:!back,true);
  if(back)tail();else head();
  const rig={size:[1152,1408],bones,layers:parts.map(p=>p.id),meshes:{}};
  return {rig,images,parts};
}
export function animalMotions(dir){
  const clips={},side=[0,.72,1,.72,0][directions.indexOf(dir)];
  for(const [id,n] of Object.entries({idle:40,walk:24,run:16,jump:24,greet:36,bow:32})){
    const tracks={},run=id==='run',move=run||id==='walk';
    for(let tick=0;tick<=n;tick++){
      const p=tick/n*2*Math.PI,b=Math.sin(p),lift=(1-Math.cos(p))/2;
      const key=(name,v)=>(tracks[name]??=[]).push([tick*40,v]);
      key('hip.y',id==='jump'?-190*lift:run?-21*lift:0);
      key('body.y',move?5*Math.sin(2*p):4*b);
      key('head.y',id==='bow'?71*lift:move?7*Math.sin(2*p-.4):5*b);
      key('head.r',id==='greet'?13*b:id==='bow'?20*lift:2*b);
      key('tail.r',10+Math.sin(p-.4)*(id==='greet'?30:15));
      for(const [j,limb] of ['nearFront','farFront','nearHind','farHind'].entries()){
        const a=p+(run?[0,.5,Math.PI,Math.PI+.5]:[0,Math.PI,Math.PI,0])[j];
        key(limb+'.r',move?side*(run?29:19)*Math.sin(a):id==='jump'?(j<2?-1:1)*29*lift:0);
        key(limb+'.y',move?-(run?47:32)*Math.max(0,Math.cos(a)):0);
      }
    }
    clips[id]={duration:n*40,tracks};
  }
  return clips;
}
