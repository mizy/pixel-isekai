import {baseline,checkRatios,span,targetHeads} from "./proportions.mjs";
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

import {diagnose,inspectPair} from './pixel-diff.mjs';

export function difference(ref,frame,out,name,bones){
  const {iou,mae}=out?inspectPair(out,name,ref,frame,bones):diagnose(ref,frame).report;
  return {iou,mae};
}
export async function compare(out,id,art,run=out){
  const pack=JSON.parse(readFileSync(join(run,id+'.json')));
  const sheet=await loadImage(join(run,id+'.webp'));
  const board=createCanvas(1250,960),c=board.getContext('2d'),metrics={};
  c.fillStyle='#132236';c.fillRect(0,0,1250,960);
  c.fillStyle='#21344b';c.fillRect(0,480,1250,480);
  c.fillStyle='#86e7cf';c.font='bold 22px sans-serif';
  c.fillText('01   /   TARGET',22,34);c.fillText('02   /   STUDIO     +     IDLE  0 ms',22,514);
  for(const [i,[dir,ref]] of Object.entries(art.original).entries()){
    const frame=createCanvas(1152,1408),ctx=frame.getContext('2d');
    for(const row of pack.clips[dir+"-idle"][0])drawLayer(ctx,sheet,pack,row);
    const m=metrics[dir]={...difference(ref,frame,out,"idle-"+dir,art.source[dir].rig.bones),source:art.fidelity[dir]};
    for(const [j,im] of [ref,frame].entries())c.drawImage(im,276,310,600,1040,250*i+5,45+480*j,240,416);
    c.save();c.textAlign='center';c.font='16px sans-serif';c.fillStyle='#e7efff';
    c.fillText(dir.toUpperCase()+'    '+(100*m.iou).toFixed(2)+'% IoU',125+i*250,948);c.restore();
  }
  writeFileSync(join(out,'comparison.png'),board.toBuffer('image/png'));
  writeFileSync(join(out,'comparison.json'),JSON.stringify(metrics,null,2));
  for(const [dir,m] of Object.entries(metrics))assert(m.iou>.97&&m.mae<10,dir+' 站姿偏差 '+JSON.stringify(m));
}

export function renderRest({parts,images,rig}){
  const c=createCanvas(1152,1408),ctx=c.getContext('2d');
  for(const {id,pivot:[px,py]} of parts){
    const [,x,y]=rig.bones[id];
    ctx.drawImage(images[id],x-px,y-py);
  }
  return c;
}

export async function verifyProportions(out,id,body){
  const pack=JSON.parse(readFileSync(join(out,id+'.json')));
  const sheet=await loadImage(join(out,id+'.webp'));
  const ratios={};
  for(const dir of ['down','se','right','ne','up']){
    const frame=pack.clips[dir+'-idle'][0];
    const height=head=>{
      const c=createCanvas(1152,1408),ctx=c.getContext('2d');
      for(const row of frame)if(!head||pack.parts[row[0]].id==='head')drawLayer(ctx,sheet,pack,row);
      return span(c).height;
    };
    ratios[dir]=height(false)/height(true);
  }
  const issues=checkRatios(body,ratios);
  writeFileSync(join(out,'proportions.json'),JSON.stringify({baseline,body,target:targetHeads(body),ratios,issues},null,2));
  assert(!issues.length,issues.join('；'));
}

function drawLayer(ctx,sheet,pack,[idx,x,y,r,sx,sy,px,py,a]){
  const uv=pack.parts[idx].variants[0];
  ctx.save();ctx.translate(x,y);ctx.rotate(r*Math.PI/180);ctx.scale(sx*2,sy*2);
  ctx.globalAlpha=a;ctx.drawImage(sheet,...uv,-px,-py,uv[2],uv[3]);ctx.restore();
}

export async function reviewWalk(id,checkSamples){
  const root=join('public/assets/actors',id+'-hd');
  const pack=JSON.parse(readFileSync(root+'.json'));
  const image=await loadImage(root+'.webp');
  const frames=pack.clips['down-walk'];
  return {
    ...checkSamples(frames.length,25,(ctx,t)=>{
      ctx.save();ctx.translate(270,325);ctx.scale(.3,.3);ctx.translate(-576,-1320);
      for(const row of frames[t])drawLayer(ctx,image,pack,row);
      ctx.restore();
    }),
    summary:'高清分件 · '+frames.length+' 帧 · 25 FPS',
    check:'从游戏角色包复核正面行走'
  };
}
