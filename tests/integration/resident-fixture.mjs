// Read-only fixtures for proportion and motion regression on the original sheets.
import {rescale,plan} from '../../.agents/skills/pixel-character-factory/scripts/proportions.mjs';
import {finishRig} from '../../.agents/skills/pixel-character-factory/scripts/parts.mjs';
import {directions,separate,validate,prepare as quadruped} from '../../.agents/skills/pixel-character-factory/scripts/templates.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import assert from 'node:assert/strict';
import {join} from 'node:path';

function crop(image,x,y,w,h,width=w,height=h,flip=false){
  const canvas=createCanvas(width,height),c=canvas.getContext('2d');
  if(flip){c.translate(width,0);c.scale(-1,1)}
  c.drawImage(image,x,y,w,h,0,0,width,height);
  return canvas;
}
const resize=(im,w,h,flip)=>crop(im,0,0,im.width,im.height,w,h,flip);

// Isolate the largest connected silhouette in each cell; never trust transparent padding.
function extract(image,x,y,w,h){
  const c=crop(image,x,y,w,h).getContext('2d');
  const pixels=c.getImageData(0,0,w,h),data=pixels.data;
  const labels=new Int32Array(w*h);
  let id=0,best=0,largest=0;
  for(let i=0;i<labels.length;i++){
    if(labels[i]||data[i*4+3]<80)continue;
    const stack=[i];labels[i]=++id;
    for(let n=0;n<stack.length;n++){
      const j=stack[n];
      for(const k of [j-1,j+1,j-w,j+w]){
        if((k===j-1&&j%w===0)||(k===j+1&&j%w===w-1))continue;
        if(labels[k]===0&&data[k*4+3]>=80){labels[k]=id;stack.push(k)}
      }
    }
    if(stack.length>largest){largest=stack.length;best=id}
  }
  assert(largest>w*h*.12,'Empty or misplaced part at '+x+','+y);
  let l=w,r=0,t=h,b=0;
  for(let i=0;i<labels.length;i++){
    if(labels[i]!==best){data[i*4+3]=0;continue}
    const u=i%w,v=Math.floor(i/w);
    l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v);
  }
  assert(l>0 && t>0 && r<w-1 && b<h-1,'Clipped silhouette at '+x+','+y);
  c.putImageData(pixels,0,0);
  return {rect:[x+l,y+t,r-l+1,b-t+1],image:crop(c.canvas,l,t,r-l+1,b-t+1)};
}
export async function sources(root,recipe){
  const sheet=await loadImage(join(root,recipe.sheet)),{rows,columns}=recipe;
  assert.equal(rows.at(-1),sheet.height);assert.equal(columns.at(-1),sheet.width);
  const source={},rects={};
  for(const [i,dir] of ['se','right','ne','up'].entries()){
    source[dir]={};rects[dir]={};
    for(const [j,id] of ['head','body','arm','leg'].entries()){
      const part=extract(sheet,columns[j],rows[i],columns[j+1]-columns[j],rows[i+1]-rows[i]);
      source[dir][id]=part.image;rects[dir][id]=part.rect;
    }
  }
  source.down={};
  for(const id of ['head','body','skirt','left','right','leg','boot'])
    source.down[id]=await loadImage(join(root,'..',recipe.front,id+'.png'));
  return {source,rects};
}

