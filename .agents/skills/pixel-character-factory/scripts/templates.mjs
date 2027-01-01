import {readFileSync} from 'node:fs';
import {artPrompts} from './art-prompts.mjs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import assert from 'node:assert/strict';
import {join} from 'node:path';

export const directions=['down','se','right','ne','up'];
const forms=Object.freeze({male:true,female:true,sturdy:true,child:true,quadruped:true});
export function validate(profile){
  assert(/^[a-z][a-z0-9_-]{1,48}$/.test(profile.id??'')&&Object.hasOwn(forms,profile.body),'体型或 ID 无效');
  for(const field of ['name','identity'])assert(typeof profile[field]==='string'&&profile[field].trim(),field);
  if(profile.cell!=null)assert(Number.isInteger(profile.cell)&&profile.cell>=2);
}
export function prompt(p){
  validate(p);
  // This entry describes the game sheet. The initial illustration has its own brief.
  if(p.body!=='quadruped')return artPrompts(p).front;
  const subject='Original character from 像素尽头, a warm hand-painted fantasy world. Classic Japanese animation, fine tapered colored ink, layered cel shadows, upper left warm light, cool violet shade, luminous nuanced eyes. Keep existing occupation, materials and signature colors. Subtle stepped square embroidery. No modern accessories, text or unrelated lore. '+p.name+' '+p.identity+' Transparent PNG, HD pixel art anime JRPG, clean outlines, no labels, props or ground shadow.';
  return subject+' Five rows front, front-right, right, rear-right, back. Five isolated columns per row: head, legless headless tailless torso, front leg, hind leg, tail. Same scale, clear gaps, each piece connected. No full figures.';
}

// Segment the alpha plane globally. A shifted column is fine, a missing limb is not.
export function separate(canvas,count){
  const {width:w,height:h}=canvas;
  assert(w>=640&&h>=640&&w*h<=24000000,'分件图尺寸不合格');
  const ctx=canvas.getContext('2d'),pixels=ctx.getImageData(0,0,w,h).data;
  const marks=new Int32Array(w*h),queue=new Int32Array(w*h);
  const groups=[];
  let label=0;
  for(let i=0;i<w*h;i++){
    if(marks[i]||pixels[4*i+3]<100)continue;
    let size=1,l=w,t=h,r=0,b=0;
    queue[0]=i; marks[i]=++label;
    for(let j=0;j<size;j++){
      const at=queue[j],x=at%w,y=Math.floor(at/w);
      l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);
      for(const k of [at-1,at+1,at-w,at+w]){
        if(marks[k]!==0||pixels[k*4+3]<100||Math.abs(k%w-x)>1)continue;
        marks[k]=label;queue[size++]=k;
      }
    }
    if(size>w*h/(count*18))groups.push({l,t,r,b,label,size});
  }
  assert.equal(groups.length,count,'分件数错误或粘连 '+groups.length+'/'+count);
  groups.sort((a,b)=>a.t+a.b-b.t-b.b);
  const cols=count/5;
  return directions.map((dir,line)=>{
    const row=groups.slice(line*cols,(line+1)*cols).sort((a,b)=>a.l-b.l);
    return row.map(({l,t,r,b,label,size},col)=>{
      const width=r-l+1,height=b-t+1;
      assert(l>0&&t>0&&r<w-1&&b<h-1&&width>=40&&height>=68&&size>width*height*.22,dir+' 分件破损 '+col);
      assert(Math.abs((t+b)/2/h*5-line-.5)<.48&&Math.abs((l+r)/2/w*cols-col-.5)<.65,'行列错位 '+dir);
      const im=createCanvas(width,height),c=im.getContext('2d'),raw=ctx.getImageData(l,t,width,height);
      const spans=[];
      for(let y=0;y<height;y++){
        let lo=width,hi=0;
        for(let x=0;x<width;x++){
          if(marks[(t+y)*w+l+x]!==label)raw.data[(y*width+x)*4+3]=0;
          else {lo=Math.min(lo,x);hi=Math.max(hi,x)}
        }
        spans.push([lo,hi]);
      }
      c.putImageData(raw,0,0);
      const center=f=>{const [a,b]=spans[Math.floor(f*height)];return (a+b)/2/width};
      const joint=(lo,hi)=>{
        let best=Infinity,at=lo;
        for(let y=Math.ceil(lo*height);y<hi*height;y++){
          const [a,b]=spans[y],score=(b-a)/width+Math.abs(y/height-(lo+hi)/2)*.55;
          if(score<best){best=score;at=y/height}
        }
        return at;
      };
      return {im,rect:[l,t,width,height],center,joint};
    });
  });
}
export async function prepare(root,p){
  validate(p);
  assert.equal(p.body,'quadruped','人形必须从完整五向站姿拆件');
  const sheet=await loadImage(readFileSync(join(root,'turnaround.png')));
  const canvas=createCanvas(sheet.width,sheet.height);
  canvas.getContext('2d').drawImage(sheet,0,0);
  const rows=separate(canvas,25);
  const source={},rects={},views={};
  const keys=['head','body','arm','leg','tail'];
  for(const [i,dir] of directions.entries()){
    source[dir]=Object.fromEntries(rows[i].map(({im},j)=>[keys[j],im]));
    rects[dir]=Object.fromEntries(rows[i].map(({rect},j)=>[keys[j],rect]));
    views[dir]={animal:true};
  }
  return {source,rects,views};
}
