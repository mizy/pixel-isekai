import {createCanvas,loadImage} from '@napi-rs/canvas';
import {writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {render} from './render.mjs';

import {artPrompts} from './art-prompts.mjs';

export const portraitPrompt=p=>artPrompts(p).portrait;

export async function faceFile(file,out){
  const img=await loadImage(file);
  assert(img.width>=512&&Math.abs(img.width/img.height-1)<.035,'头像需正方形');
  const canvas=createCanvas(960,960),ctx=canvas.getContext('2d');
  ctx.drawImage(img,0,0,960,960);
  const {data}=ctx.getImageData(0,0,960,960);
  assert(data[3]<60&&data[959*4+3]<60,'头像缺透明背景');
  const dark=(x,y)=>{
    const i=(960*y+x)*4;
    return data[i+3]>200&&data[i+1]<115&&data[i]<170;
  };
  // Detect the horizontal lip contour between the nose and chin.
  let best=0,mx,my;
  for(let y=535;y<=652;y++){
    let sum=0,n=0;
    for(let x=408;x<552;x++)if(dark(x,y)){sum+=x;n++}
    if(n>best&&Math.abs(sum/n-480)<32){best=n;mx=sum/n;my=y}
  }
  // A moustache can contain a wider dark line than the mouth. Look for
  // a narrow, bright smile bounded by ink above and below on both sides.
  let teeth=0;
  for(let y=425;y<=630;y++){
    let sum=0,n=0;
    for(let x=405;x<555;x++){
      const i=4*(960*y+x);
      if(data[i+3]>225&&data[i]>205&&data[i+1]>171&&data[i+2]>145&&
        dark(x,y-10)&&[3,4,5,6,7,8].some(d=>dark(x,y+d))){sum+=x;n++}
    }
    if(n>teeth&&n>44&&Math.abs(sum/n-480)<22){
      teeth=n;best=n;mx=sum/n;my=y+4;
    }
  }
  assert(best>10,'未检测到闭口嘴线');
  const eyes=[];
  for(const sign of [-1,1]){
    let peak=0,px,py;
    for(let y=my-(teeth?151:184);y<=my-104;y++){
      let sum=0,n=0;
      for(let dx=48;dx<137;dx++){
        const x=Math.round(mx)+sign*dx;
        if(dark(x,y)&&(!teeth||data[4*(960*y+x)+1]<55)){sum+=x;n++}
      }
      if(n>peak){peak=n;px=sum/n;py=y}
    }
    assert(peak>=22,'未检测到双眼');
    eyes.push([px,py]);
  }
  const gap=eyes[1][0]-eyes[0][0];
  assert(gap>104&&gap<257&&Math.abs(eyes[0][1]-eyes[1][1])<38,'眼睛位置异常');
  const face=[mx/6,my/6,eyes[0][0]/6,eyes[1][0]/6,(eyes[0][1]+eyes[1][1])/12+3,8.3,4.9]
    .map(v=>Math.round(v*10)/10);
  writeFileSync(join(out,'dialogue.webp'),canvas.toBuffer('image/webp',96));
  writeFileSync(join(out,'face.json'),JSON.stringify(face));
  return face;
}
export function portraitFile(root){
  const normal=root.replaceAll('\\','/');
  const match=normal.match(/(?:^|\/)art-source\/characters\/([a-z0-9_-]+)\/?$/);
  return match?join('art-source/actor-parts/expressions',match[1],'dialogue.png'):join(root,'dialogue.png');
}
export async function dialogue(root,p,out){
  if(p.body==='quadruped')return;
  const file=portraitFile(root);
  const brief=portraitPrompt(p);
  writeFileSync(join(out,'dialogue-prompt.txt'),brief);
  if(!existsSync(file)){
    const renderer=process.env.RESIDENT_IMAGE_COMMAND;
    assert(renderer,'缺少对话图。请配置 RESIDENT_IMAGE_COMMAND 或提供 '+file);
    const temp=join(out,'dialogue.png');
    await render(brief,temp,join(root,'standing',p.standing?.concept?'concept.png':'front.png'));
    const anchors=await faceFile(temp,out);
    const {copyFileSync}=await import('node:fs');
    (await import('node:fs')).mkdirSync(join(file,'..'),{recursive:true});
    copyFileSync(temp,file);
    return anchors;
  }
  return faceFile(file,out);
}