export function bind(dir,art,v){
  const bones={hip:[null,576,963],chest:['hip',576,862]},images={},parts=[];
  const down=dir==='down',back=dir==='up',side=!down&&!back;
  function add(id,parent,x,y,img,px,py){
    bones[id]=[parent,576+x,y];images[id]=img;
    parts.push({id,path:id+'.png',pivot:[px,py],license:'Pixel Isekai HD'});
  }
  const scale=v.scale??1,legLength=Math.round(312*scale),hip=1320-legLength;
  const top=hip-Math.round(286*scale);
  bones.hip[2]=hip-Math.round(45*scale);
  bones.chest[2]=top+Math.round(140*scale);
  function arm(near){
    const id=near?'near':'far',x=v.shoulder[near?0:1];
    if(v.arm){
      const h=Math.round((v.armHeight??295)*scale),im=resize(art.arm,v.arm,h,!side&&!near);
      const px=Math.round(v.arm*(near||side?v.armPivot:1-v.armPivot));
      const y=top+Math.round((v.shoulderDrop??53)*scale),joint=Math.round(h*v.elbow);
      add(id+'Arm','chest',x,y,crop(im,0,0,v.arm,joint+17),px,40);
      add(id+'Hand',id+'Arm',x,y+joint-40,crop(im,0,joint-17,v.arm,h-joint+17),px,17);
      return;
    }
    const im=down?resize(near?art.right:art.left,108,277):resize(art.arm,103,284,back&&!near);
    const pivot=down?(near?37:71):52;
    add(id+'Arm','chest',x,775,crop(im,0,0,im.width,133),pivot,40);
    add(id+'Hand',id+'Arm',x,852,crop(im,0,97,im.width,im.height-97),pivot,20);
  }
  function leg(near){
    const id=near?'near':'far',x=(near?1:-1)*v.hips;
    if(v.leg){
      const im=resize(art.leg,v.leg,legLength,!side&&!near);
      if(!side)add(id,'hip',x,hip,im,near?v.toe:v.leg-v.toe,0);
      else{
        const knee=Math.round(legLength*v.knee);
        add(id,'hip',x,hip,crop(im,0,0,v.leg,knee+16),v.toe,0);
        add(id+'Boot',id,x,hip+knee,crop(im,0,knee-16,v.leg,legLength-knee+16),v.toe,16);
      }
      return;
    }
    const im=resize(down&&near?art.boot:art.leg,side?124:108,312,back&&!near);
    if(!side)add(id,'hip',x,1008,im,v.toe,0);
    else{
      add(id,'hip',x,1008,crop(im,0,0,124,148),v.toe,0);
      add(id+'Boot',id,x,1138,crop(im,0,109,124,203),v.toe,21);
    }
  }
  const armsInFront=down||(back&&v.coverSleeves);
  if(!armsInFront)arm(false);
  if(back&&!armsInFront)arm(true);
  leg(false);leg(true);
  const [w,h,offset]=v.body,base=resize(art.body,w,h),split=down&&!v.arm?179:Math.round(v.belt*h);
  const skirt=down&&!v.arm?resize(art.skirt,307,173):crop(base,0,split,w,h-split);
  add('skirt','hip',offset,top+split,skirt,skirt.width/2,0);
  add('body','chest',offset,top,down&&!v.arm?base:crop(base,0,0,w,split+13),w/2,0);
  if(armsInFront)arm(false);
  if(!back||armsInFront)arm(true);
  const [hw,hh,hx,hy]=v.head;
  add('head','chest',0,top+5,resize(art.head,hw,hh),hx,hy);
  const model=finishRig(bones,parts,images,v.travel??21,back);
  return v.proportion?rescale(model,v.proportion):model;
}
export const forms=Object.freeze({
  male:{head:426,width:308,shoulder:131,arm:121,leg:122,height:355,travel:12},
  female:{head:436,width:289,shoulder:111,arm:100,leg:102,height:350,travel:23},
  sturdy:{head:419,width:371,shoulder:153,arm:148,leg:137,height:376,travel:9},
  child:{head:414,width:227,shoulder:84,arm:78,leg:82,height:262,travel:16,scale:.77},
  quadruped:{animal:true},
});
export async function prepare(root,p){
  if(p.body==='quadruped')return quadruped(root,p);
  validate(p);
  const form=forms[p.body];
  const png=readFileSync(join(root,'turnaround.png'));
  const sheet=await loadImage(png);
  // A repainted sheet must never inherit the prior drawing's socket measurements.
  const fit=p.fit&&createHash('sha256').update(png).digest('hex')===p.fitSource?p.fit:null;
  const canvas=createCanvas(sheet.width,sheet.height);
  canvas.getContext('2d').drawImage(sheet,0,0);
  const rows=separate(canvas,20);
  const source={},rects={},views={};
  for(const [i,dir] of directions.entries()){
    const keys=['head','body','arm','leg'];
    const row=rows[i];
    source[dir]=Object.fromEntries(row.map(({im},j)=>[keys[j],im]));
    rects[dir]=Object.fromEntries(row.map(({rect},j)=>[keys[j],rect]));
    const [head,body,arm,leg]=row, s=form.scale??1;
    const hw=Math.round(form.head*Math.min(1.16,Math.max(.82,head.im.width/head.im.height)));
    const w=Math.round(form.width*[1,.93,.77,.93,1][i]);
    const broadFront=p.body==="sturdy"&&dir==="down";
    const stance=p.body==='sturdy'?[.64,-.46,-.19,.46,.64]:[.49,-.33,.06,.33,.49];
    const shoulder=Math.round(form.shoulder*[1,-.76,-.17,.76,1][i]);
    views[dir]={...form,scale:s,head:[hw,form.head,Math.round(hw*(.5+[0,.045,.09,.045,0][i])),form.head-35],
      body:[w,form.height,0],shoulder:[shoulder,-shoulder],hips:Math.round(stance[i]*form.leg),
      toe:Math.round(leg.center(.22)*form.leg),belt:body.joint(.53,.69),
      elbow:arm.joint(.37,.55),knee:leg.joint(.36,.51),armPivot:arm.center(.21),
      // Separate the elbow from the narrow glove cuff. Fit the sleeve cap below the collar.
      ...(broadFront?{arm:122,armHeight:338,shoulderDrop:75,shoulder:[167,-167],
        elbow:arm.joint(.405,.455)}:{})};
    if(fit?.[dir]){
      const {shoulderX:x,shoulderY:y,hipX:hips,armWidth:width,armHeight:length,legWidth,
        torsoWidth:torso,headX:shift,chinOverlap:drop,coverSleeves=false}=fit[dir];
      assert([x,y,hips,width,length,legWidth,torso,shift,drop].every(Number.isFinite),dir+' 缺少静态绑定参数');
      assert([width,length,legWidth,torso].every(n=>Number.isInteger(n)&&n>0&&n<=600),dir+' 分件尺寸无效');
      Object.assign(views[dir],{shoulder:[x,-x],shoulderDrop:y,arm:width,armHeight:length,
        coverSleeves,body:[torso,form.height,0],hips,leg:legWidth,toe:Math.round(leg.center(.22)*legWidth),elbow:arm.joint(.415,.48),
        head:[hw,form.head,views[dir].head[2]-shift,form.head-drop]});
    }
  }
  for(const dir of directions)views[dir].proportion=plan(bind(dir,source[dir],views[dir]),p.body);
  return {source,rects,views};
}
